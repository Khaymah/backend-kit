import Assert from "node:assert/strict";
import { createRequire } from "node:module";

const Require = createRequire(import.meta.url);
const ENTRY_POINTS = ["Env", "Logger", "Lifecycle", "Crypto", "Errors", "Http", "Redis", "Testing"];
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

console.log(`import: ${ENTRY_POINTS.length} entry points ok on ${process.version}`);
