import { eq, sql } from "drizzle-orm";
import type { NodePgDatabase } from "drizzle-orm/node-postgres";
import { boolean, index, jsonb, pgTable, timestamp, varchar } from "drizzle-orm/pg-core";
import type { ILogger } from "../Logger/Logger.ts";
import { NOOP_LOGGER } from "../Logger/Logger.ts";
import { CreateServiceClientKey } from "../Stores/ServiceClients.Store.ts";
import type {
  IServiceClientStore,
  TRegisterServiceClientInput,
  TRegisteredServiceClient,
  TServiceClient,
} from "../Stores/ServiceClients.Store.ts";
import { BaseColumns } from "./BaseColumns.ts";

export const SERVICE_CLIENTS_TABLE = "ServiceClients";

export const CreateServiceClientsTable = (TableName: string = SERVICE_CLIENTS_TABLE) =>
  pgTable(
    TableName,
    {
      Id: BaseColumns.Id,
      Name: varchar("Name", { length: 120 }).notNull(),
      Slug: varchar("Slug", { length: 64 }).notNull(),
      KeyHash: varchar("KeyHash", { length: 64 }).notNull().unique(`${TableName}_KeyHash_unique`),
      KeyPrefix: varchar("KeyPrefix", { length: 32 }).notNull(),
      Scopes: jsonb("Scopes").$type<string[]>().notNull().default(sql`'[]'::jsonb`),
      IsActive: boolean("IsActive").notNull().default(true),
      LastUsedAt: timestamp("LastUsedAt", { withTimezone: true }),
      CreatedAt: BaseColumns.CreatedAt,
      UpdatedAt: BaseColumns.UpdatedAt,
      IsDeleted: BaseColumns.IsDeleted,
    },
    (Table) => [index(`${TableName}_Slug_idx`).on(Table.Slug)],
  );

export type TServiceClientsTable = ReturnType<typeof CreateServiceClientsTable>;

export type TServiceClientRow = TServiceClientsTable["$inferSelect"];

export type TServiceClientStoreOptions = {
  TouchIntervalMs?: number;
  Logger?: ILogger;
};

const ToScopes = (Value: unknown): string[] =>
  Array.isArray(Value) ? Value.filter((Scope): Scope is string => typeof Scope === "string") : [];

export const CreateServiceClientStore = <TSchema extends Record<string, unknown>>(
  Db: NodePgDatabase<TSchema>,
  Table: TServiceClientsTable,
  Options: TServiceClientStoreOptions = {},
): IServiceClientStore => {
  const TouchIntervalMs = Options.TouchIntervalMs ?? 60_000;
  const Logger = Options.Logger ?? NOOP_LOGGER;
  const LastTouched = new Map<string, number>();

  const Touch = (Id: string): void => {
    if (TouchIntervalMs <= 0) return;
    const Now = Date.now();
    if (Now - (LastTouched.get(Id) ?? 0) < TouchIntervalMs) return;
    LastTouched.set(Id, Now);
    Db.update(Table)
      .set({ LastUsedAt: new Date(Now) })
      .where(eq(Table.Id, Id))
      .catch((ErrorInstance: unknown) => {
        Logger.Warn("ServiceClients LastUsedAt update failed", { Id, Error: ErrorInstance });
      });
  };

  return {
    FindByKeyHash: async (KeyHash: string): Promise<TServiceClient | null> => {
      const [Row] = await Db.select({ Id: Table.Id, Slug: Table.Slug, Scopes: Table.Scopes, IsActive: Table.IsActive })
        .from(Table)
        .where(sql`${Table.KeyHash} = ${KeyHash} AND ${Table.IsDeleted} IS NOT TRUE`)
        .limit(1);
      if (!Row) return null;
      if (Row.IsActive) Touch(Row.Id);
      return { Id: Row.Id, Slug: Row.Slug, Scopes: ToScopes(Row.Scopes), IsActive: Row.IsActive };
    },

    Register: async (Input: TRegisterServiceClientInput): Promise<TRegisteredServiceClient> => {
      const Generated = CreateServiceClientKey(Input.Prefix);
      const [Row] = await Db.insert(Table)
        .values({
          Name: Input.Name,
          Slug: Input.Slug,
          Scopes: Input.Scopes,
          KeyHash: Generated.KeyHash,
          KeyPrefix: Generated.KeyPrefix,
        })
        .returning({ Id: Table.Id });
      return { Id: Row.Id, Key: Generated.Key, KeyPrefix: Generated.KeyPrefix };
    },
  };
};
