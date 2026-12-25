import { describe, expect, it } from "bun:test";
import { Hono } from "hono";
import { HTTPException } from "hono/http-exception";
import { ConflictError, NotFoundError, RateLimitedError, ServiceUnavailableError, UpstreamError } from "../../Src/Errors/Index.ts";
import {
  CreateErrorHandler,
  CreateHealthRoute,
  CreateServiceAuth,
  GetRequestId,
  GetServiceClient,
  NotFoundHandler,
  RequestId,
  SendAccepted,
  SendCreated,
  SendCursorPaginated,
  SendError,
  SendNoContent,
  SendPaginated,
  SendSuccess,
  Validate,
} from "../../Src/Hono/Index.ts";
import type { TServiceAuthEnv } from "../../Src/Hono/Index.ts";
import { PaginationQuerySchema } from "../../Src/Http/Index.ts";
import { NOOP_LOGGER } from "../../Src/Logger/Index.ts";
import { CreateServiceClientKey } from "../../Src/Stores/Index.ts";
import {
  CONTRACT_CRASH_MESSAGE,
  CONTRACT_CURSOR_META,
  CONTRACT_ITEMS,
  CONTRACT_SCOPE,
  CONTRACT_UPSTREAM_TARGET,
  ItemSchema,
  RunContractSuite,
} from "../Suites/Contract.Suite.ts";
import type { TContractFixture } from "../Suites/Contract.Suite.ts";

const BuildContractApp = (Fixture: TContractFixture) => {
  const RequireServiceClient = CreateServiceAuth({ LookupByKeyHash: Fixture.LookupByKeyHash, Logger: Fixture.Logger });
  const App = new Hono<TServiceAuthEnv>();
  App.use("*", RequestId());
  App.onError(CreateErrorHandler(Fixture.Logger));
  App.notFound(NotFoundHandler);
  App.route("/", CreateHealthRoute(Fixture.Checks, { Service: "Contract", Logger: Fixture.Logger }));

  App.get("/items/:Id", (C) => SendSuccess(C, { Id: C.req.param("Id") }));
  App.post("/items", Validate("json", ItemSchema), (C) => SendCreated(C, C.req.valid("json")));
  App.get("/items", Validate("query", PaginationQuerySchema), (C) => {
    const Query = C.req.valid("query");
    return SendPaginated(C, CONTRACT_ITEMS, { Page: Query.Page, Limit: Query.Limit, Total: CONTRACT_ITEMS.length });
  });
  App.get("/cursor-items", (C) => SendCursorPaginated(C, CONTRACT_ITEMS, CONTRACT_CURSOR_META));
  App.delete("/items/:Id", (C) => SendNoContent(C));
  App.post("/jobs", (C) => SendAccepted(C, { JobId: "job-1" }));

  App.get("/errors/not-found", () => {
    throw new NotFoundError("Item not found", [], "ITEM_NOT_FOUND");
  });
  App.get("/errors/conflict", () => {
    throw new ConflictError("Already exists", [{ Field: "Slug" }]);
  });
  App.get("/errors/rate-limited", () => {
    throw new RateLimitedError("Slow down", 7.2);
  });
  App.get("/errors/unavailable", () => {
    throw new ServiceUnavailableError("Down for maintenance");
  });
  App.get("/errors/upstream", () => {
    throw new UpstreamError("Upstream responded with status 503", "UPSTREAM_ERROR", 503, "busy", CONTRACT_UPSTREAM_TARGET, 3);
  });
  App.get("/errors/zod", () => {
    ItemSchema.parse({ Name: "x", Quantity: -1 });
    return new Response("unreachable");
  });
  App.get("/errors/crash", () => {
    throw new Error(CONTRACT_CRASH_MESSAGE);
  });

  App.get("/protected", RequireServiceClient(CONTRACT_SCOPE), (C) => SendSuccess(C, { Slug: GetServiceClient(C).Slug }));

  return { Fetch: (Input: Request) => App.fetch(Input) };
};

RunContractSuite("Hono", BuildContractApp);

