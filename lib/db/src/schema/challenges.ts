import { pgTable, text, serial, integer, timestamp } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";
import { sourceLinksTable } from "./sourceLinks";

export const challengesTable = pgTable("challenges", {
  id: serial("id").primaryKey(),
  sourceLinkId: integer("source_link_id").notNull().references(() => sourceLinksTable.id),
  title: text("title").notNull(),
  prompt: text("prompt").notNull(),
  startAt: timestamp("start_at", { withTimezone: true }).notNull().defaultNow(),
  endAt: timestamp("end_at", { withTimezone: true }).notNull(),
  status: text("status").notNull().default("active"),
  visibility: text("visibility").notNull().default("public"),
  inviteToken: text("invite_token").unique(),
  founderId: text("founder_id"),
  partnerId: text("partner_id"),
  judgeId: text("judge_id"),
  judgeBId: text("judge_b_id"),
  triRoleCompleteAt: timestamp("tri_role_complete_at", { withTimezone: true }),
  winnerPayoutAt: timestamp("winner_payout_at", { withTimezone: true }),
  sponsorName: text("sponsor_name"),
  sponsorUrl: text("sponsor_url"),
  maxSubmissionsPerUser: integer("max_submissions_per_user"),
  battleStyle: text("battle_style"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow().$onUpdate(() => new Date()),
});

export const insertChallengeSchema = createInsertSchema(challengesTable).omit({ id: true, createdAt: true, updatedAt: true });
export type InsertChallenge = z.infer<typeof insertChallengeSchema>;
export type Challenge = typeof challengesTable.$inferSelect;
