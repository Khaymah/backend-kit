const Assert = require("node:assert/strict");

const CAN_REQUIRE_ESM = Boolean(process.versions.bun) || process.features.require_module === true;

const ENTRY_POINTS = {
  Env: "LoadEnv",
  Logger: "CreateLogger",
  Lifecycle: "LifecycleManager",
  Crypto: "SafeCompare",
  Errors: "AppError",
  Http: "CreateErrorMapper",
  Stores: "CreateServiceClientKey",
  Hono: "CreateErrorHandler",
  Postgres: "CreateDatabase",
  Redis: "CreateRedisClient",
  Testing: "Sleep",
};
if (CAN_REQUIRE_ESM) ENTRY_POINTS.HonoOpenApi = "MountApiDocs";

for (const [Subpath, Name] of Object.entries(ENTRY_POINTS)) {
  const Loaded = require(`@khaymah/backend-kit/${Subpath}`);
  Assert.equal(typeof Loaded[Name], "function", `require("@khaymah/backend-kit/${Subpath}") has no ${Name}`);
}

const { AppError, ConflictError, RateLimitedError } = require("@khaymah/backend-kit/Errors");
const { CreateErrorMapper, ToErrorBody, BuildSuccessBody } = require("@khaymah/backend-kit/Http");
const { HmacSha256Hex, SafeCompare, HashApiKey } = require("@khaymah/backend-kit/Crypto");

const REQUEST = { Method: "GET", Path: "/smoke", RequestId: "smoke-12345678" };
const MapError = CreateErrorMapper();

const Conflict = MapError(new ConflictError("Already exists"), REQUEST);
Assert.ok(new ConflictError() instanceof AppError);
Assert.deepEqual(ToErrorBody(Conflict), {
  Success: false,
  Error: { Code: "CONFLICT", Message: "Already exists", Details: [], RequestId: "smoke-12345678" },
});
Assert.equal(Conflict.Status, 409);
Assert.equal(MapError(new RateLimitedError("Slow down", 2.5), REQUEST).Headers["Retry-After"], "3");
Assert.equal(MapError(new Error("boom"), REQUEST).Code, "INTERNAL_ERROR");
Assert.deepEqual(BuildSuccessBody({ A: 1 }), { Success: true, Data: { A: 1 }, Message: "OK" });
Assert.ok(SafeCompare(HmacSha256Hex("secret", "body"), HmacSha256Hex("secret", "body")));

const CheckAdapters = async () => {
  const { Hono } = require("hono");
  const { z } = require("zod");
  const Adapter = require("@khaymah/backend-kit/Hono");
  const { CreateServiceClientKey } = require("@khaymah/backend-kit/Stores");
  const JSON_HEADERS = { "Content-Type": "application/json" };

  const Key = CreateServiceClientKey();
  Assert.equal(Key.KeyHash, HashApiKey(Key.Key));
  const Client = { Id: "c1", Slug: "smoke", Scopes: ["items:*"], IsActive: true };
  const RequireServiceClient = Adapter.CreateServiceAuth({
    LookupByKeyHash: async (KeyHash) => (KeyHash === Key.KeyHash ? Client : null),
  });

  const App = new Hono();
  App.use("*", Adapter.RequestId());
  App.onError(Adapter.CreateErrorHandler());
  App.notFound(Adapter.NotFoundHandler);
  App.post("/items", RequireServiceClient("items:write"), Adapter.Validate("json", z.object({ Name: z.string().min(2) })), (C) =>
    Adapter.SendCreated(C, { Name: C.req.valid("json").Name, By: Adapter.GetServiceClient(C).Slug }),
  );

  const Missing = await App.request("/missing", { headers: { "X-Request-Id": "smoke-12345678" } });
  Assert.equal(Missing.status, 404);
  Assert.equal(Missing.headers.get("X-Request-Id"), "smoke-12345678");
  Assert.deepEqual(await Missing.json(), {
    Success: false,
    Error: { Code: "NOT_FOUND", Message: "Route not found", Details: [], RequestId: "smoke-12345678" },
  });

  const NoKey = await App.request("/items", { method: "POST", headers: JSON_HEADERS, body: "{}" });
  Assert.equal(NoKey.status, 401);
  Assert.equal((await NoKey.json()).Error.Code, "AUTH_REQUIRED");

  const Authorized = { ...JSON_HEADERS, Authorization: `Bearer ${Key.Key}` };
  const Invalid = await App.request("/items", { method: "POST", headers: Authorized, body: JSON.stringify({ Name: "x" }) });
  Assert.equal(Invalid.status, 400);
  Assert.equal((await Invalid.json()).Error.Code, "VALIDATION_FAILED");

  const Created = await App.request("/items", { method: "POST", headers: Authorized, body: JSON.stringify({ Name: "Chair" }) });
  Assert.equal(Created.status, 201);
  Assert.deepEqual(await Created.json(), { Success: true, Data: { Name: "Chair", By: "smoke" }, Message: "Created" });

  const Postgres = require("@khaymah/backend-kit/Postgres");
  const Handle = Postgres.CreateDatabase("postgresql://smoke@127.0.0.1:1/smoke", { ConnectionTimeoutMs: 500 });
  const Store = Postgres.CreateServiceClientStore(Handle.Db, Postgres.CreateServiceClientsTable());
  Assert.equal(typeof Store.FindByKeyHash, "function");
  Assert.equal(await Handle.Ping(), false);
  await Handle.Close();
  Assert.match(Postgres.NewId(), /^[0-9a-f]{8}-[0-9a-f]{4}-7/);

  if (!CAN_REQUIRE_ESM) return;
  const { MountApiDocs } = require("@khaymah/backend-kit/HonoOpenApi");
  const Documented = new Hono();
  MountApiDocs(Documented, { Title: "Smoke", Version: "1.0.0" });
  const Spec = await Documented.request("/openapi.json");
  Assert.equal(Spec.status, 200);
  Assert.equal((await Spec.json()).info.title, "Smoke");
};

CheckAdapters().then(
  () => {
    const Skipped = CAN_REQUIRE_ESM ? "" : " (HonoOpenApi skipped: this runtime cannot require an ES module)";
    console.log(`require: ${Object.keys(ENTRY_POINTS).length} entry points ok on ${process.version}${Skipped}`);
  },
  (ErrorInstance) => {
    console.error(ErrorInstance);
    process.exit(1);
  },
);
