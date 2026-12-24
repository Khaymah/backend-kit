# @khaymah/backend-kit

Shared backend building blocks: environment loading, logging, graceful shutdown, crypto helpers, application errors, the HTTP response contract and Redis helpers.

The core does not depend on a web framework or a database driver. Framework adapters (Hono, Fastify, Nest) and store adapters (PostgreSQL, MariaDB) are separate entry points and are not part of this version yet.

**Status:** pre-release (`0.1.0-rc`). No installable tag exists yet, and the API may still change.

## Requirements

- Node.js 20.3 or newer, or Bun.
- `zod` 4.3 or newer (peer dependency).
- `ioredis` 5.10 or newer, or 6, only when you use `/Redis` or `/Testing`.

Works from TypeScript and plain JavaScript, with `import` and with `require`. Both load the same compiled code, so `instanceof` checks hold across the two.

## Entry points

There is no root export. Import the part you need:

| Entry point | What it gives you |
|---|---|
| `@khaymah/backend-kit/Env` | Zod helpers for environment variables, `LoadEnv` |
| `@khaymah/backend-kit/Logger` | `CreateLogger`, `NOOP_LOGGER`, `ILogger` |
| `@khaymah/backend-kit/Lifecycle` | `LifecycleManager`, `OnShutdown`, `InstallSignalHandlers`, `CreateInstanceId` |
| `@khaymah/backend-kit/Crypto` | Encryption, HMAC, hashing, API keys, webhook signatures |
| `@khaymah/backend-kit/Errors` | `AppError`, its subclasses, `ERROR_CODES` |
| `@khaymah/backend-kit/Http` | Response bodies, error mapper, validation details, request id, health checks, schemas, HTTP client |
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

Output is one JSON line per entry with `Level`, `Timestamp`, `Service`, `Module`, `Message` and your context keys. Pretty output is on when `NODE_ENV` is `development`, or when you pass `Pretty: true`. Functions in this package that log take an optional `ILogger` and stay silent without one.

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

- Encryption is AES-256-GCM with a random IV per value; the key is 32 bytes (64 hex characters). `Decrypt` throws `DecryptionError` for a wrong key or altered data.
- `SafeCompare` compares in constant time.
- `SignWebhook` produces `t=<unix seconds>,v1=<hmac>` over `<timestamp>.<body>`. `VerifyWebhook` accepts several secrets (for rotation) and rejects signatures older than 300 seconds unless you pass another tolerance. `InspectWebhookSignature` returns the reason for a rejection.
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

`MapClientStatusError(Status, Message, Request, Logger)` covers errors a framework raises itself, such as an unknown route (`404 NOT_FOUND`) or an oversized body (`413 PAYLOAD_TOO_LARGE`). A status outside 4xx is answered as `500 INTERNAL_ERROR` with a fixed message, and the original goes to the log.

`ResolveRequestId` keeps an incoming id made of 8 to 128 letters, digits, dots, dashes or underscores, and generates a UUID otherwise.

### Schemas

`PaginationQuerySchema` (`Page` default 1, `Limit` default 20, maximum 100), `CursorQuerySchema`, `SuccessResponseSchema`, `PaginatedResponseSchema`, `CursorPaginatedResponseSchema`, `ErrorResponseSchema`, `FieldErrorSchema`, `UuidSchema` and `ToOffset`.

### Health checks

```ts
import { RunHealthChecks } from "@khaymah/backend-kit/Http";

const Results = await RunHealthChecks({ Postgres: () => Pool.query("select 1").then(() => true), Redis: () => PingRedis(Client) }, 2_000);
```

Each check passes unless it returns `false`, throws, or runs past the timeout. Every result has `Name`, `Ok`, `LatencyMs` and, on failure, `Error`. `Error` can hold a raw driver message with host names and ports: log it, and return it only from an endpoint that is not public.

### HTTP client

```ts
import { FetchJsonWithRetry } from "@khaymah/backend-kit/Http";

const Rates = await FetchJsonWithRetry(Url, { headers: { Authorization: `Bearer ${Token}` } }, { TimeoutMs: 5_000, Retries: 2, Parse: (Raw) => RatesSchema.parse(Raw) });
```

Defaults: 10 second timeout per attempt, 2 retries, exponential backoff with jitter, retry on `408`, `429`, `500`, `502`, `503`, `504`, and `Retry-After` is honoured up to `MaxBackoffMs` (10 seconds by default). Failures throw `UpstreamError`, including a success status whose body could not be read.

Retries apply to every method, `POST` included. For a request that must not run twice, pass `Retries: 0` or send an idempotency key.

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

- Tests run on Bun. Integration tests need Redis at `TEST_REDIS_URL`; `bun run test:unit` needs nothing.
- `build` compiles `Src` to `dist` as CommonJS and adds an ESM entry file per entry point.
- `smoke` loads every entry point from `dist` with `require` and `import` and checks they expose the same objects.
- `smoke:consumer` packs the package, installs it into an empty folder, repeats the smoke test there and type-checks a consumer file under six TypeScript module settings.
- `check:core` fails when `Env`, `Logger`, `Lifecycle`, `Crypto`, `Errors` or `Http` import anything other than `node:` modules, `zod`, `pino` or `pino-pretty`.

## Source layout

- One folder per entry point under `Src`, each with an `Index.ts`.
- Relative imports carry the `.ts` extension; the build rewrites them.
- Core folders never import a framework or a driver. Anything that does lives in its own entry point with the dependency declared as an optional peer.

## License

MIT. See [LICENSE](LICENSE).
