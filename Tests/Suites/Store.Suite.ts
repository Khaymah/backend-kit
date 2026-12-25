import { beforeEach, describe, expect, it } from "bun:test";
import { HashApiKey } from "../../Src/Crypto/Index.ts";
import { AppError } from "../../Src/Errors/Index.ts";
import { CreateServiceAuthenticator } from "../../Src/Http/Index.ts";
import type { IServiceClientStore } from "../../Src/Stores/Index.ts";
import { Sleep, WaitFor } from "../../Src/Testing/Wait.ts";

export type TStoredServiceClient = {
  KeyHash: string;
  KeyPrefix: string;
  Scopes: unknown;
  IsActive: boolean;
  LastUsedAt: Date | null;
  Serialized: string;
};

export type TStoreHarness = {
  CreateStore: (Options?: { TouchIntervalMs?: number }) => IServiceClientStore;
  ReadRow: (Id: string) => Promise<TStoredServiceClient | null>;
  CountRows: () => Promise<number>;
  SetActive: (Id: string, IsActive: boolean) => Promise<void>;
  SoftDelete: (Id: string) => Promise<void>;
  SetStoredScopes: (Id: string, Value: unknown) => Promise<void>;
  Reset: () => Promise<void>;
};

const INPUT = { Name: "Storefront production", Slug: "storefront", Scopes: ["orders:*", "reports:read"] };

const Rejection = async (Pending: Promise<unknown>): Promise<AppError> => {
  try {
    await Pending;
  } catch (ErrorInstance: unknown) {
    if (ErrorInstance instanceof AppError) return ErrorInstance;
    throw ErrorInstance;
  }
  throw new Error("Expected a rejection");
};

