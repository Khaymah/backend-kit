# @khaymah/backend-kit

[العربية](README.md)

Shared backend building blocks: environment loading, logging, graceful shutdown, crypto helpers, application errors, the HTTP response contract, service-key authentication, a Hono adapter, a PostgreSQL adapter and Redis helpers.

The core does not depend on a web framework or a database driver. Adapters are separate entry points, each with its own optional peer dependency: Hono and PostgreSQL (Drizzle on `pg`). Another framework or database gets its own entry point when a project needs it.

**Status:** `0.1.0`. Until `1.0.0` a minor version may change the API; the changelog names every such change.

**Background:** [why this is a layer on Bun and Hono and not a new framework](https://github.com/Khaymah/backend-kit/blob/main/Docs/Why-A-Layer-Not-A-Framework.md), with the measurement behind the decision (in Arabic). The benchmark code and raw results are in [`Docs/Benchmark`](https://github.com/Khaymah/backend-kit/tree/main/Docs/Benchmark).

## Install

The package is not on npm. Install a release tag from GitHub; the tag's commit carries the compiled `dist`.

```bash
npm install "git+https://github.com/Khaymah/backend-kit.git#v0.1.0"
```

```bash
bun add "github:Khaymah/backend-kit#v0.1.0"
```

The lockfile of npm and of Bun records the commit the tag pointed at, so an install from the lockfile gets the same code even if the tag is moved later. Commit the lockfile.

## Requirements

- Node.js 20.3 or newer, or Bun.
- `zod` 4.3 or newer (peer dependency).
- The peer of each adapter you import, and nothing for the ones you do not:

| Entry point | Install as well |
|---|---|
| `/Hono` | `hono` 4.12 or newer, or 5. Hono 5 is published as an ES module only and itself requires Node.js 22.12; with it, `/Hono` needs Node.js 22.12 or newer, or Bun. A TypeScript project that compiles to CommonJS can import Hono 5 with `module: nodenext` (TypeScript 5.8 or newer) or `module: node20` (TypeScript 5.9 or newer), and not with `node16`, `node18` or `node10` resolution; an ES module project is not affected |
| `/HonoOpenApi` | `hono`, `hono-openapi` 1.3 or newer, `@scalar/hono-api-reference` 0.10, 0.11 or 0.12, `@standard-schema/spec`. Needs Node.js 22.12 or newer, or Bun. With Hono 5 take `@scalar/hono-api-reference` 0.12: the 0.10 and 0.11 lines declare Hono 4 only, and npm refuses to install them next to Hono 5 |
| `/Postgres` | `drizzle-orm` 0.45, `pg` 8.20 or newer |
| `/Redis`, and `CreateTestRedis` in `/Testing` | `ioredis` 5.10 or newer, or 6 |

Works from TypeScript and plain JavaScript, with `import` and with `require`. Both load the same compiled code, so `instanceof` checks on this package's classes hold across the two.

An adapter loads the CommonJS build of its peer even when your application loads the ES module build of the same package. The adapters do not rely on the class identity of `hono` or `drizzle-orm`, and this combination is tested on Node and on Bun against a real database.

## Entry points

There is no root export. Import the part you need:

| Entry point | What it gives you |
|---|---|
| `@khaymah/backend-kit/Env` | Zod helpers for environment variables, `LoadEnv` |
| `@khaymah/backend-kit/Logger` | `CreateLogger`, `NOOP_LOGGER`, `ILogger` |
| `@khaymah/backend-kit/Lifecycle` | `LifecycleManager`, `OnShutdown`, `InstallSignalHandlers`, `CreateInstanceId` |
| `@khaymah/backend-kit/Crypto` | Encryption, HMAC, hashing, API keys, webhook signatures |
| `@khaymah/backend-kit/Errors` | `AppError`, its subclasses, `ERROR_CODES` |
| `@khaymah/backend-kit/Http` | Response bodies, error mapper, validation details, request id, health checks, service-key authentication, schemas, HTTP client |
| `@khaymah/backend-kit/Stores` | `IServiceClientStore`, `CreateServiceClientKey` |
| `@khaymah/backend-kit/Hono` | `RequestId`, `CreateErrorHandler`, `NotFoundHandler`, the `Send…` helpers, `Validate`, `CreateHealthRoute`, `CreateServiceAuth` |
| `@khaymah/backend-kit/HonoOpenApi` | `Validate` that also documents the route, `MountApiDocs` |
| `@khaymah/backend-kit/Postgres` | `CreateDatabase`, `RunMigrations`, `BaseColumns`, the service clients table and store, `CreateTestDatabase` |
| `@khaymah/backend-kit/Redis` | `CreateRedisClient`, `DistributedLock` |
| `@khaymah/backend-kit/Testing` | `Sleep`, `WaitFor`, `CreateTestRedis` |

## Env

```ts
import { z } from "zod";
import { BASE_ENV_SHAPE, LoadEnv, ZEnvBoolean, ZEnvHexKey, ZEnvList, ZEnvUrl } from "@khaymah/backend-kit/Env";

export const Env = LoadEnv(
  z.object({
    ...BASE_ENV_SHAPE,
    DATABASE_URL: ZEnvUrl(),
    ENCRYPTION_KEY: ZEnvHexKey(),
    CORS_ORIGINS: ZEnvList(),
    ENABLE_DOCS: ZEnvBoolean(false),
  }),
);
```

`LoadEnv` reads `process.env` unless you pass another source, and throws `EnvValidationError` listing every problem at once. `BASE_ENV_SHAPE` covers `NODE_ENV`, `PORT`, `LOG_LEVEL`, `INSTANCE_ID` and `SHUTDOWN_DRAIN_TIMEOUT_MS`. Empty strings count as missing.

## Logger

```ts
import { CreateLogger } from "@khaymah/backend-kit/Logger";

const Logger = CreateLogger("Billing", "Server", { Level: "info" });
Logger.Info("Listening", { Port: 3000 });
Logger.Child("Invoices").Warn("Retrying", { Attempt: 2 });
```

Output is one JSON line per entry with `Level`, `Timestamp`, `Service`, `Module`, `Message` and your context keys. An `Error` in the context is written as `Name`, `Message`, `Stack`, its `Code` when it has one, and its `Cause` chain up to three levels. For a failed database query (an error that carries `query` and `params`), the statement is logged and the parameter values are not. Pretty output is on when `NODE_ENV` is `development`, or when you pass `Pretty: true`. Functions in this package that log take an optional `ILogger` and stay silent without one.

## Lifecycle

```ts
import { InstallSignalHandlers, OnShutdown, SHUTDOWN_ORDER } from "@khaymah/backend-kit/Lifecycle";

OnShutdown("HttpServer", () => Server.stop(), SHUTDOWN_ORDER.HTTP);
OnShutdown("Database", () => Pool.end(), SHUTDOWN_ORDER.CONNECTIONS);
InstallSignalHandlers({ DrainTimeoutMs: 15_000, Logger });
```

On `SIGTERM` or `SIGINT` the hooks run in ascending order, hooks with the same order run together, and the whole drain is bounded by `DrainTimeoutMs`. The process exits with `0` when every hook finished and `1` otherwise. `CreateInstanceId(Configured)` returns a new id on every call: the configured value (or host name and process id) followed by a random suffix.

## Crypto

```ts
import { CreateCipher, GenerateApiKey, HashApiKey, SafeCompare, SignWebhook, VerifyWebhook } from "@khaymah/backend-kit/Crypto";

const Cipher = CreateCipher(Env.ENCRYPTION_KEY);
const Stored = Cipher.Encrypt("value");
const Plain = Cipher.Decrypt(Stored);

const ApiKey = GenerateApiKey("svc");
const Matches = SafeCompare(HashApiKey(Provided), StoredHash);

const Header = SignWebhook(Secret, RawBody);
const Valid = VerifyWebhook([CurrentSecret, PreviousSecret], RawBody, Header);
```

- Encryption is AES-256-GCM with a random IV per value; the key is 32 bytes (64 hex characters). `Decrypt` throws `DecryptionError` for a wrong key or altered data. The encrypted value is not tied to the row or tenant it was stored for: someone who can write to the database can copy it to another row, and it still decrypts there. Change the key long before 2^32 values have been encrypted with it.
- `SafeCompare` compares in constant time and returns `false` when the expected value is empty.
- `SignWebhook` produces `t=<unix seconds>,v1=<hmac>` over `<timestamp>.<body>`. `VerifyWebhook` accepts several secrets (for rotation) and rejects signatures older than 300 seconds unless you pass another tolerance. `InspectWebhookSignature` returns the reason for a rejection. A tolerance that is not a finite number of zero or more throws `RangeError`, so a missing setting cannot switch the expiry check off.
- The signature covers the timestamp and the body, and nothing else. `BuildWebhookHeaders` also sends `X-Platform-Event-Id` and `X-Platform-Event-Type`, and those two headers are not signed: a receiver reads the event id and type from the signed body and uses the headers only for routing hints and logs.
- Nothing here remembers a delivery it has already seen. A captured delivery verifies again until its timestamp leaves the tolerance window, so a receiver stores the event id from the body and ignores an id it has already handled.
- `VerifyMetaSignature` checks an `X-Hub-Signature-256` header (`sha256=<hex>`).

## Errors

```ts
import { AuthInvalidError, ConflictError, ERROR_CODES, NotFoundError, RateLimitedError } from "@khaymah/backend-kit/Errors";

throw new NotFoundError("Order not found", [], "ORDER_NOT_FOUND");
throw new ConflictError("Order was changed by someone else", [], ERROR_CODES.EDIT_CONFLICT);
throw new AuthInvalidError();
throw new RateLimitedError("Too many requests", 30);
```

| Class | Status | Default code |
|---|---|---|
| `BadRequestError` | 400 | `BAD_REQUEST` |
| `ValidationError` | 400 | `VALIDATION_FAILED` |
| `AuthRequiredError` | 401 | `AUTH_REQUIRED` |
| `AuthInvalidError` | 401 | `AUTH_INVALID` |
| `ForbiddenError` | 403 | `FORBIDDEN` |
| `NotFoundError` | 404 | none: pass `<ENTITY>_NOT_FOUND` |
| `ConflictError` | 409 | `CONFLICT` |
| `RateLimitedError` | 429 | `RATE_LIMITED` |
| `InternalError` | 500 | `INTERNAL_ERROR` |
| `ServiceUnavailableError` | 503 | `SERVICE_UNAVAILABLE` |
| `UpstreamError` | 502, or 504 for a timeout | `UPSTREAM_ERROR`, `UPSTREAM_UNREACHABLE`, `UPSTREAM_TIMEOUT` |

Most constructors take `(Message, Details, Code)`. The exceptions: `RateLimitedError(Message, RetryAfterSeconds, Details)`, `ServiceUnavailableError(Message, Details, Code, RetryAfterSeconds)` and `InternalError(Message, Details)`. For a status with no class, use `new AppError(Message, StatusCode, Code, Details)`, for example a `422` business rule with its own code. Codes are `UPPER_SNAKE`, stable, and never renamed.

`UpstreamError` is thrown by the HTTP client. Its `Target`, `Status`, `Body` and `Attempts` stay on the error object and go to the log; they are never part of a response.

## Http

### Response contract

```json
{ "Success": true, "Data": { "Id": "0193…" }, "Message": "OK" }
```

```json
{ "Success": true, "Data": [], "Message": "OK", "Meta": { "Page": 1, "Limit": 20, "Total": 137 } }
```

```json
{ "Success": true, "Data": [], "Message": "OK", "Meta": { "Limit": 20, "NextCursor": "…", "HasMore": true } }
```

```json
{
  "Success": false,
  "Error": {
    "Code": "VALIDATION_FAILED",
    "Message": "Validation failed",
    "Details": [{ "Field": "Items.0.Quantity", "Code": "too_big", "Message": "Too big", "Params": { "Max": 50 } }],
    "RequestId": "0193…"
  }
}
```

`Details` is always an array. Validation details carry the field path, a code, a message and limits, never a submitted value. `Field` is the path inside the request body, so for a record it includes the key the client sent.

### Building responses

```ts
import { BuildSuccessBody, CreateErrorMapper, ResolveRequestId, ToErrorBody } from "@khaymah/backend-kit/Http";

const MapError = CreateErrorMapper(Logger);

const RequestId = ResolveRequestId(IncomingHeader);
const Ok = BuildSuccessBody(Rows, "OK", { Page: 1, Limit: 20, Total: 137 });

const Mapped = MapError(Thrown, { Method: "GET", Path: "/orders", RequestId });
const Body = ToErrorBody(Mapped);
```

The mapper does not send anything. It returns `Status`, `Headers` (`X-Request-Id`, and `Retry-After` on every `429` and `503`: the error's own hint, or 5 seconds when it has none) and the error fields; a framework adapter writes them to the response.

| Thrown value | Result |
|---|---|
| `AppError` | its status, code, message and details. For `VALIDATION_FAILED`, every detail is rebuilt as `{Field, Code, Message, Params?}` and the list is capped at 50 |
| `ZodError` | `400 VALIDATION_FAILED` with one detail per issue |
| anything else | `500 INTERNAL_ERROR`, message `Internal server error`, no details; the original error goes to the log only |

`MapClientStatusError(Status, Message, Request, Logger, Carried)` covers errors a framework raises itself, such as an unknown route (`404 NOT_FOUND`) or an oversized body (`413 PAYLOAD_TOO_LARGE`). A `429` gets `Retry-After`. `Carried` lets an adapter pass on the `RetryAfter` and `WwwAuthenticate` values it found on the framework's own error. A status outside 4xx is answered as `500 INTERNAL_ERROR` with a fixed message, and the original goes to the log.

`ResolveRequestId` keeps an incoming id made of 8 to 128 letters, digits, dots, dashes or underscores, and generates a UUID otherwise.

### Schemas

`PaginationQuerySchema` (`Page` default 1, `Limit` default 20, maximum 100), `CursorQuerySchema`, `SuccessResponseSchema`, `PaginatedResponseSchema`, `CursorPaginatedResponseSchema`, `ErrorResponseSchema`, `FieldErrorSchema`, `UuidSchema` and `ToOffset`.

### Health checks

```ts
import { RunHealthChecks } from "@khaymah/backend-kit/Http";

const Results = await RunHealthChecks({ Postgres: () => Pool.query("select 1").then(() => true), Redis: () => PingRedis(Client) }, 2_000);
```

Each check passes unless it returns `false`, throws, or runs past the timeout. Every result has `Name`, `Ok`, `LatencyMs` and, on failure, `Error`. `Error` can hold a raw driver message with host names and ports: log it, and return it only from an endpoint that is not public.

### Service-key authentication

```ts
import { CreateServiceAuthenticator } from "@khaymah/backend-kit/Http";

const Authenticate = CreateServiceAuthenticator({ LookupByKeyHash: Store.FindByKeyHash, Logger });
const Client = await Authenticate({ Authorization: Headers.authorization, ApiKey: Headers["x-api-key"] }, ["orders:write"], Path);
```

The key is read from `Authorization: Bearer <key>` first, then from the API key header. It is hashed with SHA-256 before the lookup, and only its first 12 characters are ever logged. A granted scope matches a required one when it is equal to it, is `*`, or is a namespace wildcard such as `orders:*`.

- When a request carries both headers, only the Bearer value is checked. A proxy that counts or attributes requests by `X-Api-Key` has to read the same header the application reads.
- An empty list of required scopes accepts every active client: the call authenticates and does not authorize. Do not build the list from configuration that can come back empty.
- Nothing here limits how often a caller may try. Each unknown key of a valid shape costs one lookup and one warning line, so put a rate limit by IP address in front of it: in the reverse proxy, or in a middleware that runs before this one.

| Case | Thrown |
|---|---|
| No key | `401 AUTH_REQUIRED`, details `[{ Reason: "MISSING_KEY" }]` |
| Key with a shape no key can have, or unknown | `401 AUTH_INVALID`, details `[{ Reason: "INVALID_KEY" }]` |
| Key of a deactivated client | `401 AUTH_INVALID`, details `[{ Reason: "INACTIVE_KEY" }]` |
| A required scope is missing | `403 FORBIDDEN`, details `[{ MissingScopes: [...] }]` |
| The lookup itself failed | `503 SERVICE_UNAVAILABLE` |

This function is framework-neutral. `/Hono` wraps it as a middleware.

### HTTP client

```ts
import { FetchJsonWithRetry } from "@khaymah/backend-kit/Http";

const Rates = await FetchJsonWithRetry(Url, { headers: { Authorization: `Bearer ${Token}` } }, { TimeoutMs: 5_000, Retries: 2, Parse: (Raw) => RatesSchema.parse(Raw) });
```

Defaults: 10 second timeout per attempt, 2 retries, exponential backoff with jitter, retry on `408`, `429`, `500`, `502`, `503`, `504`, and `Retry-After` is honoured up to `MaxBackoffMs` (10 seconds by default). Failures throw `UpstreamError`, including a success status whose body could not be read.

Retries apply to every method, `POST` included. For a request that must not run twice, pass `Retries: 0` or send an idempotency key.

## Stores

```ts
import { CreateServiceClientKey } from "@khaymah/backend-kit/Stores";
import type { IServiceClientStore } from "@khaymah/backend-kit/Stores";
```

`IServiceClientStore` is what service-key authentication needs from a database: `FindByKeyHash(KeyHash)` and `Register(Input)`. `/Postgres` implements it; an implementation for another database only has to satisfy the same interface. `CreateServiceClientKey(Prefix = "psk")` returns `{ Key, KeyHash, KeyPrefix }` for an implementation to store: the key is shown to its owner once, and only the hash and the 12-character prefix are kept.

## Hono

```ts
import { Hono } from "hono";
import {
  CreateErrorHandler,
  CreateHealthRoute,
  CreateServiceAuth,
  GetServiceClient,
  NotFoundHandler,
  RequestId,
  SendCreated,
  SendPaginated,
  Validate,
} from "@khaymah/backend-kit/Hono";
import type { TServiceAuthEnv } from "@khaymah/backend-kit/Hono";
import { PaginationQuerySchema } from "@khaymah/backend-kit/Http";

const RequireServiceClient = CreateServiceAuth({ LookupByKeyHash: Store.FindByKeyHash, Logger });

const App = new Hono<TServiceAuthEnv>();
App.use("*", RequestId());
App.onError(CreateErrorHandler(Logger));
App.notFound(NotFoundHandler);
App.route("/", CreateHealthRoute({ Postgres: Database.Ping }, { Service: "Orders", Logger }));

App.post("/orders", RequireServiceClient("orders:write"), Validate("json", OrderSchema), async (C) => {
  const Order = await CreateOrder(C.req.valid("json"), GetServiceClient(C).Id);
  return SendCreated(C, Order);
});

App.get("/orders", RequireServiceClient("orders:read"), Validate("query", PaginationQuerySchema), async (C) => {
  const { Page, Limit } = C.req.valid("query");
  const { Rows, Total } = await ListOrders(Page, Limit);
  return SendPaginated(C, Rows, { Page, Limit, Total });
});
```

- `RequestId()` resolves the request id once, exposes it through `GetRequestId(C)` and sets `X-Request-Id` on every response. Error responses get an id and the header even without it. It also wraps a thrown value that is not an `Error` in one, so the error handler answers it; Hono does not hand such a value to `onError` by itself.
- `CreateErrorHandler(Logger)` answers every thrown `Error` with the error contract: an `AppError`, a `ZodError`, Hono's own `HTTPException`, and any other error. For an `HTTPException`, a 4xx keeps its status and message, `Retry-After` and `WWW-Authenticate` on the exception's response are kept, a `429` without a hint gets `Retry-After: 5`, and any other status becomes `500 INTERNAL_ERROR`.
- `NotFoundHandler` answers an unknown route with `404 NOT_FOUND` and the message `Route not found`. The requested path is not repeated in the body.
- Senders: `SendSuccess(C, Data, Message?, Status?, Meta?)`, `SendCreated`, `SendAccepted`, `SendPaginated(C, Items, Meta, Message?)`, `SendCursorPaginated`, `SendNoContent` and `SendError(C, Status, Code, Message, Details?)`.
- `Validate(Target, Schema)` checks `json`, `query`, `param`, `header`, `cookie` or `form` against a zod schema and hands the parsed value to `C.req.valid(Target)`. Invalid input is `400 VALIDATION_FAILED` with the message `Invalid request <target>`; a body that is not JSON is `400 BAD_REQUEST`. The schema may contain asynchronous checks.
- `CreateHealthRoute(Checks, { Path, TimeoutMs, Service, Logger })` serves `GET /health`. All checks passing gives `200` with `{ Status: "ok", Service, Checks: [{ Name, Ok, LatencyMs }] }`. Any failure gives `503 SERVICE_UNAVAILABLE` with `Retry-After` and the same list as details; the failure text goes to the log, not to the response. The route has no authentication and runs every check on every request: keep it off the public network, or mount it behind your own middleware.
- `CreateServiceAuth(Options)` returns `RequireServiceClient(...Scopes)`. It reads `Authorization: Bearer <key>` or `X-Api-Key`, applies the rules in [Service-key authentication](#service-key-authentication) and stores the client for `GetServiceClient(C)`.

## HonoOpenApi

```ts
import { describeRoute } from "hono-openapi";
import { MountApiDocs, SERVICE_KEY_SECURITY, Validate } from "@khaymah/backend-kit/HonoOpenApi";

App.post("/orders", describeRoute({ summary: "Create an order", security: SERVICE_KEY_SECURITY }), Validate("json", OrderSchema), Handler);

MountApiDocs(App, { Title: "Orders", Version: "1.0.0", ServerUrls: ["https://api.example.com"] });
```

This `Validate` behaves like the one in `/Hono` and also adds the schema to the OpenAPI document; it accepts any Standard Schema. `MountApiDocs` serves the document at `/openapi.json` and a reference page at `/docs` (`SpecPath`, `DocsPath`), with the two service-key security schemes declared. Call it after the routes are registered and before the first request. On an application created with `basePath`, both paths are served under the base path and the page points at the document there.

It is a separate entry point because its reference page package is an ES module that needs Node.js 22; `/Hono` alone works from Node.js 20.3.

## Postgres

```ts
import { pgTable, varchar } from "drizzle-orm/pg-core";
import { BaseColumns, CreateDatabase, CreateServiceClientStore, CreateServiceClientsTable, RunMigrations } from "@khaymah/backend-kit/Postgres";

export const ServiceClients = CreateServiceClientsTable();
export const Orders = pgTable("Orders", { ...BaseColumns, Number: varchar("Number", { length: 32 }).notNull() });

const Database = CreateDatabase(Env.DATABASE_URL, { Schema: { ServiceClients, Orders }, ApplicationName: "orders", Logger });
await RunMigrations(Database.Db, "./Migrations");

const Store = CreateServiceClientStore(Database.Db, ServiceClients, { Logger });
const { Key } = await Store.Register({ Name: "Storefront", Slug: "storefront", Scopes: ["orders:*"] });

OnShutdown("Database", Database.Close, SHUTDOWN_ORDER.CONNECTIONS);
```

- `CreateDatabase(Url, Options)` returns `{ Db, Pool, Close, Ping }`: a Drizzle database on a `pg` pool. `Ping` returns `false` when the database does not answer and writes the reason to `Logger`. Defaults: 10 connections, 5 second connect timeout, 30 second idle timeout. TLS is decided by `pg` from `sslmode` in the URL, and this package adds nothing to it. With `pg` 8, `require`, `prefer`, `verify-ca` and `verify-full` all encrypt and verify the server certificate, `no-verify` encrypts without verifying it, and `disable` or no `sslmode` connects without TLS.
- `BaseColumns` are `Id` (a UUID v7 generated by the application, so ids sort by creation time), `CreatedAt` and `UpdatedAt` (`timestamptz`; `UpdatedAt` is refreshed by Drizzle on update) and `IsDeleted`. `NewId()` returns the same kind of id.
- `CreateServiceClientsTable(TableName = "ServiceClients")` is a table definition, not a migration: add it to your schema and let your migration tool generate the table.
- `CreateServiceClientStore(Db, Table, { TouchIntervalMs, Logger })` implements `IServiceClientStore`. `Register` returns the key once. `FindByKeyHash` skips soft-deleted rows, returns a deactivated client as inactive, and refreshes `LastUsedAt` in the background at most once per `TouchIntervalMs` (60 seconds; `0` turns it off) for each client in each process.
- `CreateTestDatabase(Name, { MigrationsFolder, Extensions, Schema })` is for tests only: it drops any database with that name on `TEST_DATABASE_URL_BASE` (default `postgresql://postgres:postgres@localhost:5432`), creates it again, runs the migrations, and returns the same handle plus `Reset()` (empties every table in `public`) and `Drop()`.

## Redis

```ts
import { CloseRedis, CreateRedisClient, DistributedLock } from "@khaymah/backend-kit/Redis";

const Client = CreateRedisClient({ Url: Env.REDIS_URL, KeyPrefix: "billing:", Logger });
const Lock = new DistributedLock({ Client, Logger });

await Lock.WithLock(`invoice:${Id}`, { TtlMs: 10_000, WaitMs: 2_000 }, async (Handle) => {
  await Lock.GuardedSetEx(Handle, `invoice:${Id}:state`, 60, "closed");
});

await CloseRedis(Client);
```

`WithLock` throws `LockTimeoutError` when the lock is not acquired within `WaitMs`, keeps extending the lock while the callback runs, and releases it afterwards. `GuardedSetEx` writes only while the lock is still held and throws `LockLostError` otherwise. `Handle.Fence` is a number that only grows, for writes that must reject a stale holder.

## Testing

```ts
import { CreateTestRedis, WaitFor } from "@khaymah/backend-kit/Testing";

const Redis = await CreateTestRedis(3);
await WaitFor(() => Processed === 2, 2_000);
await Redis.Flush();
await Redis.Close();
```

`CreateTestRedis` connects to `TEST_REDIS_URL` (default `redis://127.0.0.1:6379`) on the database index you pass (0 to 15).

## Development

```bash
bun install
```

```bash
bun run typecheck
```

```bash
bun run check:core
```

```bash
bun run test
```

```bash
bun run build
```

```bash
bun run smoke
```

```bash
bun run smoke:consumer
```

```bash
bun run smoke:postgres
```

- Tests run on Bun. Integration tests need Redis at `TEST_REDIS_URL` and a PostgreSQL server at `TEST_DATABASE_URL_BASE` whose role may create databases; `bun run test:unit` needs neither.
- `Tests/Suites` holds two suites meant to run against every adapter: `Contract.Suite` (the HTTP contract, run on Hono today) and `Store.Suite` (the service client store, run on PostgreSQL today). A new adapter is done when the matching suite passes on it.
- `build` compiles `Src` to `dist` as CommonJS, adds an ESM entry file per entry point, and writes an ESM copy of every declaration file so a project using `nodenext` resolves the peers' types the same way its own code does.
- `smoke` loads every entry point from `dist` with `require` and `import`, checks they expose the same objects, and drives the Hono adapter through both.
- `smoke:consumer` packs the package, installs it with its peers into an empty folder, repeats the smoke test there and type-checks a consumer file, together with the package's own declarations, under six TypeScript module settings. `--peers "hono@^5,@scalar/hono-api-reference@^0.12.0"` repeats it with other versions of the peers; CI does that for Hono 5.
- `smoke:postgres` loads the built package as an ES module, next to the application's own `drizzle-orm` and `hono`, and runs queries on a real database. It needs `TEST_DATABASE_URL_BASE`.
- `check:core` fails when a core folder (`Env`, `Logger`, `Lifecycle`, `Crypto`, `Errors`, `Http`, `Stores`) imports anything other than `node:` modules, `zod`, `pino` or `pino-pretty`, or when an adapter imports a package other than its own peer.

## Releases

A push to `main` that changes `version` in `package.json` runs the Release workflow. A version whose tag exists is skipped, and the workflow releases from `main` only.

1. It runs the checks.
2. A job with a read-only token builds `dist`, creates the tag `v<version>` on a commit that carries the build, and installs that commit as a dependency.
3. A second job, which installs nothing, checks the tag commit and pushes it. The tag must be one commit on top of the released commit and hold only `dist` (regular files only), `README.md`, `README.en.md`, `CHANGELOG.md` and `LICENSE` exactly as in the released commit, and `package.json` without `scripts` and `devDependencies`.
4. It installs the pushed tag from GitHub with npm and with Bun before it reports success.

## Source layout

- One folder per entry point under `Src`, each with an `Index.ts`.
- Relative imports carry the `.ts` extension; the build rewrites them.
- Core folders never import a framework or a driver. Anything that does lives in its own entry point with the dependency declared as an optional peer.
- An adapter never checks a peer's objects with `instanceof`: the application may have loaded another build of the same package.

## License

MIT. See [LICENSE](LICENSE).
