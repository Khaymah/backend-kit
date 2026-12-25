import { type NodePgDatabase } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import type { ILogger } from "../Logger/Logger.mjs";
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
export declare const PingDatabase: <TSchema extends Record<string, unknown>>(Db: NodePgDatabase<TSchema>, Logger?: ILogger) => Promise<boolean>;
export declare const CreateDatabase: <TSchema extends Record<string, unknown> = Record<string, unknown>>(Url: string, Options?: TCreateDatabaseOptions<TSchema>) => TDatabaseHandle<TSchema>;
export declare const RunMigrations: <TSchema extends Record<string, unknown>>(Db: NodePgDatabase<TSchema>, Folder: string, MigrationsSchema?: string) => Promise<void>;
