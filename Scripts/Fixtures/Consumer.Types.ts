import { SafeCompare } from "@khaymah/backend-kit/Crypto";
import { LoadEnv } from "@khaymah/backend-kit/Env";
import { AppError, ConflictError, ERROR_CODES } from "@khaymah/backend-kit/Errors";
import { CreateErrorHandler, CreateHealthRoute, CreateServiceAuth, GetServiceClient, RequestId, SendSuccess, Validate } from "@khaymah/backend-kit/Hono";
import type { TServiceAuthEnv } from "@khaymah/backend-kit/Hono";
import { MountApiDocs, Validate as ValidateDocumented } from "@khaymah/backend-kit/HonoOpenApi";
import { BuildSuccessBody, CreateErrorMapper, CreateServiceAuthenticator, PaginationQuerySchema, ToErrorBody } from "@khaymah/backend-kit/Http";
import type { TApiErrorResponse, TApiSuccessResponse } from "@khaymah/backend-kit/Http";
import { LifecycleManager } from "@khaymah/backend-kit/Lifecycle";
import { CreateLogger, NOOP_LOGGER } from "@khaymah/backend-kit/Logger";
import type { ILogger } from "@khaymah/backend-kit/Logger";
import { BaseColumns, CreateDatabase, CreateServiceClientStore, CreateServiceClientsTable, NewId, RunMigrations } from "@khaymah/backend-kit/Postgres";
import { CreateRedisClient } from "@khaymah/backend-kit/Redis";
import { CreateServiceClientKey } from "@khaymah/backend-kit/Stores";
import type { IServiceClientStore, TServiceClient } from "@khaymah/backend-kit/Stores";
import { Sleep } from "@khaymah/backend-kit/Testing";
import { eq } from "drizzle-orm";
import { pgTable, varchar } from "drizzle-orm/pg-core";
import { Hono } from "hono";
import { z } from "zod";

type TIsAny<TValue> = 0 extends 1 & TValue ? true : false;

const Logger: ILogger = NOOP_LOGGER;
const Mapped = CreateErrorMapper(Logger)(new ConflictError("Already exists"), { Method: "GET", Path: "/x", RequestId: "consumer-1234" });
const Page = PaginationQuerySchema.parse({}).Page;

export const ErrorBody: TApiErrorResponse = ToErrorBody(Mapped);
export const SuccessBody: TApiSuccessResponse<{ Page: number }> = BuildSuccessBody({ Page });
export const Status: number = Mapped.Status;
export const Code: string = ERROR_CODES.CONFLICT;
export const IsKnown: boolean = new ConflictError() instanceof AppError;

const ServiceClients = CreateServiceClientsTable();
const Widgets = pgTable("Widgets", { ...BaseColumns, Name: varchar("Name", { length: 64 }).notNull() });
const Database = CreateDatabase("postgresql://consumer@127.0.0.1:5432/consumer", { Schema: { ServiceClients, Widgets }, Logger });
const Store: IServiceClientStore = CreateServiceClientStore(Database.Db, ServiceClients);
const RequireServiceClient = CreateServiceAuth({ LookupByKeyHash: Store.FindByKeyHash, Logger });
const Authenticate = CreateServiceAuthenticator({ LookupByKeyHash: Store.FindByKeyHash });
const ItemSchema = z.object({ Name: z.string().min(2), Quantity: z.number().int() });

export const App = new Hono<TServiceAuthEnv>();
App.use("*", RequestId());
App.onError(CreateErrorHandler(Logger));
App.route("/", CreateHealthRoute({ Postgres: Database.Ping }));

App.post("/widgets", RequireServiceClient("widgets:write"), Validate("json", ItemSchema), async (C) => {
  const Body = C.req.valid("json");
  const Client: TServiceClient = GetServiceClient(C);
  const BodyIsTyped: [TIsAny<typeof Body>, TIsAny<typeof Body.Quantity>] = [false, false];
  const Name: string = Body.Name;
  const [Created] = await Database.Db.insert(Widgets).values({ Name }).returning();
  const [Found] = await Database.Db.select().from(Widgets).where(eq(Widgets.Id, Created.Id)).limit(1);
  const [Renamed] = await Database.Db.update(Widgets).set({ Name: `${Name}!` }).where(eq(Widgets.Id, Found.Id)).returning({ Id: Widgets.Id });
  const Related = await Database.Db.query.Widgets.findFirst({ where: eq(Widgets.Name, Name) });
  const RowIsTyped: [TIsAny<typeof Created>, TIsAny<typeof Found.Name>, TIsAny<typeof Renamed.Id>, TIsAny<typeof Related>] = [false, false, false, false];
  const FoundName: string = Found.Name;
  return SendSuccess(C, { Id: Renamed.Id, Name: FoundName, By: Client.Slug, Typed: [BodyIsTyped, RowIsTyped] });
});

App.get("/widgets", ValidateDocumented("query", PaginationQuerySchema), (C) => {
  const Query = C.req.valid("query");
  const QueryIsTyped: [TIsAny<typeof Query>, TIsAny<typeof Query.Limit>] = [false, false];
  const Limit: number = Query.Limit;
  return SendSuccess(C, { Limit, Typed: QueryIsTyped });
});

MountApiDocs(App, { Title: "Consumer", Version: "1.0.0" });

export const Migrate = (): Promise<void> => RunMigrations(Database.Db, "./Migrations");
export const Check = (): Promise<TServiceClient> => Authenticate({ ApiKey: CreateServiceClientKey().Key }, ["widgets:read"]);
export const Id: string = NewId();

export const NothingIsAny: [
  TIsAny<typeof SafeCompare>,
  TIsAny<typeof LoadEnv>,
  TIsAny<typeof AppError>,
  TIsAny<typeof CreateErrorMapper>,
  TIsAny<typeof Mapped>,
  TIsAny<typeof Page>,
  TIsAny<typeof LifecycleManager>,
  TIsAny<typeof CreateLogger>,
  TIsAny<ILogger>,
  TIsAny<ReturnType<typeof CreateRedisClient>>,
  TIsAny<typeof Sleep>,
  TIsAny<typeof Database.Db>,
  TIsAny<typeof Database.Pool>,
  TIsAny<typeof ServiceClients>,
  TIsAny<typeof ServiceClients.$inferSelect.Scopes>,
  TIsAny<typeof Widgets.$inferSelect.Id>,
  TIsAny<typeof RequireServiceClient>,
  TIsAny<ReturnType<typeof CreateHealthRoute>>,
  TIsAny<typeof Validate>,
  TIsAny<typeof ValidateDocumented>,
  TIsAny<typeof MountApiDocs>,
] = [false, false, false, false, false, false, false, false, false, false, false, false, false, false, false, false, false, false, false, false, false];