describe("Hono adapter", () => {
  it("maps a framework exception: 4xx keeps its message, anything else becomes a plain 500", async () => {
    const App = new Hono();
    App.onError(CreateErrorHandler());
    App.get("/too-large", () => {
      throw new HTTPException(413, { message: "Body too large" });
    });
    App.get("/teapot", () => {
      throw new HTTPException(418);
    });
    App.get("/gateway", () => {
      throw new HTTPException(502, { message: "upstream host db-7.internal refused" });
    });

    const TooLarge = await App.request("/too-large");
    expect(TooLarge.status).toBe(413);
    expect(((await TooLarge.json()) as { Error: { Code: string; Message: string } }).Error).toMatchObject({
      Code: "PAYLOAD_TOO_LARGE",
      Message: "Body too large",
    });

    const Teapot = await App.request("/teapot");
    expect(Teapot.status).toBe(418);
    expect(((await Teapot.json()) as { Error: { Code: string; Message: string } }).Error).toMatchObject({
      Code: "BAD_REQUEST",
      Message: "Request rejected",
    });

    const Gateway = await App.request("/gateway");
    expect(Gateway.status).toBe(500);
    const GatewayText = await Gateway.text();
    expect(GatewayText).toContain("INTERNAL_ERROR");
    expect(GatewayText).not.toContain("db-7.internal");
  });

  it("keeps Retry-After and WWW-Authenticate from a framework exception, and adds Retry-After to a 429 that has none", async () => {
    const App = new Hono();
    App.onError(CreateErrorHandler());
    App.get("/limited", () => {
      throw new HTTPException(429, { message: "Slow down" });
    });
    App.get("/limited-with-hint", () => {
      throw new HTTPException(429, { res: new Response("limited", { status: 429, headers: { "Retry-After": "42" } }) });
    });
    App.get("/challenge", () => {
      throw new HTTPException(401, { res: new Response("Unauthorized", { status: 401, headers: { "WWW-Authenticate": 'Bearer realm="api"' } }) });
    });
    App.get("/too-large", () => {
      throw new HTTPException(413, { res: new Response("big", { status: 413, headers: { "Retry-After": "", "Set-Cookie": "a=b" } }) });
    });

    const Limited = await App.request("/limited");
    expect(Limited.status).toBe(429);
    expect(Limited.headers.get("Retry-After")).toBe("5");
    expect(((await Limited.json()) as { Error: { Code: string } }).Error.Code).toBe("RATE_LIMITED");

    expect((await App.request("/limited-with-hint")).headers.get("Retry-After")).toBe("42");

    const Challenge = await App.request("/challenge");
    expect(Challenge.status).toBe(401);
    expect(Challenge.headers.get("WWW-Authenticate")).toBe('Bearer realm="api"');
    expect(((await Challenge.json()) as { Error: { Code: string; RequestId: string } }).Error.Code).toBe("AUTH_REQUIRED");

    const TooLarge = await App.request("/too-large");
    expect(TooLarge.headers.get("Retry-After")).toBeNull();
    expect(TooLarge.headers.get("Set-Cookie")).toBeNull();
  });

  it("answers a thrown value that is not an Error with the contract when RequestId is installed", async () => {
    const Lines: Array<Record<string, unknown> | undefined> = [];
    const Logger = { ...NOOP_LOGGER, Error: (_Message: string, Context?: Record<string, unknown>) => void Lines.push(Context) };
    const App = new Hono();
    App.use("*", RequestId());
    App.onError(CreateErrorHandler(Logger));
    App.get("/literal", () => {
      throw "boom-literal";
    });

    const Answer = await App.request("/literal", { headers: { "X-Request-Id": "incoming-id-0003" } });
    expect(Answer.status).toBe(500);
    expect(Answer.headers.get("X-Request-Id")).toBe("incoming-id-0003");
    const Text = await Answer.text();
    expect(JSON.parse(Text)).toEqual({
      Success: false,
      Error: { Code: "INTERNAL_ERROR", Message: "Internal server error", Details: [], RequestId: "incoming-id-0003" },
    });
    expect(Text).not.toContain("boom-literal");
    expect((Lines[0]?.Error as Error).cause).toBe("boom-literal");
  });

  it("supports a schema with an asynchronous check", async () => {
    const App = new Hono();
    App.onError(CreateErrorHandler());
    const Schema = ItemSchema.extend({ Name: ItemSchema.shape.Name.refine(async (Value) => Value !== "taken", "Already taken") });
    App.post("/names", Validate("json", Schema), (C) => SendCreated(C, C.req.valid("json")));
    const Send = (Name: string) =>
      App.request("/names", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ Name, Quantity: 1 }) });

    const Taken = await Send("taken");
    expect(Taken.status).toBe(400);
    const Failure = ((await Taken.json()) as { Error: { Code: string; Details: Array<{ Field: string; Message: string }> } }).Error;
    expect(Failure.Code).toBe("VALIDATION_FAILED");
    expect(Failure.Details).toMatchObject([{ Field: "Name", Message: "Already taken" }]);
    expect((await Send("free")).status).toBe(201);
  });

  it("gives errors a request id even when the RequestId middleware is not installed", async () => {
    const App = new Hono();
    App.onError(CreateErrorHandler());
    App.notFound(NotFoundHandler);
    App.get("/direct", (C) => SendError(C, 409, "ORDER_EXISTS", "Order already exists", [{ Field: "Number" }]));
    App.get("/crash", () => {
      throw new Error("boom");
    });

    for (const Path of ["/direct", "/crash", "/missing"]) {
      const Answer = await App.request(Path, { headers: { "X-Request-Id": "incoming-id-0001" } });
      const Body = (await Answer.json()) as { Error: { RequestId: string } };
      expect(Answer.headers.get("X-Request-Id")).toBe("incoming-id-0001");
      expect(Body.Error.RequestId).toBe("incoming-id-0001");
    }

    const Direct = await App.request("/direct");
    expect(Direct.status).toBe(409);
    expect(((await Direct.json()) as { Error: { Code: string; Details: unknown[] } }).Error).toMatchObject({
      Code: "ORDER_EXISTS",
      Details: [{ Field: "Number" }],
    });
  });

  it("exposes the request id to handlers and adds the header to a raw Response", async () => {
    const App = new Hono();
    App.use("*", RequestId());
    App.get("/id", (C) => SendSuccess(C, { RequestId: GetRequestId(C) }));
    App.get("/raw", () => new Response("plain", { status: 200 }));

    const WithId = await App.request("/id", { headers: { "X-Request-Id": "incoming-id-0002" } });
    expect(((await WithId.json()) as { Data: { RequestId: string } }).Data.RequestId).toBe("incoming-id-0002");
    expect(WithId.headers.get("X-Request-Id")).toBe("incoming-id-0002");

    const Raw = await App.request("/raw");
    expect(await Raw.text()).toBe("plain");
    expect(Raw.headers.get("X-Request-Id")).toMatch(/^[A-Za-z0-9._-]{8,128}$/);
  });

  it("validates path parameters and headers, and passes the parsed value on", async () => {
    const App = new Hono();
    App.onError(CreateErrorHandler());
    const ParamSchema = ItemSchema.pick({ Name: true });
    App.get("/by-name/:Name", Validate("param", ParamSchema), (C) => SendSuccess(C, C.req.valid("param")));

    const Ok = await App.request("/by-name/Chair");
    expect(((await Ok.json()) as { Data: { Name: string } }).Data).toEqual({ Name: "Chair" });

    const Bad = await App.request("/by-name/C");
    expect(Bad.status).toBe(400);
    const Failure = ((await Bad.json()) as { Error: { Code: string; Message: string; Details: Array<{ Field: string }> } }).Error;
    expect(Failure.Code).toBe("VALIDATION_FAILED");
    expect(Failure.Message).toBe("Invalid request param");
    expect(Failure.Details.map((Detail) => Detail.Field)).toEqual(["Name"]);
  });

  it("serves health on a custom path and stores the service client on the context", async () => {
    const Health = CreateHealthRoute({ Database: () => true }, { Path: "/healthz", Service: "Orders" });
    const Answer = await Health.request("/healthz");
    expect(Answer.status).toBe(200);
    expect(((await Answer.json()) as { Data: { Service: string } }).Data.Service).toBe("Orders");
    expect((await Health.request("/health")).status).toBe(404);

    const Key = CreateServiceClientKey();
    const Client = { Id: "c1", Slug: "storefront", Scopes: ["*"], IsActive: true };
    const RequireServiceClient = CreateServiceAuth({ LookupByKeyHash: async (KeyHash) => (KeyHash === Key.KeyHash ? Client : null) });
    const App = new Hono<TServiceAuthEnv>();
    App.onError(CreateErrorHandler());
    App.get("/who", RequireServiceClient("anything:at-all"), (C) => SendSuccess(C, { FromHelper: GetServiceClient(C), FromVar: C.var.ServiceClient.Id }));
    const Who = await App.request("/who", { headers: { "X-Api-Key": Key.Key } });
    expect(((await Who.json()) as { Data: unknown }).Data).toEqual({ FromHelper: Client, FromVar: "c1" });
  });
});
