import { pgTable, text, serial, timestamp } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";

export const sourceLinksTable = pgTable("source_links", {
  id: serial("id").primaryKey(),
  url: text("url").notNull(),
  platform: text("platform").notNull().default("other"),
  title: text("title").notNull(),
  category: text("category").notNull().default("food"),
  thumbnailUrl: text("thumbnail_url"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const insertSourceLinkSchema = createInsertSchema(sourceLinksTable).omit({ id: true, createdAt: true });
export type InsertSourceLink = z.infer<typeof insertSourceLinkSchema>;
export type SourceLink = typeof sourceLinksTable.$inferSelect;
