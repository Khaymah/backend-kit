# Changelog

All notable changes to this package are recorded here. Versions follow semantic versioning; anything before `0.1.0` is a release candidate and may change without notice.

## Unreleased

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
