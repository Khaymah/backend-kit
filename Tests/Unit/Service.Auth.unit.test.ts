import { describe, expect, it } from "bun:test";
import { AppError } from "../../Src/Errors/Index.ts";
import { CreateServiceAuthenticator, ExtractServiceKey, FindMissingScopes } from "../../Src/Http/Index.ts";
import type { ILogger, TLogContext } from "../../Src/Logger/Index.ts";
import { CreateServiceClientKey } from "../../Src/Stores/Index.ts";
import type { TServiceClient } from "../../Src/Stores/Index.ts";

const ACTIVE = CreateServiceClientKey();
const INACTIVE = CreateServiceClientKey();
const WILDCARD = CreateServiceClientKey();

const CLIENTS: Record<string, TServiceClient> = {
  [ACTIVE.KeyHash]: { Id: "c1", Slug: "storefront", Scopes: ["orders:send", "orders:read"], IsActive: true },
  [INACTIVE.KeyHash]: { Id: "c2", Slug: "backoffice", Scopes: ["*"], IsActive: false },
  [WILDCARD.KeyHash]: { Id: "c3", Slug: "ops", Scopes: ["reports:*"], IsActive: true },
};

type TLogLine = { Level: string; Message: string; Context?: TLogContext };

const RecordingLogger = (Lines: TLogLine[]): ILogger => {
  const Logger: ILogger = {
    Error: (Message, Context) => void Lines.push({ Level: "Error", Message, Context }),
    Warn: (Message, Context) => void Lines.push({ Level: "Warn", Message, Context }),
    Info: (Message, Context) => void Lines.push({ Level: "Info", Message, Context }),
    Debug: (Message, Context) => void Lines.push({ Level: "Debug", Message, Context }),
    Child: () => Logger,
  };
  return Logger;
};

const Build = (FailLookup: boolean = false) => {
  const LookedUp: string[] = [];
  const Lines: TLogLine[] = [];
  const Authenticate = CreateServiceAuthenticator({
    LookupByKeyHash: async (KeyHash: string) => {
      LookedUp.push(KeyHash);
      if (FailLookup) throw new Error("db down at 10.0.0.5");
      return CLIENTS[KeyHash] ?? null;
    },
    Logger: RecordingLogger(Lines),
  });
  return { Authenticate, LookedUp, Lines };
};

const Rejection = async (Pending: Promise<unknown>): Promise<AppError> => {
  try {
    await Pending;
  } catch (ErrorInstance: unknown) {
    if (ErrorInstance instanceof AppError) return ErrorInstance;
    throw ErrorInstance;
  }
  throw new Error("Expected a rejection");
};

describe("ExtractServiceKey", () => {
  it("reads a Bearer token in any letter case, then the API key header", () => {
    expect(ExtractServiceKey({ Authorization: "Bearer abc" })).toBe("abc");
    expect(ExtractServiceKey({ Authorization: "  bearer   abc  " })).toBe("abc");
    expect(ExtractServiceKey({ ApiKey: "  xyz " })).toBe("xyz");
    expect(ExtractServiceKey({ Authorization: "Bearer abc", ApiKey: "xyz" })).toBe("abc");
    expect(ExtractServiceKey({ Authorization: "Basic abc", ApiKey: "xyz" })).toBe("xyz");
  });

  it("returns null when nothing usable is presented", () => {
    expect(ExtractServiceKey({})).toBeNull();
    expect(ExtractServiceKey({ Authorization: null, ApiKey: null })).toBeNull();
    expect(ExtractServiceKey({ Authorization: "Basic abc" })).toBeNull();
    expect(ExtractServiceKey({ ApiKey: "   " })).toBeNull();
  });
});

describe("FindMissingScopes", () => {
  it("handles exact, global and namespace grants", () => {
    expect(FindMissingScopes(["a:read"], ["a:read"])).toEqual([]);
    expect(FindMissingScopes(["*"], ["x:y", "z"])).toEqual([]);
    expect(FindMissingScopes(["a:*"], ["a:read", "b:read"])).toEqual(["b:read"]);
    expect(FindMissingScopes(["a:*"], ["ab:read"])).toEqual(["ab:read"]);
    expect(FindMissingScopes([], ["a:read"])).toEqual(["a:read"]);
    expect(FindMissingScopes([], [])).toEqual([]);
  });
});

