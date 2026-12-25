import { beforeAll, afterAll, describe, expect, it } from "bun:test";
import { z } from "zod";
import type { THealthCheck } from "../../Src/Http/Index.ts";
import type { ILogger, TLogContext } from "../../Src/Logger/Index.ts";
import { CreateServiceClientKey } from "../../Src/Stores/Index.ts";
import type { TServiceClient } from "../../Src/Stores/Index.ts";

export const ItemSchema = z.strictObject({
  Name: z.string().min(2).max(40),
  Quantity: z.number().int().min(1).max(100),
});

export const CONTRACT_SCOPE = "items:read";

export const CONTRACT_ITEMS = [{ Id: "1" }, { Id: "2" }];

export const CONTRACT_CURSOR_META = { Limit: 2, NextCursor: "next-page-token", HasMore: true };

export const CONTRACT_UPSTREAM_TARGET = "https://api.x.test/bot-token-123/send";

export const CONTRACT_CRASH_MESSAGE = "secret internal detail";

export type TContractLogLine = { Level: "Error" | "Warn" | "Info" | "Debug"; Message: string; Context?: TLogContext };

export type TContractFixture = {
  Logger: ILogger;
  Checks: Record<string, THealthCheck>;
  LookupByKeyHash: (KeyHash: string) => Promise<TServiceClient | null>;
};

export type TContractApp = {
  Fetch: (Input: Request) => Promise<Response> | Response;
  Close?: () => Promise<void>;
};

export type TBuildContractApp = (Fixture: TContractFixture) => Promise<TContractApp> | TContractApp;

type TErrorBody = { Success: false; Error: { Code: string; Message: string; Details: unknown[]; RequestId: string } };

type TCallResult = { Status: number; Headers: Headers; Text: string; Body: unknown };

const READER = CreateServiceClientKey();
const WRITER = CreateServiceClientKey();
const CLIENTS: Record<string, TServiceClient> = {
  [READER.KeyHash]: { Id: "client-1", Slug: "reader", Scopes: [CONTRACT_SCOPE], IsActive: true },
  [WRITER.KeyHash]: { Id: "client-2", Slug: "writer", Scopes: ["items:write"], IsActive: true },
};

const JSON_HEADERS = { "Content-Type": "application/json" };

