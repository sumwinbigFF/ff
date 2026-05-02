import { pgTable, text, serial, timestamp } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";

export const sourceLinksTable = pgTable("source_links", {
  id: serial("id").primaryKey(),
  url: text("url").notNull(),
  platform: text("platform").notNull().default("other"),
  title: text("title").notNull(),
  // PDF#4 §1 — universal taxonomy. Default = global_fusion (catch-all)
  // so legacy paste-link callers without a category still validate
  // against the new 6-value enum.
  category: text("category").notNull().default("global_fusion"),
  thumbnailUrl: text("thumbnail_url"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const insertSourceLinkSchema = createInsertSchema(sourceLinksTable).omit({ id: true, createdAt: true });
export type InsertSourceLink = z.infer<typeof insertSourceLinkSchema>;
export type SourceLink = typeof sourceLinksTable.$inferSelect;
