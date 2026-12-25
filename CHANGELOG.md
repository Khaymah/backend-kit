# Changelog

All notable changes to this package are recorded here. Versions follow semantic versioning; anything before `0.1.0` is a release candidate and may change without notice.

## Unreleased

### Documentation

- `README.md` is now in Arabic. The English text moved to `README.en.md`, and a release tag carries both files.
- `Docs/Why-A-Layer-Not-A-Framework.md` (in Arabic) explains why this is a layer on Bun and Hono and not a new framework. `Docs/Benchmark` holds the code and the raw results of the measurement it quotes, with a README in Arabic and in English.

## 0.1.0

The first release: the neutral core, the Hono adapter and the PostgreSQL adapter. An adapter for another framework or database is added when a project needs it.

### Security

- `InspectWebhookSignature` and `VerifyWebhook` throw `RangeError` for a tolerance that is not a finite number of zero or more, and for a current time that is not finite. `NaN`, which is what `Number(undefined)` gives for a missing setting, used to switch the expiry check off.
- `SafeCompare` returns `false` when the expected value is empty. Two empty strings used to compare as equal.
- Release workflow: the build and the install test run in a job with a read-only token, and a separate job that installs nothing checks the tag commit and pushes it: one commit on the released commit, `dist` made of regular files only, the other files unchanged, and no `scripts` in `package.json`. Actions are pinned to commits, the other jobs do not keep the checkout credentials, the npm install of the consumer test runs without lifecycle scripts, and the workflow releases from `main` only.

### Changed

- The peer range of `@scalar/hono-api-reference` is `^0.10.0 || ^0.11.0 || ^0.12.0`. The 0.12 line is the first that declares Hono 5, so `/HonoOpenApi` now installs with npm next to Hono 5.
- CI runs the type check, the adapter tests and the built package (every entry point, and the PostgreSQL smoke test) with Hono 5 and `@scalar/hono-api-reference` 0.12, on Bun and on Node.js 22 and 24. The 0.11 line was checked by hand and is not in CI.
- The consumer smoke test takes `--peers` to install other versions of the peers. With an ES-module-only Hono it skips the two TypeScript settings under which a CommonJS file cannot import Hono 5 at all (`node10` resolution and `module: node16`).

### Documentation

- What a webhook signature covers (the timestamp and the body, not the event id and type headers), and that ignoring a repeated delivery is the receiver's job.
- Service-key authentication: which header wins when a request carries both, what an empty scope list means, and that a rate limit belongs in front of it.
- The encryption helper does not tie a value to its row, and the health route has no authentication.

## 0.1.0-rc.1

### Added

- `/Stores`: `IServiceClientStore`, `CreateServiceClientKey` and the service client types.
- `/Http`: `CreateServiceAuthenticator`, `ExtractServiceKey` and `FindMissingScopes`, service-key authentication that does not depend on a framework.
- `/Hono`: `RequestId`, `GetRequestId`, `CreateErrorHandler`, `NotFoundHandler`, the `Send…` helpers including `SendCursorPaginated`, a zod `Validate`, `CreateHealthRoute` and `CreateServiceAuth`. Works with Hono 4.12 and with Hono 5.
- `/HonoOpenApi`: a `Validate` that also documents the route, `MountApiDocs` and the service-key security schemes. Separate from `/Hono` because its reference page package needs Node.js 22.
- `/Postgres`: `CreateDatabase`, `RunMigrations`, `PingDatabase`, `BaseColumns`, `NewId`, `CreateServiceClientsTable`, `CreateServiceClientStore` and `CreateTestDatabase`.
- Release workflow: a version change on `main` builds `dist` and creates a tag that installs with npm and with Bun.
- ESM declaration files (`.d.mts`) for every module, so a `nodenext` project resolves the peers' types the same way as its own code.
- Contract and store suites under `Tests/Suites`, written to run against every adapter.
- `/Logger`: an `Error` in the context is logged with its `Code` and its `Cause` chain. A failed database query is logged with its statement and without its parameter values.
- `/Http`: `MapClientStatusError` sets `Retry-After` on a `429` and accepts `Retry-After` and `WWW-Authenticate` values carried from the framework's error.

### Changed from the code this package was extracted from

