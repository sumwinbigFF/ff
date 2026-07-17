import { pgTable, serial, text, timestamp, integer } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";
import { usersTable } from "./users";

export const postsTable = pgTable("posts", {
  id: serial("id").primaryKey(),
  creatorId: integer("creator_id").references(() => usersTable.id, { onDelete: "cascade" }).notNull(),
  type: text("type").notNull(), // dish | recipe | battle | challenge_entry | roundup
  title: text("title").notNull(),
  caption: text("caption"),
  mediaUrl: text("media_url"),
  thumbnailUrl: text("thumbnail_url"),
  city: text("city"),
  cuisineTag: text("cuisine_tag"),
  dietaryTag: text("dietary_tag"),
  difficulty: text("difficulty"),
  prepTime: text("prep_time"),
  challengeId: integer("challenge_id"),
  status: text("status").notNull().default("active"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const insertPostSchema = createInsertSchema(postsTable).omit({ id: true, createdAt: true });
export type InsertPost = z.infer<typeof insertPostSchema>;
export type Post = typeof postsTable.$inferSelect;
