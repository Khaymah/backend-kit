# backend-kit v0.1.0

- Status: active
- Goal: Ship @khaymah/backend-kit v0.1.0: neutral core plus Hono, Fastify, Nest adapters on PostgreSQL and MariaDB, usable from JS and TS (ADR-0002, ADR-0003, ADR-0004)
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
Acceptance: contract and store suites pass, the Bun pilot project's tests pass on an rc tag
- [x] Release workflow: build `dist` and create the tag that carries it; install from that tag verified
- [x] `/Stores` interfaces and `Store.Suite`
- [x] `/Hono` adapter (error handler, senders, validation, health route, request id) and `Contract.Suite`
- [x] `/Postgres` (Drizzle and `pg`): base columns, service auth, the moved service-key test
- [ ] Pilot on one Bun project and one Node JS project with an rc tag

## Phase 3: M2 MariaDb
Acceptance: the same store suite passes on PostgreSQL and MariaDB
- [ ] `/MariaDb` on the `mariadb` driver, parameterized queries only
- [ ] MariaDB service in CI; pilot on one Node CommonJS project

## Phase 4: M3 Fastify
Acceptance: contract suite passes on Fastify with the Joi adapter
- [ ] `/Fastify` adapter and the Joi details normalizer
- [ ] Pilot on one Fastify project

## Phase 5: M4 Nest
Acceptance: contract suite passes on Nest with the class-validator adapter
- [ ] `/Nest` adapter and the class-validator details normalizer
- [ ] Pilot on the Nest project

## Phase 6: M5 release
Acceptance: security review done and v0.1.0 tagged
- [ ] Security review of `/MariaDb` and service auth
- [ ] `CHANGELOG.md` and `README.md` final pass; tag `v0.1.0`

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
- The pilot is the only open M1 item. It changes other repositories, so it waits for the owner's approval of the scope table.
- Deviations from the approved structure, all in the M1 report: `/HonoOpenApi` is its own entry point; the suites live in `Tests/Suites` and are not shipped; `CreateTestDatabase` is in `/Postgres`; `ResolvePoolSsl` was dropped; the health route returns `SERVICE_UNAVAILABLE` without the failure text; the unknown-route message does not repeat the path.
- Under ES modules the adapters run on the CommonJS build of `hono` 4 and `drizzle-orm` while the application runs on the ES module build. Verified by `Scripts/Smoke.Postgres.mjs` on Node and Bun. Never use `instanceof` on a peer's class in an adapter.
- Hono 5 is an ES module package that needs Node.js 22.12. `/Hono` passes the contract suite on it; `/HonoOpenApi` on Hono 5 depends on the reference page package, whose 0.10 line declares Hono 4.
- `pg` gives `sslmode` in the URL precedence over an explicit `ssl` option. The private project the code came from still carries a `ResolvePoolSsl` that has no effect.
- A local PostgreSQL role `kit_test` was created in this container for the integration tests; its URL is in `.agents/scratch/test-db.env` (ignored by git).
- Open after the M1 review: `LastUsedAt` writes also move `UpdatedAt`; a deactivated key is told apart from an unknown one in `Details`.
- Open: queue entry point, zod 3 projects, webhook header names (`X-Platform-*` are fixed constants), a generic code for a framework `422`, a `ZodError` thrown while parsing internal data is answered as `400`, upstream URL paths appear in retry log lines.