describe("CreateServiceAuthenticator", () => {
  it("answers 401 AUTH_REQUIRED without a lookup when no key is presented", async () => {
    const { Authenticate, LookedUp } = Build();
    const Failure = await Rejection(Authenticate({}, ["orders:send"]));
    expect(Failure.StatusCode).toBe(401);
    expect(Failure.Code).toBe("AUTH_REQUIRED");
    expect(Failure.message).toBe("Missing service API key");
    expect(Failure.Details).toEqual([{ Reason: "MISSING_KEY" }]);
    expect(LookedUp).toEqual([]);
  });

  it("answers 401 AUTH_INVALID for a malformed key without a lookup", async () => {
    const { Authenticate, LookedUp } = Build();
    for (const Key of ["short", "has spaces in the key value", `${"a".repeat(300)}`, "quote'or'1'='1--------"]) {
      const Failure = await Rejection(Authenticate({ Authorization: `Bearer ${Key}` }, []));
      expect(Failure.StatusCode).toBe(401);
      expect(Failure.Code).toBe("AUTH_INVALID");
      expect(Failure.Details).toEqual([{ Reason: "INVALID_KEY" }]);
    }
    expect(LookedUp).toEqual([]);
  });

  it("answers 401 AUTH_INVALID for an unknown key and for an inactive one", async () => {
    const { Authenticate } = Build();
    const Unknown = await Rejection(Authenticate({ ApiKey: CreateServiceClientKey().Key }, []));
    expect(Unknown.Code).toBe("AUTH_INVALID");
    expect(Unknown.Details).toEqual([{ Reason: "INVALID_KEY" }]);
    const Inactive = await Rejection(Authenticate({ Authorization: `Bearer ${INACTIVE.Key}` }, []));
    expect(Inactive.StatusCode).toBe(401);
    expect(Inactive.Code).toBe("AUTH_INVALID");
    expect(Inactive.Details).toEqual([{ Reason: "INACTIVE_KEY" }]);
  });

  it("answers 403 FORBIDDEN naming the missing scopes", async () => {
    const { Authenticate } = Build();
    const Failure = await Rejection(Authenticate({ Authorization: `Bearer ${ACTIVE.Key}` }, ["orders:send", "orders:admin"]));
    expect(Failure.StatusCode).toBe(403);
    expect(Failure.Code).toBe("FORBIDDEN");
    expect(Failure.Details).toEqual([{ MissingScopes: ["orders:admin"] }]);
  });

  it("returns the client for a Bearer token or the API key header", async () => {
    const { Authenticate, LookedUp } = Build();
    expect(await Authenticate({ Authorization: `bearer ${ACTIVE.Key}` }, ["orders:send"])).toEqual(CLIENTS[ACTIVE.KeyHash]);
    expect((await Authenticate({ ApiKey: ACTIVE.Key }, ["orders:read"])).Slug).toBe("storefront");
    expect(LookedUp).toEqual([ACTIVE.KeyHash, ACTIVE.KeyHash]);
  });

  it("lets a namespace wildcard cover its namespace only, and needs just a valid key when no scope is asked", async () => {
    const { Authenticate } = Build();
    expect((await Authenticate({ Authorization: `Bearer ${WILDCARD.Key}` }, ["reports:read", "reports:write"])).Id).toBe("c3");
    expect((await Rejection(Authenticate({ Authorization: `Bearer ${WILDCARD.Key}` }, ["orders:send"]))).StatusCode).toBe(403);
    expect((await Authenticate({ Authorization: `Bearer ${WILDCARD.Key}` }, [])).Slug).toBe("ops");
  });

  it("answers 503 SERVICE_UNAVAILABLE when the lookup fails, and keeps the cause out of the error", async () => {
    const { Authenticate, Lines } = Build(true);
    const Failure = await Rejection(Authenticate({ Authorization: `Bearer ${ACTIVE.Key}` }, [], "/v1/orders"));
    expect(Failure.StatusCode).toBe(503);
    expect(Failure.Code).toBe("SERVICE_UNAVAILABLE");
    expect(JSON.stringify({ Message: Failure.message, Details: Failure.Details })).not.toContain("10.0.0.5");
    const Logged = Lines.find((Line) => Line.Message === "Service client lookup failed");
    expect(Logged?.Level).toBe("Error");
    expect(Logged?.Context?.Path).toBe("/v1/orders");
  });

  it("never logs the presented key, only its display prefix", async () => {
    const { Authenticate, Lines } = Build();
    const Presented = CreateServiceClientKey().Key;
    await Rejection(Authenticate({ Authorization: `Bearer ${Presented}` }, []));
    const Serialized = JSON.stringify(Lines);
    expect(Serialized).not.toContain(Presented);
    expect(Serialized).toContain(Presented.slice(0, 12));
  });
});
