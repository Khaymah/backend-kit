"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.RunMigrations = exports.CreateDatabase = exports.PingDatabase = void 0;
const drizzle_orm_1 = require("drizzle-orm");
const node_postgres_1 = require("drizzle-orm/node-postgres");
const migrator_1 = require("drizzle-orm/node-postgres/migrator");
const pg_1 = require("pg");
const Logger_ts_1 = require("../Logger/Logger.js");
const PingDatabase = async (Db, Logger = Logger_ts_1.NOOP_LOGGER) => {
    try {
        await Db.execute((0, drizzle_orm_1.sql) `SELECT 1`);
        return true;
    }
    catch (ErrorInstance) {
        Logger.Warn("Postgres ping failed", { Error: ErrorInstance });
        return false;
    }
};
exports.PingDatabase = PingDatabase;
const CreateDatabase = (Url, Options = {}) => {
    const Logger = Options.Logger ?? Logger_ts_1.NOOP_LOGGER;
    const PoolInstance = new pg_1.Pool({
        connectionString: Url,
        max: Options.PoolMax ?? 10,
        connectionTimeoutMillis: Options.ConnectionTimeoutMs ?? 5_000,
        idleTimeoutMillis: Options.IdleTimeoutMs ?? 30_000,
        application_name: Options.ApplicationName,
    });
    PoolInstance.on("error", (ErrorInstance) => {
        Logger.Error("Postgres pool error", { Error: ErrorInstance });
    });
    const Db = (Options.Schema
        ? (0, node_postgres_1.drizzle)({ client: PoolInstance, schema: Options.Schema })
        : (0, node_postgres_1.drizzle)({ client: PoolInstance }));
    let Closing = null;
    return {
        Db,
        Pool: PoolInstance,
        Close: () => (Closing ??= PoolInstance.end()),
        Ping: () => (0, exports.PingDatabase)(Db, Logger),
    };
};
exports.CreateDatabase = CreateDatabase;
const RunMigrations = async (Db, Folder, MigrationsSchema = "drizzle") => {
    await (0, migrator_1.migrate)(Db, { migrationsFolder: Folder, migrationsSchema: MigrationsSchema });
};
exports.RunMigrations = RunMigrations;
