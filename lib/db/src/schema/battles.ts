import { pgTable, serial, text, timestamp, integer } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";
import { postsTable } from "./posts";
import { usersTable } from "./users";

export const battlesTable = pgTable("battles", {
  id: serial("id").primaryKey(),
  postId: integer("post_id").references(() => postsTable.id, { onDelete: "cascade" }).notNull(),
  sideALabel: text("side_a_label").notNull(),
  sideBLabel: text("side_b_label").notNull(),
  sideAMediaUrl: text("side_a_media_url"),
  sideBMediaUrl: text("side_b_media_url"),
  battleType: text("battle_type").notNull(),
  votingEndsAt: timestamp("voting_ends_at", { withTimezone: true }),
  revealMode: text("reveal_mode").notNull().default("after_vote"),
  winnerSide: text("winner_side"),
  status: text("status").notNull().default("active"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const insertBattleSchema = createInsertSchema(battlesTable).omit({ id: true, createdAt: true });
export type InsertBattle = z.infer<typeof insertBattleSchema>;
export type Battle = typeof battlesTable.$inferSelect;

export const votesTable = pgTable("votes", {
  id: serial("id").primaryKey(),
  battleId: integer("battle_id").references(() => battlesTable.id, { onDelete: "cascade" }).notNull(),
  userId: integer("user_id").references(() => usersTable.id, { onDelete: "cascade" }).notNull(),
  selectedSide: text("selected_side").notNull(), // 'a' | 'b'
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const insertVoteSchema = createInsertSchema(votesTable).omit({ id: true, createdAt: true });
export type InsertVote = z.infer<typeof insertVoteSchema>;
export type Vote = typeof votesTable.$inferSelect;