export const RunContractSuite = (Label: string, Build: TBuildContractApp): void => {
  describe(`Contract on ${Label}`, () => {
    const Health = { Database: true, CacheError: "" };
    const Lines: TContractLogLine[] = [];
    let App: TContractApp;

    const Logger: ILogger = {
      Error: (Message, Context) => void Lines.push({ Level: "Error", Message, Context }),
      Warn: (Message, Context) => void Lines.push({ Level: "Warn", Message, Context }),
      Info: (Message, Context) => void Lines.push({ Level: "Info", Message, Context }),
      Debug: (Message, Context) => void Lines.push({ Level: "Debug", Message, Context }),
      Child: () => Logger,
    };

    const Call = async (Path: string, Init: RequestInit = {}): Promise<TCallResult> => {
      const Answer = await App.Fetch(new Request(`http://contract.test${Path}`, Init));
      const Text = await Answer.text();
      const IsJson = (Answer.headers.get("Content-Type") ?? "").includes("application/json");
      return { Status: Answer.status, Headers: Answer.headers, Text, Body: IsJson && Text.length > 0 ? JSON.parse(Text) : null };
    };

    const ErrorOf = (Result: TCallResult): TErrorBody["Error"] => (Result.Body as TErrorBody).Error;

    beforeAll(async () => {
      App = await Build({
        Logger,
        Checks: {
          Database: () => Health.Database,
          Cache: () => {
            if (Health.CacheError.length > 0) throw new Error(Health.CacheError);
          },
        },
        LookupByKeyHash: async (KeyHash: string) => CLIENTS[KeyHash] ?? null,
      });
    });

    afterAll(async () => {
      await App.Close?.();
    });

    it("sends the success body for 200, 201 and 202", async () => {
      const One = await Call("/items/7");
      expect(One.Status).toBe(200);
      expect(One.Body).toEqual({ Success: true, Data: { Id: "7" }, Message: "OK" });

      const Created = await Call("/items", { method: "POST", headers: JSON_HEADERS, body: JSON.stringify({ Name: "Chair", Quantity: 3 }) });
      expect(Created.Status).toBe(201);
      expect(Created.Body).toEqual({ Success: true, Data: { Name: "Chair", Quantity: 3 }, Message: "Created" });

      const Accepted = await Call("/jobs", { method: "POST" });
      expect(Accepted.Status).toBe(202);
      expect(Accepted.Body).toEqual({ Success: true, Data: { JobId: "job-1" }, Message: "Accepted" });
    });

    it("sends 204 with no body", async () => {
      const Gone = await Call("/items/7", { method: "DELETE" });
      expect(Gone.Status).toBe(204);
      expect(Gone.Text).toBe("");
    });

    it("puts the list in Data and the page in Meta, for offset and for cursor pagination", async () => {
      const Paged = await Call("/items?Page=3&Limit=10");
      expect(Paged.Status).toBe(200);
      expect(Paged.Body).toEqual({ Success: true, Data: CONTRACT_ITEMS, Message: "OK", Meta: { Page: 3, Limit: 10, Total: 2 } });

      const Defaults = await Call("/items");
      expect((Defaults.Body as { Meta: unknown }).Meta).toEqual({ Page: 1, Limit: 20, Total: 2 });

      const Cursor = await Call("/cursor-items");
      expect(Cursor.Body).toEqual({ Success: true, Data: CONTRACT_ITEMS, Message: "OK", Meta: CONTRACT_CURSOR_META });
    });

    it("answers invalid input with 400 VALIDATION_FAILED and one detail per field", async () => {
      const Submitted = "Z";
      const Result = await Call("/items", { method: "POST", headers: JSON_HEADERS, body: JSON.stringify({ Name: Submitted, Quantity: 5000 }) });
      expect(Result.Status).toBe(400);
      const Failure = ErrorOf(Result);
      expect(Failure.Code).toBe("VALIDATION_FAILED");
      const Details = Failure.Details as Array<{ Field: string; Code: string; Message: string; Params?: Record<string, unknown> }>;
      expect(Details.map((Detail) => Detail.Field).sort()).toEqual(["Name", "Quantity"]);
      for (const Detail of Details) {
        expect(Object.keys(Detail).sort().filter((Key) => Key !== "Params")).toEqual(["Code", "Field", "Message"]);
        expect(Detail.Code.length).toBeGreaterThan(0);
      }
      expect(Details.find((Detail) => Detail.Field === "Quantity")?.Params).toEqual({ Max: 100 });
      expect(Details.find((Detail) => Detail.Field === "Name")?.Params).toEqual({ Min: 2 });
      expect(JSON.stringify(Failure.Details)).not.toContain("5000");

      const OutOfRange = await Call("/items?Limit=1000");
      expect(OutOfRange.Status).toBe(400);
      expect(ErrorOf(OutOfRange).Code).toBe("VALIDATION_FAILED");
    });

    it("does not echo an unknown key back", async () => {
      const Result = await Call("/items", {
        method: "POST",
        headers: JSON_HEADERS,
        body: JSON.stringify({ Name: "Chair", Quantity: 3, IsAdminInjected: true }),
      });
      expect(Result.Status).toBe(400);
      const Failure = ErrorOf(Result);
      expect(Failure.Code).toBe("VALIDATION_FAILED");
      expect(JSON.stringify(Failure)).not.toContain("IsAdminInjected");
    });

    it("answers a body that is not JSON with 400 BAD_REQUEST", async () => {
      const Result = await Call("/items", { method: "POST", headers: JSON_HEADERS, body: "{not json" });
      expect(Result.Status).toBe(400);
      const Failure = ErrorOf(Result);
      expect(Failure.Code).toBe("BAD_REQUEST");
      expect(Failure.Details).toEqual([]);
    });

    it("maps application errors to their status, code and details", async () => {
      const Missing = await Call("/errors/not-found");
      expect(Missing.Status).toBe(404);
      expect(Missing.Body).toEqual({
        Success: false,
        Error: { Code: "ITEM_NOT_FOUND", Message: "Item not found", Details: [], RequestId: Missing.Headers.get("X-Request-Id") ?? "" },
      });

      const Conflict = await Call("/errors/conflict");
      expect(Conflict.Status).toBe(409);
      expect(ErrorOf(Conflict)).toMatchObject({ Code: "CONFLICT", Message: "Already exists", Details: [{ Field: "Slug" }] });
    });

    it("sends Retry-After on 429 and on 503", async () => {
      const Limited = await Call("/errors/rate-limited");
      expect(Limited.Status).toBe(429);
      expect(ErrorOf(Limited).Code).toBe("RATE_LIMITED");
      expect(Limited.Headers.get("Retry-After")).toBe("8");

      const Unavailable = await Call("/errors/unavailable");
      expect(Unavailable.Status).toBe(503);
      expect(ErrorOf(Unavailable).Code).toBe("SERVICE_UNAVAILABLE");
      expect(Unavailable.Headers.get("Retry-After")).toBe("5");
    });

    it("keeps the upstream address out of an upstream failure", async () => {
      const Result = await Call("/errors/upstream");
      expect(Result.Status).toBe(502);
      expect(ErrorOf(Result)).toMatchObject({ Code: "UPSTREAM_ERROR", Details: [] });
      expect(Result.Text).not.toContain("bot-token-123");
      expect(Result.Text).not.toContain("api.x.test");
    });

    it("answers a schema error thrown inside a handler with 400 VALIDATION_FAILED", async () => {
      const Result = await Call("/errors/zod");
      expect(Result.Status).toBe(400);
      const Failure = ErrorOf(Result);
      expect(Failure.Code).toBe("VALIDATION_FAILED");
      expect((Failure.Details as Array<{ Field: string }>).map((Detail) => Detail.Field).sort()).toEqual(["Name", "Quantity"]);
    });

    it("hides an unexpected error behind 500 INTERNAL_ERROR and logs it", async () => {
      Lines.length = 0;
      const Result = await Call("/errors/crash");
      expect(Result.Status).toBe(500);
      expect(ErrorOf(Result)).toMatchObject({ Code: "INTERNAL_ERROR", Message: "Internal server error", Details: [] });
      expect(Object.keys(ErrorOf(Result)).sort()).toEqual(["Code", "Details", "Message", "RequestId"]);
      expect(Result.Text).not.toContain(CONTRACT_CRASH_MESSAGE);
      const Logged = Lines.find((Line) => Line.Level === "Error");
      expect(Logged?.Context?.Path).toBe("/errors/crash");
      expect(Logged?.Context?.RequestId).toBe(ErrorOf(Result).RequestId);
    });

    it("answers an unknown route with 404 NOT_FOUND", async () => {
      const Result = await Call("/no-such-route/secret-path-segment");
      expect(Result.Status).toBe(404);
      const Failure = ErrorOf(Result);
      expect(Failure.Code).toBe("NOT_FOUND");
      expect(Failure.Details).toEqual([]);
      expect(Failure.Message).not.toContain("secret-path-segment");
    });

    it("puts X-Request-Id on every response and the same id in every error body", async () => {
      const Paths: Array<[string, RequestInit]> = [
        ["/items/7", {}],
        ["/items/7", { method: "DELETE" }],
        ["/errors/not-found", {}],
        ["/errors/crash", {}],
        ["/no-such-route", {}],
        ["/protected", {}],
        ["/health", {}],
      ];
      for (const [Path, Init] of Paths) {
        const Result = await Call(Path, Init);
        const Header = Result.Headers.get("X-Request-Id") ?? "";
        expect(Header).toMatch(/^[A-Za-z0-9._-]{8,128}$/);
        if (Result.Status >= 400) expect(ErrorOf(Result).RequestId).toBe(Header);
      }
    });

    it("keeps a well-formed incoming request id and replaces any other", async () => {
      const Kept = await Call("/errors/not-found", { headers: { "X-Request-Id": "trace-abc.123_XYZ" } });
      expect(Kept.Headers.get("X-Request-Id")).toBe("trace-abc.123_XYZ");
      expect(ErrorOf(Kept).RequestId).toBe("trace-abc.123_XYZ");

      for (const Incoming of ["short", "has spaces inside it", "<script>alert(1)</script>", "x".repeat(200)]) {
        const Replaced = await Call("/items/7", { headers: { "X-Request-Id": Incoming } });
        const Header = Replaced.Headers.get("X-Request-Id") ?? "";
        expect(Header).not.toBe(Incoming);
        expect(Header).toMatch(/^[A-Za-z0-9._-]{8,128}$/);
      }
    });

    it("protects a route with a service key and a scope", async () => {
      const NoKey = await Call("/protected");
      expect(NoKey.Status).toBe(401);
      expect(ErrorOf(NoKey)).toMatchObject({ Code: "AUTH_REQUIRED", Details: [{ Reason: "MISSING_KEY" }] });

      const Unknown = await Call("/protected", { headers: { Authorization: `Bearer ${CreateServiceClientKey().Key}` } });
      expect(Unknown.Status).toBe(401);
      expect(ErrorOf(Unknown)).toMatchObject({ Code: "AUTH_INVALID", Details: [{ Reason: "INVALID_KEY" }] });

      const WrongScope = await Call("/protected", { headers: { Authorization: `Bearer ${WRITER.Key}` } });
      expect(WrongScope.Status).toBe(403);
      expect(ErrorOf(WrongScope)).toMatchObject({ Code: "FORBIDDEN", Details: [{ MissingScopes: [CONTRACT_SCOPE] }] });

      const Bearer = await Call("/protected", { headers: { Authorization: `Bearer ${READER.Key}` } });
      expect(Bearer.Status).toBe(200);
      expect(Bearer.Body).toEqual({ Success: true, Data: { Slug: "reader" }, Message: "OK" });

      const Header = await Call("/protected", { headers: { "X-Api-Key": READER.Key } });
      expect(Header.Status).toBe(200);
    });

    it("reports health as 200, and as 503 without the failure text when a check fails", async () => {
      Health.Database = true;
      Health.CacheError = "";
      const Healthy = await Call("/health");
      expect(Healthy.Status).toBe(200);
      const HealthyBody = Healthy.Body as { Data: { Status: string; Checks: Array<{ Name: string; Ok: boolean }> }; Message: string };
      expect(HealthyBody.Data.Status).toBe("ok");
      expect(HealthyBody.Data.Checks.map((Check) => [Check.Name, Check.Ok])).toEqual([
        ["Database", true],
        ["Cache", true],
      ]);

      Lines.length = 0;
      Health.Database = false;
      Health.CacheError = "connect ECONNREFUSED 10.0.0.5:6379";
      const Unhealthy = await Call("/health");
      Health.Database = true;
      Health.CacheError = "";
      expect(Unhealthy.Status).toBe(503);
      expect(Unhealthy.Headers.get("Retry-After")).toBe("5");
      const Failure = ErrorOf(Unhealthy);
      expect(Failure.Code).toBe("SERVICE_UNAVAILABLE");
      expect((Failure.Details as Array<{ Name: string; Ok: boolean }>).map((Check) => [Check.Name, Check.Ok])).toEqual([
        ["Database", false],
        ["Cache", false],
      ]);
      expect(Unhealthy.Text).not.toContain("10.0.0.5");
      expect(JSON.stringify(Lines)).toContain("10.0.0.5");
    });
  });
};
