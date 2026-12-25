import { type TDatabaseHandle } from "./Db.Factory.mjs";
export declare const DEFAULT_TEST_DATABASE_URL_BASE = "postgresql://postgres:postgres@localhost:5432";
export type TTestDatabaseOptions<TSchema extends Record<string, unknown>> = {
    MigrationsFolder?: string;
    Extensions?: string[];
    Schema?: TSchema;
};
export type TTestDatabase<TSchema extends Record<string, unknown>> = TDatabaseHandle<TSchema> & {
    Name: string;
    Url: string;
    Reset: () => Promise<void>;
    Drop: () => Promise<void>;
};
export declare const BuildTestDatabaseUrl: (DatabaseName: string) => string;
export declare const CreateTestDatabase: <TSchema extends Record<string, unknown> = Record<string, unknown>>(Name: string, Options?: TTestDatabaseOptions<TSchema>) => Promise<TTestDatabase<TSchema>>;
