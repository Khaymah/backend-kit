import { sql } from "drizzle-orm";
import { Pool } from "pg";
import { CreateDatabase, RunMigrations, type TDatabaseHandle } from "./Db.Factory.ts";

export const DEFAULT_TEST_DATABASE_URL_BASE = "postgresql://postgres:postgres@localhost:5432";

const DATABASE_NAME_PATTERN = /^[a-z][a-z0-9_]{2,62}$/;
const EXTENSION_NAME_PATTERN = /^[a-z_][a-z0-9_-]*$/;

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

export const BuildTestDatabaseUrl = (DatabaseName: string): string => {
  const Parsed = new URL(process.env.TEST_DATABASE_URL_BASE ?? DEFAULT_TEST_DATABASE_URL_BASE);
  Parsed.pathname = `/${DatabaseName}`;
  return Parsed.toString();
};

const RunAdminStatement = async (Statement: string): Promise<void> => {
  const AdminPool = new Pool({ connectionString: BuildTestDatabaseUrl("postgres"), max: 1, connectionTimeoutMillis: 5_000 });
  try {
    await AdminPool.query(Statement);
  } finally {
    await AdminPool.end();
  }
};

export const CreateTestDatabase = async <TSchema extends Record<string, unknown> = Record<string, unknown>>(
  Name: string,
  Options: TTestDatabaseOptions<TSchema> = {},
): Promise<TTestDatabase<TSchema>> => {
  if (!DATABASE_NAME_PATTERN.test(Name)) {
    throw new Error(`Invalid test database name "${Name}" (lowercase letters, digits and _ only)`);
  }
  for (const Extension of Options.Extensions ?? []) {
    if (!EXTENSION_NAME_PATTERN.test(Extension)) throw new Error(`Invalid extension name "${Extension}"`);
  }
  await RunAdminStatement(`DROP DATABASE IF EXISTS "${Name}" WITH (FORCE)`);
  await RunAdminStatement(`CREATE DATABASE "${Name}"`);

  const Url = BuildTestDatabaseUrl(Name);
  const Handle = CreateDatabase<TSchema>(Url, { Schema: Options.Schema, PoolMax: 5, ApplicationName: `test:${Name}` });
  try {
    for (const Extension of Options.Extensions ?? []) {
      await Handle.Db.execute(sql.raw(`CREATE EXTENSION IF NOT EXISTS "${Extension}"`));
    }
    if (Options.MigrationsFolder) {
      await RunMigrations(Handle.Db, Options.MigrationsFolder);
    }
  } catch (ErrorInstance: unknown) {
    await Handle.Close();
    throw ErrorInstance;
  }

  return {
    ...Handle,
    Name,
    Url,
    Reset: async (): Promise<void> => {
      const Tables = await Handle.Pool.query<{ TableName: string }>(
        `SELECT tablename AS "TableName" FROM pg_tables WHERE schemaname = 'public'`,
      );
      if (Tables.rows.length === 0) return;
      const List = Tables.rows.map((Row) => `"public"."${Row.TableName.replace(/"/g, '""')}"`).join(", ");
      await Handle.Pool.query(`TRUNCATE ${List} RESTART IDENTITY CASCADE`);
    },
    Drop: async (): Promise<void> => {
      await Handle.Close();
      await RunAdminStatement(`DROP DATABASE IF EXISTS "${Name}" WITH (FORCE)`);
    },
  };
};
