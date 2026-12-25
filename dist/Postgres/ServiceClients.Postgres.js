"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.CreateServiceClientStore = exports.CreateServiceClientsTable = exports.SERVICE_CLIENTS_TABLE = void 0;
const drizzle_orm_1 = require("drizzle-orm");
const pg_core_1 = require("drizzle-orm/pg-core");
const Logger_ts_1 = require("../Logger/Logger.js");
const ServiceClients_Store_ts_1 = require("../Stores/ServiceClients.Store.js");
const BaseColumns_ts_1 = require("./BaseColumns.js");
exports.SERVICE_CLIENTS_TABLE = "ServiceClients";
const CreateServiceClientsTable = (TableName = exports.SERVICE_CLIENTS_TABLE) => (0, pg_core_1.pgTable)(TableName, {
    Id: BaseColumns_ts_1.BaseColumns.Id,
    Name: (0, pg_core_1.varchar)("Name", { length: 120 }).notNull(),
    Slug: (0, pg_core_1.varchar)("Slug", { length: 64 }).notNull(),
    KeyHash: (0, pg_core_1.varchar)("KeyHash", { length: 64 }).notNull().unique(`${TableName}_KeyHash_unique`),
    KeyPrefix: (0, pg_core_1.varchar)("KeyPrefix", { length: 32 }).notNull(),
    Scopes: (0, pg_core_1.jsonb)("Scopes").$type().notNull().default((0, drizzle_orm_1.sql) `'[]'::jsonb`),
    IsActive: (0, pg_core_1.boolean)("IsActive").notNull().default(true),
    LastUsedAt: (0, pg_core_1.timestamp)("LastUsedAt", { withTimezone: true }),
    CreatedAt: BaseColumns_ts_1.BaseColumns.CreatedAt,
    UpdatedAt: BaseColumns_ts_1.BaseColumns.UpdatedAt,
    IsDeleted: BaseColumns_ts_1.BaseColumns.IsDeleted,
}, (Table) => [(0, pg_core_1.index)(`${TableName}_Slug_idx`).on(Table.Slug)]);
exports.CreateServiceClientsTable = CreateServiceClientsTable;
const ToScopes = (Value) => Array.isArray(Value) ? Value.filter((Scope) => typeof Scope === "string") : [];
const CreateServiceClientStore = (Db, Table, Options = {}) => {
    const TouchIntervalMs = Options.TouchIntervalMs ?? 60_000;
    const Logger = Options.Logger ?? Logger_ts_1.NOOP_LOGGER;
    const LastTouched = new Map();
    const Touch = (Id) => {
        if (TouchIntervalMs <= 0)
            return;
        const Now = Date.now();
        if (Now - (LastTouched.get(Id) ?? 0) < TouchIntervalMs)
            return;
        LastTouched.set(Id, Now);
        Db.update(Table)
            .set({ LastUsedAt: new Date(Now) })
            .where((0, drizzle_orm_1.eq)(Table.Id, Id))
            .catch((ErrorInstance) => {
            Logger.Warn("ServiceClients LastUsedAt update failed", { Id, Error: ErrorInstance });
        });
    };
    return {
        FindByKeyHash: async (KeyHash) => {
            const [Row] = await Db.select({ Id: Table.Id, Slug: Table.Slug, Scopes: Table.Scopes, IsActive: Table.IsActive })
                .from(Table)
                .where((0, drizzle_orm_1.sql) `${Table.KeyHash} = ${KeyHash} AND ${Table.IsDeleted} IS NOT TRUE`)
                .limit(1);
            if (!Row)
                return null;
            if (Row.IsActive)
                Touch(Row.Id);
            return { Id: Row.Id, Slug: Row.Slug, Scopes: ToScopes(Row.Scopes), IsActive: Row.IsActive };
        },
        Register: async (Input) => {
            const Generated = (0, ServiceClients_Store_ts_1.CreateServiceClientKey)(Input.Prefix);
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
exports.CreateServiceClientStore = CreateServiceClientStore;
