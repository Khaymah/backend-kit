# backend-kit v0.1.0

- Status: active
- Goal: Ship @khaymah/backend-kit v0.1.0: neutral core plus the Hono adapter on PostgreSQL, usable from JS and TS, for new projects (ADR-0002, ADR-0003, ADR-0004 as amended on 2026-12-25)
- Started: 2026-12-24

## Phase 1: M0 repo, build and core
Acceptance: typecheck, tests, build and dist smoke test pass on Bun and Node 20, 22, 24
- [x] Build pipeline: `tsconfig.build.json`, ESM entry files, declaration import rewrite, smoke tests on `dist`
- [x] Move `Env`, `Logger`, `Lifecycle`, `Crypto`, `Redis`, `Testing` and the HTTP client with their tests; no comments, no product names, `.ts` import extensions
- [x] Neutral `Errors` and `Http` with the ADR-0003 codes, with tests
- [x] `README.md` covering every entry point, and `CHANGELOG.md`
- [x] `ci.yml`: Bun job and Node 20, 22, 24 matrix; core import check
- [x] Independent review of the diff, findings fixed
- [x] Repository created, first commit pushed, CI green on GitHub

## Phase 2: M1 Hono and Postgres
Acceptance: contract and store suites pass, and the release tag installs from GitHub with npm and Bun
- [x] Release workflow: build `dist` and create the tag that carries it; install from that tag verified
- [x] `/Stores` interfaces and `Store.Suite`
- [x] `/Hono` adapter (error handler, senders, validation, health route, request id) and `Contract.Suite`
- [x] `/Postgres` (Drizzle and `pg`): base columns, service auth, the moved service-key test

Dropped by the owner on 2026-12-25: the pilot on one Bun project and one Node JS project. The package is for new projects only; existing projects stay as they are.

## Phase 3: release v0.1.0
Acceptance: security review done and v0.1.0 tagged
- [x] Security review of service auth
- [x] `CHANGELOG.md` and `README.md` final pass; tag `v0.1.0`

## Deferred
Decided by the owner on 2026-12-25: the package stops at Hono and PostgreSQL. Each of these is written when a new project needs it, and needs its own go-ahead.
- `/MariaDb` on the `mariadb` driver, parameterized queries only, with the store suite on both databases
- `/Fastify` adapter and the Joi details normalizer
- `/Nest` adapter and the class-validator details normalizer

## Notes
Decisions, blockers and anything the next session must know.

- Each phase needs the owner's explicit go-ahead before it starts.
- The repository is public under the MIT licence, by the owner's decision on 2026-12-24. The package is not published to npm; `private: true` stays in `package.json` until the npm scope is registered.
- First CI run on GitHub (2026-12-24) passed: 81 tests on Bun with Redis, build and both smoke tests on Node 20, 22 and 24.
- Unit tests run on Bun only (`bun:test`). On Node the coverage is the `dist` smoke tests.
- `ioredis` 6 was checked once by hand (typecheck and the full suite on 6.2.0); CI runs the 5.x line only.
- `zod` 4.3.0 (the peer floor) was checked once by hand: typecheck and the unit tests.
- Review fixes applied in M0: upstream details removed from responses, `Retry-After` default of 5 seconds on 429 and 503, validation details rebuilt per item, success status with an unreadable body is a failure in the HTTP client, `engines.node >= 20.3.0`.
- M1 code is released as tag `v0.1.0-rc.1` (2026-12-25). CI and Release passed on GitHub: 144 tests with Redis and PostgreSQL, Node 20.3.0, 20, 22 and 24, Bun, and the tag installed with npm and with Bun.
- Scope change by the owner on 2026-12-25: the package is for new projects only, no existing project is moved to it, and the adapters stop at Hono and PostgreSQL. The kit's stack file for Bun and Hono is being updated to point new projects at the package (Khaymah/sabry-claude-kit pull request 25).
- Found while sizing the dropped pilot: the adapter does not let a project keep its own response shape, which ADR-0004 mentions.
- Deviations from the approved structure, all in the M1 report: `/HonoOpenApi` is its own entry point; the suites live in `Tests/Suites` and are not shipped; `CreateTestDatabase` is in `/Postgres`; `ResolvePoolSsl` was dropped; the health route returns `SERVICE_UNAVAILABLE` without the failure text; the unknown-route message does not repeat the path.
- Under ES modules the adapters run on the CommonJS build of `hono` 4 and `drizzle-orm` while the application runs on the ES module build. Verified by `Scripts/Smoke.Postgres.mjs` on Node and Bun. Never use `instanceof` on a peer's class in an adapter.
- Hono 5 is an ES module package that needs Node.js 22.12. CI runs the type check, the adapter tests and the built package on it, with `@scalar/hono-api-reference` 0.12 (the first line that declares Hono 5; 0.11 was checked by hand). A CommonJS TypeScript project can import Hono 5 only with `module: nodenext` or `node20`.
- `pg` gives `sslmode` in the URL precedence over an explicit `ssl` option, so `ResolvePoolSsl` was not carried over.
- A local PostgreSQL role `kit_test` was created in this container for the integration tests; its URL is in `.agents/scratch/test-db.env` (ignored by git).
- Released as tag `v0.1.0` (2026-12-25). CI and Release passed on GitHub: 145 tests with Redis and PostgreSQL, the Hono 5 steps on Bun and on Node 22 and 24, the tag commit checked by the push-only job, and the tag installed with npm and with Bun. No project depends on the package yet.
- Security review before `v0.1.0` (2026-12-25): no authentication bypass, scope bypass or SQL injection found. Fixed: the release job that held a write token also installed packages (now a read-only build job and a push-only job that checks the tag commit with `Scripts/Release.Verify.mjs`), a tolerance of `NaN` switched the webhook expiry check off, `SafeCompare` matched two empty strings, actions were pinned by tag, and a release could be dispatched from any branch. Documented and left as they are: the webhook signature covers the timestamp and the body and not the event id and type headers, no replay cache, no rate limit in front of service-key authentication, Bearer wins over `X-Api-Key`, an empty scope list accepts any active client, no AAD in the encryption helper, the health route has no authentication.
- Open for the owner after the security review: `main` has no branch protection and there is no ruleset that stops a `v*` tag from being moved or deleted; signing the webhook event id and type would be a new `v2` signature next to `v1`.
- Open after the M1 review: `LastUsedAt` writes also move `UpdatedAt`; a deactivated key is told apart from an unknown one in `Details`.
- Open: queue entry point, zod 3 projects, webhook header names (`X-Platform-*` are fixed constants), a generic code for a framework `422`, a `ZodError` thrown while parsing internal data is answered as `400`, upstream URL paths appear in retry log lines.
