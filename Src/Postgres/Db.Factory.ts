import { sql } from "drizzle-orm";
import { drizzle, type NodePgDatabase } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { Pool } from "pg";
import type { ILogger } from "../Logger/Logger.ts";
import { NOOP_LOGGER } from "../Logger/Logger.ts";

export type TDatabase<TSchema extends Record<string, unknown> = Record<string, unknown>> = NodePgDatabase<TSchema> & {
  $client: Pool;
};

export type TCreateDatabaseOptions<TSchema extends Record<string, unknown>> = {
  Schema?: TSchema;
  PoolMax?: number;
  ApplicationName?: string;
  ConnectionTimeoutMs?: number;
  IdleTimeoutMs?: number;
  Logger?: ILogger;
};

export type TDatabaseHandle<TSchema extends Record<string, unknown>> = {
  Db: TDatabase<TSchema>;
  Pool: Pool;
  Close: () => Promise<void>;
  Ping: () => Promise<boolean>;
};

export const PingDatabase = async <TSchema extends Record<string, unknown>>(
  Db: NodePgDatabase<TSchema>,
  Logger: ILogger = NOOP_LOGGER,
): Promise<boolean> => {
  try {
    await Db.execute(sql`SELECT 1`);
    return true;
  } catch (ErrorInstance: unknown) {
    Logger.Warn("Postgres ping failed", { Error: ErrorInstance });
    return false;
  }
};

export const CreateDatabase = <TSchema extends Record<string, unknown> = Record<string, unknown>>(
  Url: string,
  Options: TCreateDatabaseOptions<TSchema> = {},
): TDatabaseHandle<TSchema> => {
  const Logger = Options.Logger ?? NOOP_LOGGER;
  const PoolInstance = new Pool({
    connectionString: Url,
    max: Options.PoolMax ?? 10,
    connectionTimeoutMillis: Options.ConnectionTimeoutMs ?? 5_000,
    idleTimeoutMillis: Options.IdleTimeoutMs ?? 30_000,
    application_name: Options.ApplicationName,
  });
  PoolInstance.on("error", (ErrorInstance: Error) => {
    Logger.Error("Postgres pool error", { Error: ErrorInstance });
  });

  const Db = (Options.Schema
    ? drizzle({ client: PoolInstance, schema: Options.Schema })
    : drizzle({ client: PoolInstance })) as TDatabase<TSchema>;

  let Closing: Promise<void> | null = null;
  return {
    Db,
    Pool: PoolInstance,
    Close: (): Promise<void> => (Closing ??= PoolInstance.end()),
    Ping: () => PingDatabase(Db, Logger),
  };
};

export const RunMigrations = async <TSchema extends Record<string, unknown>>(
  Db: NodePgDatabase<TSchema>,
  Folder: string,
  MigrationsSchema: string = "drizzle",
): Promise<void> => {
  await migrate(Db, { migrationsFolder: Folder, migrationsSchema: MigrationsSchema });
};
