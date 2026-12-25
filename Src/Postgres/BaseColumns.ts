import { boolean, timestamp, uuid } from "drizzle-orm/pg-core";
import { uuidv7 } from "uuidv7";

export const BaseColumns = {
  Id: uuid("Id").primaryKey().$defaultFn(() => uuidv7()),
  CreatedAt: timestamp("CreatedAt", { withTimezone: true }).defaultNow(),
  UpdatedAt: timestamp("UpdatedAt", { withTimezone: true })
    .defaultNow()
    .$onUpdate(() => new Date()),
  IsDeleted: boolean("IsDeleted").default(false),
};

export const NewId = (): string => uuidv7();
