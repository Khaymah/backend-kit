"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.NewId = exports.BaseColumns = void 0;
const pg_core_1 = require("drizzle-orm/pg-core");
const uuidv7_1 = require("uuidv7");
exports.BaseColumns = {
    Id: (0, pg_core_1.uuid)("Id").primaryKey().$defaultFn(() => (0, uuidv7_1.uuidv7)()),
    CreatedAt: (0, pg_core_1.timestamp)("CreatedAt", { withTimezone: true }).defaultNow(),
    UpdatedAt: (0, pg_core_1.timestamp)("UpdatedAt", { withTimezone: true })
        .defaultNow()
        .$onUpdate(() => new Date()),
    IsDeleted: (0, pg_core_1.boolean)("IsDeleted").default(false),
};
const NewId = () => (0, uuidv7_1.uuidv7)();
exports.NewId = NewId;
