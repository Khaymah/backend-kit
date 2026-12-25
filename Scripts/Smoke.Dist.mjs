import Assert from "node:assert/strict";
import { createRequire } from "node:module";

const Require = createRequire(import.meta.url);
const CAN_REQUIRE_ESM = Boolean(process.versions.bun) || process.features.require_module === true;
const ENTRY_POINTS = ["Env", "Logger", "Lifecycle", "Crypto", "Errors", "Http", "Stores", "Hono", "Postgres", "Redis", "Testing"];
if (CAN_REQUIRE_ESM) ENTRY_POINTS.push("HonoOpenApi");
const INTEROP_KEYS = new Set(["default", "module.exports", "__esModule"]);

const NamedExports = (Namespace) =>
  Object.keys(Namespace)
    .filter((Name) => !INTEROP_KEYS.has(Name))
    .sort();

for (const Subpath of ENTRY_POINTS) {
  const Imported = await import(`@khaymah/backend-kit/${Subpath}`);
  const Required = Require(`@khaymah/backend-kit/${Subpath}`);
  Assert.ok(NamedExports(Imported).length > 0, `import "@khaymah/backend-kit/${Subpath}" exposes no named exports`);
  Assert.deepEqual(NamedExports(Imported), NamedExports(Required), `import and require disagree on ${Subpath}`);
  for (const Name of NamedExports(Imported)) {
    Assert.equal(Imported[Name], Required[Name], `${Subpath}.${Name} is a different object under import and require`);
  }
}

const { AppError, ConflictError } = await import("@khaymah/backend-kit/Errors");
const { CreateErrorMapper } = await import("@khaymah/backend-kit/Http");
const RequiredErrors = Require("@khaymah/backend-kit/Errors");

const Thrown = new RequiredErrors.ConflictError("Already exists");
Assert.ok(Thrown instanceof AppError);
Assert.ok(Thrown instanceof ConflictError);
const REQUEST = { Method: "GET", Path: "/smoke", RequestId: "smoke-12345678" };
Assert.equal(CreateErrorMapper()(Thrown, REQUEST).Status, 409);

const { z } = await import("zod");
const Parsed = z.object({ Name: z.string().min(2) }).safeParse({ Name: "x" });
Assert.equal(Parsed.success, false);
const Invalid = CreateErrorMapper()(Parsed.error, REQUEST);
Assert.equal(Invalid.Status, 400);
Assert.equal(Invalid.Code, "VALIDATION_FAILED");
Assert.deepEqual(Invalid.Details.map((Detail) => Detail.Field), ["Name"]);

const { Hono } = await import("hono");
const { HTTPException } = await import("hono/http-exception");
const { CreateErrorHandler, CreateHealthRoute, RequestId, SendSuccess, Validate } = await import("@khaymah/backend-kit/Hono");
const App = new Hono();
App.use("*", RequestId());
App.onError(CreateErrorHandler());
App.route("/", CreateHealthRoute({ Database: () => true, Cache: () => false }));
App.post("/items", Validate("json", z.object({ Name: z.string().min(2) })), (C) => SendSuccess(C, C.req.valid("json")));
App.get("/ok", (C) => SendSuccess(C, { A: 1 }));
App.get("/conflict", () => {
  throw new RequiredErrors.ConflictError("Already exists");
});
App.get("/too-large", () => {
  throw new HTTPException(413, { message: "Body too large" });
});
Assert.deepEqual(await (await App.request("/ok")).json(), { Success: true, Data: { A: 1 }, Message: "OK" });
const ConflictAnswer = await App.request("/conflict");
Assert.equal(ConflictAnswer.status, 409);
Assert.equal((await ConflictAnswer.json()).Error.Code, "CONFLICT");
const TooLarge = await App.request("/too-large");
Assert.equal(TooLarge.status, 413);
Assert.equal((await TooLarge.json()).Error.Code, "PAYLOAD_TOO_LARGE");

const Malformed = await App.request("/items", { method: "POST", headers: { "Content-Type": "application/json" }, body: "{not json" });
Assert.equal(Malformed.status, 400);
Assert.equal((await Malformed.json()).Error.Code, "BAD_REQUEST");
const Unhealthy = await App.request("/health", { headers: { "X-Request-Id": "smoke-12345678" } });
Assert.equal(Unhealthy.status, 503);
Assert.equal(Unhealthy.headers.get("X-Request-Id"), "smoke-12345678");
Assert.equal(Unhealthy.headers.get("Retry-After"), "5");
const UnhealthyBody = await Unhealthy.json();
Assert.equal(UnhealthyBody.Error.Code, "SERVICE_UNAVAILABLE");
Assert.equal(UnhealthyBody.Error.RequestId, "smoke-12345678");

const { BaseColumns, CreateServiceClientsTable } = await import("@khaymah/backend-kit/Postgres");
const { getTableColumns } = await import("drizzle-orm");
const { pgTable } = await import("drizzle-orm/pg-core");
Assert.deepEqual(Object.keys(getTableColumns(pgTable("Things", { ...BaseColumns }))).sort(), ["CreatedAt", "Id", "IsDeleted", "UpdatedAt"]);
Assert.ok(Object.keys(getTableColumns(CreateServiceClientsTable())).includes("KeyHash"));

const Skipped = CAN_REQUIRE_ESM ? "" : " (HonoOpenApi skipped: this runtime cannot require an ES module)";
console.log(`import: ${ENTRY_POINTS.length} entry points ok on ${process.version}${Skipped}`);
