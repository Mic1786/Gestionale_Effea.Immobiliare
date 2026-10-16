import { integer, sqliteTable, text } from "drizzle-orm/sqlite-core";

export const effeaState = sqliteTable("effea_state", {
  id: text("id").primaryKey().notNull().default("main"),
  ownerUserId: text("owner_user_id").notNull(),
  dataJson: text("data_json").notNull(),
  revision: integer("revision").notNull().default(0),
  updatedAt: text("updated_at").notNull(),
});