export const RunServiceClientStoreSuite = (Label: string, GetHarness: () => TStoreHarness): void => {
  describe(`Service client store on ${Label}`, () => {
    beforeEach(async () => {
      await GetHarness().Reset();
    });

    it("registers a client, returns the key once and stores only its hash and prefix", async () => {
      const Harness = GetHarness();
      const Registered = await Harness.CreateStore().Register(INPUT);
      expect(Registered.Key.startsWith("psk_")).toBe(true);
      expect(Registered.KeyPrefix).toBe(Registered.Key.slice(0, 12));

      const Row = await Harness.ReadRow(Registered.Id);
      expect(Row?.KeyHash).toBe(HashApiKey(Registered.Key));
      expect(Row?.KeyPrefix).toBe(Registered.KeyPrefix);
      expect(Row?.Scopes).toEqual(INPUT.Scopes);
      expect(Row?.IsActive).toBe(true);
      expect(Row?.LastUsedAt).toBeNull();
      expect(Row?.Serialized).not.toContain(Registered.Key);
    });

    it("uses the key prefix that was asked for", async () => {
      const Registered = await GetHarness().CreateStore().Register({ ...INPUT, Prefix: "svc" });
      expect(Registered.Key.startsWith("svc_")).toBe(true);
    });

    it("finds a client by key hash and returns only the fields the caller needs", async () => {
      const Store = GetHarness().CreateStore({ TouchIntervalMs: 0 });
      const Registered = await Store.Register(INPUT);
      expect(await Store.FindByKeyHash(HashApiKey(Registered.Key))).toEqual({
        Id: Registered.Id,
        Slug: "storefront",
        Scopes: INPUT.Scopes,
        IsActive: true,
      });
    });

    it("returns null for an unknown hash, including one shaped like an injection", async () => {
      const Harness = GetHarness();
      const Store = Harness.CreateStore({ TouchIntervalMs: 0 });
      await Store.Register(INPUT);
      expect(await Store.FindByKeyHash(HashApiKey("psk_unknown_key_value_000000"))).toBeNull();
      expect(await Store.FindByKeyHash("' OR '1'='1")).toBeNull();
      expect(await Store.FindByKeyHash('x"; DROP TABLE "ServiceClients"; --')).toBeNull();
      expect(await Harness.CountRows()).toBe(1);
    });

    it("returns an inactive client as inactive, and hides a soft-deleted one", async () => {
      const Harness = GetHarness();
      const Store = Harness.CreateStore({ TouchIntervalMs: 0 });
      const Inactive = await Store.Register(INPUT);
      const Deleted = await Store.Register({ ...INPUT, Slug: "backoffice" });
      await Harness.SetActive(Inactive.Id, false);
      await Harness.SoftDelete(Deleted.Id);

      expect((await Store.FindByKeyHash(HashApiKey(Inactive.Key)))?.IsActive).toBe(false);
      expect(await Store.FindByKeyHash(HashApiKey(Deleted.Key))).toBeNull();
    });

    it("keeps two keys of the same client apart, so a key can be rotated", async () => {
      const Store = GetHarness().CreateStore({ TouchIntervalMs: 0 });
      const Old = await Store.Register(INPUT);
      const New = await Store.Register(INPUT);
      expect(Old.Key).not.toBe(New.Key);
      expect((await Store.FindByKeyHash(HashApiKey(Old.Key)))?.Id).toBe(Old.Id);
      expect((await Store.FindByKeyHash(HashApiKey(New.Key)))?.Id).toBe(New.Id);
    });

    it("reads stored scopes as a list of strings whatever the column holds", async () => {
      const Harness = GetHarness();
      const Store = Harness.CreateStore({ TouchIntervalMs: 0 });
      const Registered = await Store.Register(INPUT);
      const Hash = HashApiKey(Registered.Key);

      await Harness.SetStoredScopes(Registered.Id, ["orders:read", 5, null, { Scope: "*" }]);
      expect((await Store.FindByKeyHash(Hash))?.Scopes).toEqual(["orders:read"]);
      await Harness.SetStoredScopes(Registered.Id, { "*": true });
      expect((await Store.FindByKeyHash(Hash))?.Scopes).toEqual([]);
    });

    it("refreshes LastUsedAt in the background, at most once per interval", async () => {
      const Harness = GetHarness();
      const Store = Harness.CreateStore({ TouchIntervalMs: 60_000 });
      const Registered = await Store.Register(INPUT);
      const Hash = HashApiKey(Registered.Key);

      await Store.FindByKeyHash(Hash);
      await WaitFor(async () => (await Harness.ReadRow(Registered.Id))?.LastUsedAt != null, 2_000);
      const First = (await Harness.ReadRow(Registered.Id))?.LastUsedAt?.getTime();

      await Sleep(20);
      await Store.FindByKeyHash(Hash);
      await Sleep(150);
      expect((await Harness.ReadRow(Registered.Id))?.LastUsedAt?.getTime()).toBe(First);
    });

    it("does not refresh LastUsedAt for an inactive client, or when the interval is 0", async () => {
      const Harness = GetHarness();
      const Disabled = Harness.CreateStore({ TouchIntervalMs: 0 });
      const Active = await Disabled.Register(INPUT);
      await Disabled.FindByKeyHash(HashApiKey(Active.Key));

      const Touching = Harness.CreateStore({ TouchIntervalMs: 1 });
      const Inactive = await Touching.Register({ ...INPUT, Slug: "backoffice" });
      await Harness.SetActive(Inactive.Id, false);
      await Touching.FindByKeyHash(HashApiKey(Inactive.Key));

      await Sleep(150);
      expect((await Harness.ReadRow(Active.Id))?.LastUsedAt).toBeNull();
      expect((await Harness.ReadRow(Inactive.Id))?.LastUsedAt).toBeNull();
    });

    it("backs service authentication end to end", async () => {
      const Harness = GetHarness();
      const Store = Harness.CreateStore({ TouchIntervalMs: 0 });
      const Authenticate = CreateServiceAuthenticator({ LookupByKeyHash: Store.FindByKeyHash });
      const Registered = await Store.Register(INPUT);
      const Credentials = { Authorization: `Bearer ${Registered.Key}` };

      expect((await Authenticate(Credentials, ["orders:send"])).Slug).toBe("storefront");
      expect((await Rejection(Authenticate(Credentials, ["billing:read"]))).Code).toBe("FORBIDDEN");

      await Harness.SetActive(Registered.Id, false);
      const Inactive = await Rejection(Authenticate(Credentials, []));
      expect(Inactive.Code).toBe("AUTH_INVALID");
      expect(Inactive.Details).toEqual([{ Reason: "INACTIVE_KEY" }]);

      await Harness.SoftDelete(Registered.Id);
      const Deleted = await Rejection(Authenticate(Credentials, []));
      expect(Deleted.Code).toBe("AUTH_INVALID");
      expect(Deleted.Details).toEqual([{ Reason: "INVALID_KEY" }]);
    });
  });
};
