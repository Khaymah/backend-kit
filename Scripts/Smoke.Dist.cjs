const Assert = require("node:assert/strict");

const ENTRY_POINTS = {
  Env: "LoadEnv",
  Logger: "CreateLogger",
  Lifecycle: "LifecycleManager",
  Crypto: "SafeCompare",
  Errors: "AppError",
  Http: "CreateErrorMapper",
  Redis: "CreateRedisClient",
  Testing: "Sleep",
};

for (const [Subpath, Name] of Object.entries(ENTRY_POINTS)) {
  const Loaded = require(`@khaymah/backend-kit/${Subpath}`);
  Assert.equal(typeof Loaded[Name], "function", `require("@khaymah/backend-kit/${Subpath}") has no ${Name}`);
}

const { AppError, ConflictError, RateLimitedError } = require("@khaymah/backend-kit/Errors");
const { CreateErrorMapper, ToErrorBody, BuildSuccessBody } = require("@khaymah/backend-kit/Http");
const { HmacSha256Hex, SafeCompare } = require("@khaymah/backend-kit/Crypto");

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

console.log(`require: ${Object.keys(ENTRY_POINTS).length} entry points ok on ${process.version}`);