- The health route answers a failing check with `503 SERVICE_UNAVAILABLE` (was `SERVICE_UNHEALTHY`) and `Retry-After`. Its response lists `Name`, `Ok` and `LatencyMs` for each check; the failure text is logged and no longer returned.
- The unknown-route message is `Route not found`; it no longer repeats the method and the path.
- Service authentication answers a missing key with `401 AUTH_REQUIRED` and an unknown or deactivated key with `401 AUTH_INVALID` (both were `UNAUTHORIZED`).
- `Validate` in `/Hono` needs only `hono` and `zod`. The variant built on `hono-openapi` is in `/HonoOpenApi`.
- `RegisterServiceClient(Db, Table, Input)` and `CreateDrizzleServiceClientLookup(Db, Table, Options)` are replaced by `CreateServiceClientStore(Db, Table, Options)`, which has `Register` and `FindByKeyHash`.
- `CreateTestDatabase` is exported from `/Postgres`, not `/Testing`, so `/Testing` does not require `pg`.
- `SendError` and the error handler work without the request id middleware: they resolve the id themselves.
- The Hono error handler keeps `Retry-After` and `WWW-Authenticate` from an `HTTPException`, and `RequestId()` turns a thrown value that is not an `Error` into a `500` in the contract.
- `Validate` accepts schemas with asynchronous checks.
- The reference page of `MountApiDocs` finds the document on an application created with `basePath`.
- `PingDatabase` takes a logger and writes why the ping failed. `CreateTestDatabase` accepts extension names with a hyphen, such as `uuid-ossp`, and closes its pool when an extension or a migration fails.
- `ResolvePoolSsl` is not carried over. `pg` gives `sslmode` in the URL precedence over an explicit `ssl` option, so the helper had no effect on the connection.

### Fixed

- The Hono error handler recognized `HTTPException` by class, which failed when the application loaded `hono` as an ES module: a `413` was answered as `500`. It now recognizes it by shape.
- The Redis declarations used the default export of `ioredis`, which does not resolve as a type for a `nodenext` ES module project.

## 0.1.0-rc.0

### Added

- Build pipeline: one CommonJS implementation compiled by `tsc`, plus an ESM entry file per entry point, so `require` and `import` share the same classes.
- `/Env`: zod helpers for environment variables and `LoadEnv`.
- `/Logger`: `CreateLogger` (pino, PascalCase JSON lines) and `NOOP_LOGGER`.
- `/Lifecycle`: ordered graceful shutdown (`LifecycleManager`) and `CreateInstanceId`.
- `/Crypto`: AES-256-GCM encryption, HMAC and hashing helpers, API key generation, webhook signing and verification.
- `/Errors`: `AppError` and its subclasses, and the generic error codes.
- `/Http`: response body builders, the error mapper, validation details for zod, request id helper, health checks runner, response and pagination schemas, and an HTTP client with retries.
- `/Redis`: Redis client factory and a distributed lock with fencing tokens.
- `/Testing`: `Sleep`, `WaitFor` and a Redis test helper.

### Changed from the code this package was extracted from

- Validation errors are `400 VALIDATION_FAILED` (was `422 VALIDATION_ERROR`).
- `UnauthorizedError` is replaced by `AuthRequiredError` (`AUTH_REQUIRED`) and `AuthInvalidError` (`AUTH_INVALID`).
- `NotFoundError` requires an entity code such as `ORDER_NOT_FOUND`; the bare `NOT_FOUND` code is only produced for an unknown route.
- Every error body carries `RequestId`, and every mapped error carries the `X-Request-Id` header.
- `ServiceUnavailableError` accepts a retry hint. `Retry-After` is set on every `429` and `503`, with 5 seconds when the error has no hint.
- Validation details may carry `Params` (`Max`, `Min`, `Format`), are rebuilt one by one as `{Field, Code, Message, Params?}`, and are capped at 50 entries. An unrecognized key is reported without its name.
- `UpstreamError` no longer puts the upstream address, status and attempt count in the response details; they are logged instead.
- The HTTP client treats a success status whose body cannot be read as a failure (`UpstreamError`). It used to return an empty body.
- Error log entries use `ErrorMessage` for the error text, because `Message` is the key of the log line itself; `5xx` entries also carry the error and its cause.
- `AppError.StatusCode` is a plain `number`; the errors no longer import a web framework.
