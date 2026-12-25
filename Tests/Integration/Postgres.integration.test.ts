import { afterAll, beforeAll, beforeEach, describe, expect, it } from "bun:test";
import { resolve } from "node:path";
import { count, eq } from "drizzle-orm";
import { CreateHealthRoute } from "../../Src/Hono/Index.ts";
import { NOOP_LOGGER } from "../../Src/Logger/Index.ts";
import { CreateDatabase, CreateServiceClientStore, CreateTestDatabase, PingDatabase, RunMigrations } from "../../Src/Postgres/Index.ts";
import type { TTestDatabase } from "../../Src/Postgres/Index.ts";
import { ServiceClients, Widgets } from "../Fixtures/Fixture.Schema.ts";
import { RunServiceClientStoreSuite } from "../Suites/Store.Suite.ts";
import type { TStoreHarness } from "../Suites/Store.Suite.ts";

const MIGRATIONS = resolve(__dirname, "../Fixtures/Migrations");
const SCHEMA = { ServiceClients, Widgets };
const UUID_V7 = /^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

let Database: TTestDatabase<typeof SCHEMA>;

beforeAll(async () => {
  Database = await CreateTestDatabase("kit_test_postgres", { MigrationsFolder: MIGRATIONS, Schema: SCHEMA });
});

afterAll(async () => {
  await Database.Drop();
});

const Harness: TStoreHarness = {
  CreateStore: (Options) => CreateServiceClientStore(Database.Db, ServiceClients, Options),
  ReadRow: async (Id) => {
    const [Row] = await Database.Db.select().from(ServiceClients).where(eq(ServiceClients.Id, Id));
    if (!Row) return null;
    return {
      KeyHash: Row.KeyHash,
      KeyPrefix: Row.KeyPrefix,
      Scopes: Row.Scopes,
      IsActive: Row.IsActive,
      LastUsedAt: Row.LastUsedAt,
      Serialized: JSON.stringify(Row),
    };
  },
  CountRows: async () => {
    const [Row] = await Database.Db.select({ Total: count() }).from(ServiceClients);
    return Row.Total;
  },
  SetActive: async (Id, IsActive) => {
    await Database.Db.update(ServiceClients).set({ IsActive }).where(eq(ServiceClients.Id, Id));
  },
  SoftDelete: async (Id) => {
    await Database.Db.update(ServiceClients).set({ IsDeleted: true }).where(eq(ServiceClients.Id, Id));
  },
  SetStoredScopes: async (Id, Value) => {
    await Database.Db.update(ServiceClients)
      .set({ Scopes: Value as string[] })
      .where(eq(ServiceClients.Id, Id));
  },
  Reset: () => Database.Reset(),
};

RunServiceClientStoreSuite("PostgreSQL", () => Harness);

describe("Postgres entry point", () => {
  beforeEach(async () => {
    await Database.Reset();
  });

  it("applies migrations once and answers a ping", async () => {
    await RunMigrations(Database.Db, MIGRATIONS);
    expect(await Database.Ping()).toBe(true);
    expect(await PingDatabase(Database.Db)).toBe(true);
    const Applied = await Database.Pool.query<{ Count: string }>(`SELECT count(*)::text AS "Count" FROM drizzle.__drizzle_migrations`);
    expect(Applied.rows[0].Count).toBe("1");
  });

  it("gives base columns a time-ordered id, UTC timestamps and a soft-delete flag, and refreshes UpdatedAt", async () => {
    const [First] = await Database.Db.insert(Widgets).values({ Name: "a" }).returning();
    const [Second] = await Database.Db.insert(Widgets).values({ Name: "b" }).returning();
    expect(First.Id).toMatch(UUID_V7);
    expect(Second.Id > First.Id).toBe(true);
    expect(First.CreatedAt).toBeInstanceOf(Date);
    expect(First.IsDeleted).toBe(false);
    const Column = await Database.Pool.query<{ DataType: string }>(
      `SELECT data_type AS "DataType" FROM information_schema.columns WHERE table_name = 'Widgets' AND column_name = 'CreatedAt'`,
    );
    expect(Column.rows[0].DataType).toBe("timestamp with time zone");

    await new Promise((Resolve) => setTimeout(Resolve, 5));
    const [Updated] = await Database.Db.update(Widgets).set({ Name: "a2" }).where(eq(Widgets.Id, First.Id)).returning();
    expect((Updated.UpdatedAt as Date).getTime()).toBeGreaterThan((First.UpdatedAt as Date).getTime());
  });

  it("installs a hyphenated extension, closes its pool when a migration fails, and logs why a ping failed", async () => {
    const WithExtension = await CreateTestDatabase("kit_test_extension", { Extensions: ["uuid-ossp"] });
    try {
      const Installed = await WithExtension.Pool.query<{ Name: string }>(`SELECT extname AS "Name" FROM pg_extension WHERE extname = 'uuid-ossp'`);
      expect(Installed.rows.length).toBe(1);
    } finally {
      await WithExtension.Drop();
    }

    await expect(CreateTestDatabase("kit_test_broken", { MigrationsFolder: resolve(__dirname, "../Fixtures/NoSuchFolder") })).rejects.toThrow();
    const Leftover = await Database.Pool.query<{ Total: number }>(
      `SELECT count(*)::int AS "Total" FROM pg_stat_activity WHERE datname = 'kit_test_broken'`,
    );
    expect(Leftover.rows[0].Total).toBe(0);
    await Database.Pool.query(`DROP DATABASE IF EXISTS "kit_test_broken" WITH (FORCE)`);

    const Warnings: Array<Record<string, unknown> | undefined> = [];
    const Logger = { ...NOOP_LOGGER, Warn: (_Message: string, Context?: Record<string, unknown>) => void Warnings.push(Context) };
    const Unreachable = CreateDatabase("postgresql://nobody@127.0.0.1:1/none", { ConnectionTimeoutMs: 500, Logger });
    expect(await Unreachable.Ping()).toBe(false);
    expect(Warnings[0]?.Error).toBeInstanceOf(Error);
    await Promise.all([Unreachable.Close(), Unreachable.Close()]);
    expect(Unreachable.Pool.ended).toBe(true);
  });

  it("rejects a second row with the same key hash", async () => {
    const Registered = await CreateServiceClientStore(Database.Db, ServiceClients).Register({ Name: "Storefront", Slug: "storefront", Scopes: [] });
    const [Row] = await Database.Db.select().from(ServiceClients).where(eq(ServiceClients.Id, Registered.Id));
    const Duplicate = await Database.Db.insert(ServiceClients)
      .values({ Name: "dup", Slug: "x", KeyHash: Row.KeyHash, KeyPrefix: "x", Scopes: [] })
      .then(
        () => null,
        (ErrorInstance: unknown) => ErrorInstance,
      );
    expect(Duplicate).toBeInstanceOf(Error);
    expect(String((Duplicate as Error & { cause?: unknown }).cause ?? (Duplicate as Error).message)).toContain("ServiceClients_KeyHash_unique");
  });

  it("empties every table on Reset and feeds the health route", async () => {
    await Database.Db.insert(Widgets).values({ Name: "x" });
    await Database.Reset();
    expect((await Database.Db.select().from(Widgets)).length).toBe(0);

    const Health = CreateHealthRoute({ Postgres: Database.Ping });
    expect((await Health.request("/health")).status).toBe(200);
  });
});
