import { pgTable, varchar } from "drizzle-orm/pg-core";
import { BaseColumns, CreateServiceClientsTable } from "../../Src/Postgres/Index.ts";

export const ServiceClients = CreateServiceClientsTable();

export const Widgets = pgTable("Widgets", { ...BaseColumns, Name: varchar("Name", { length: 64 }).notNull() });
