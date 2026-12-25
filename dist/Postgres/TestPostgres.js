"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.CreateTestDatabase = exports.BuildTestDatabaseUrl = exports.DEFAULT_TEST_DATABASE_URL_BASE = void 0;
const drizzle_orm_1 = require("drizzle-orm");
const pg_1 = require("pg");
const Db_Factory_ts_1 = require("./Db.Factory.js");
exports.DEFAULT_TEST_DATABASE_URL_BASE = "postgresql://postgres:postgres@localhost:5432";
const DATABASE_NAME_PATTERN = /^[a-z][a-z0-9_]{2,62}$/;
const EXTENSION_NAME_PATTERN = /^[a-z_][a-z0-9_-]*$/;
const BuildTestDatabaseUrl = (DatabaseName) => {
    const Parsed = new URL(process.env.TEST_DATABASE_URL_BASE ?? exports.DEFAULT_TEST_DATABASE_URL_BASE);
    Parsed.pathname = `/${DatabaseName}`;
    return Parsed.toString();
};
exports.BuildTestDatabaseUrl = BuildTestDatabaseUrl;
const RunAdminStatement = async (Statement) => {
    const AdminPool = new pg_1.Pool({ connectionString: (0, exports.BuildTestDatabaseUrl)("postgres"), max: 1, connectionTimeoutMillis: 5_000 });
    try {
        await AdminPool.query(Statement);
    }
    finally {
        await AdminPool.end();
    }
};
const CreateTestDatabase = async (Name, Options = {}) => {
    if (!DATABASE_NAME_PATTERN.test(Name)) {
        throw new Error(`Invalid test database name "${Name}" (lowercase letters, digits and _ only)`);
    }
    for (const Extension of Options.Extensions ?? []) {
        if (!EXTENSION_NAME_PATTERN.test(Extension))
            throw new Error(`Invalid extension name "${Extension}"`);
    }
    await RunAdminStatement(`DROP DATABASE IF EXISTS "${Name}" WITH (FORCE)`);
    await RunAdminStatement(`CREATE DATABASE "${Name}"`);
    const Url = (0, exports.BuildTestDatabaseUrl)(Name);
    const Handle = (0, Db_Factory_ts_1.CreateDatabase)(Url, { Schema: Options.Schema, PoolMax: 5, ApplicationName: `test:${Name}` });
    try {
        for (const Extension of Options.Extensions ?? []) {
            await Handle.Db.execute(drizzle_orm_1.sql.raw(`CREATE EXTENSION IF NOT EXISTS "${Extension}"`));
        }
        if (Options.MigrationsFolder) {
            await (0, Db_Factory_ts_1.RunMigrations)(Handle.Db, Options.MigrationsFolder);
        }
    }
    catch (ErrorInstance) {
        await Handle.Close();
        throw ErrorInstance;
    }
    return {
        ...Handle,
        Name,
        Url,
        Reset: async () => {
            const Tables = await Handle.Pool.query(`SELECT tablename AS "TableName" FROM pg_tables WHERE schemaname = 'public'`);
            if (Tables.rows.length === 0)
                return;
            const List = Tables.rows.map((Row) => `"public"."${Row.TableName.replace(/"/g, '""')}"`).join(", ");
            await Handle.Pool.query(`TRUNCATE ${List} RESTART IDENTITY CASCADE`);
        },
        Drop: async () => {
            await Handle.Close();
            await RunAdminStatement(`DROP DATABASE IF EXISTS "${Name}" WITH (FORCE)`);
        },
    };
};
exports.CreateTestDatabase = CreateTestDatabase;
