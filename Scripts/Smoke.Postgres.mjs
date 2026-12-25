import Assert from "node:assert/strict";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { eq, sql } from "drizzle-orm";
import { pgTable, varchar } from "drizzle-orm/pg-core";
import { Hono } from "hono";
import { HashApiKey } from "@khaymah/backend-kit/Crypto";
import { CreateErrorHandler, CreateHealthRoute, CreateServiceAuth, GetServiceClient, SendSuccess } from "@khaymah/backend-kit/Hono";
import { BaseColumns, CreateServiceClientStore, CreateServiceClientsTable, CreateTestDatabase } from "@khaymah/backend-kit/Postgres";

if (!process.env.TEST_DATABASE_URL_BASE) {
  console.error("Set TEST_DATABASE_URL_BASE to a PostgreSQL server this check may create a database on");
  process.exit(1);
}

const Migrations = join(dirname(fileURLToPath(import.meta.url)), "..", "Tests", "Fixtures", "Migrations");
const ServiceClients = CreateServiceClientsTable();
const Widgets = pgTable("Widgets", { ...BaseColumns, Name: varchar("Name", { length: 64 }).notNull() });
const Runtime = process.versions.bun ? "bun" : "node";
const Database = await CreateTestDatabase(`kit_smoke_${Runtime}`, { MigrationsFolder: Migrations, Schema: { ServiceClients, Widgets } });

try {
  const { Db } = Database;

  const [Created] = await Db.insert(Widgets).values({ Name: "first" }).returning();
  Assert.match(Created.Id, /^[0-9a-f]{8}-[0-9a-f]{4}-7/);
  Assert.equal(Created.IsDeleted, false);
  Assert.ok(Created.CreatedAt instanceof Date);

  const [Found] = await Db.select().from(Widgets).where(eq(Widgets.Id, Created.Id));
  Assert.equal(Found.Name, "first");

  const [Renamed] = await Db.update(Widgets).set({ Name: "second" }).where(eq(Widgets.Id, Created.Id)).returning();
  Assert.equal(Renamed.Name, "second");
  Assert.ok(Renamed.UpdatedAt.getTime() >= Created.UpdatedAt.getTime());

  const Related = await Db.query.Widgets.findFirst({ where: eq(Widgets.Name, "second") });
  Assert.equal(Related.Id, Created.Id);

  const Counted = await Db.execute(sql`SELECT count(*)::int AS "Total" FROM ${Widgets} WHERE ${Widgets.Name} = ${"second"}`);
  Assert.equal(Counted.rows[0].Total, 1);

  await Assert.rejects(
    Db.transaction(async (Tx) => {
      await Tx.insert(Widgets).values({ Name: "rolled back" });
      throw new Error("abort");
    }),
    /abort/,
  );
  Assert.equal((await Db.select().from(Widgets)).length, 1);

  const Store = CreateServiceClientStore(Db, ServiceClients, { TouchIntervalMs: 0 });
  const Registered = await Store.Register({ Name: "Smoke", Slug: "smoke", Scopes: ["widgets:*"] });
  const [Row] = await Db.select().from(ServiceClients).where(eq(ServiceClients.Id, Registered.Id));
  Assert.equal(Row.KeyHash, HashApiKey(Registered.Key));
  Assert.deepEqual(Row.Scopes, ["widgets:*"]);

  const RequireServiceClient = CreateServiceAuth({ LookupByKeyHash: Store.FindByKeyHash });
  const App = new Hono();
  App.onError(CreateErrorHandler());
  App.route("/", CreateHealthRoute({ Postgres: Database.Ping }));
  App.get("/widgets", RequireServiceClient("widgets:read"), async (C) =>
    SendSuccess(C, { By: GetServiceClient(C).Slug, Names: (await Db.select().from(Widgets)).map((Widget) => Widget.Name) }),
  );

  Assert.equal((await App.request("/health")).status, 200);
  Assert.equal((await App.request("/widgets")).status, 401);
  const Listed = await App.request("/widgets", { headers: { Authorization: `Bearer ${Registered.Key}` } });
  Assert.equal(Listed.status, 200);
  Assert.deepEqual((await Listed.json()).Data, { By: "smoke", Names: ["second"] });

  await Db.update(ServiceClients).set({ IsActive: false }).where(eq(ServiceClients.Id, Registered.Id));
  const Inactive = await App.request("/widgets", { headers: { "X-Api-Key": Registered.Key } });
  Assert.equal(Inactive.status, 401);
  Assert.equal((await Inactive.json()).Error.Code, "AUTH_INVALID");

  console.log(`postgres: built package works with the application's own drizzle-orm and hono on ${Runtime} ${process.version}`);
} finally {
  await Database.Drop();
}
