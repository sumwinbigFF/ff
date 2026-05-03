import { pgTable, text, integer, timestamp, boolean } from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";

export const usersTable = pgTable("users", {
  id: text("id").primaryKey(),
  displayName: text("display_name").notNull(),
  points: integer("points").notNull().default(0),
  submissionCount: integer("submission_count").notNull().default(0),
  winCount: integer("win_count").notNull().default(0),
  streakDays: integer("streak_days").notNull().default(0),
  lastSubmitDate: text("last_submit_date"),
  proArchitect: boolean("pro_architect").notNull().default(false),
  // PDF#3 §2 — Tiered Architect Rewards.
  // proUntil   : Tier 1+ — ts when the user's free Pro access expires.
  // proCreditsCents: Tier 2 — accumulated $-credits to apply to Pro renewal.
  // masterArchitect: Tier 3 — unlocks the Offer Slab.
  // referralCount  : denormalized count of converted referrals (kept in sync
  //                  by the same tx that inserts a referral row, so reads
  //                  never have to rejoin the referrals table).
  proUntil: timestamp("pro_until", { withTimezone: true }),
  // PDF#6 — Eclair pack grants time-bound full Elite (vote weight 5,
  // full leaderboard). Distinct from proUntil (Vibe+/Bagel surface) so
  // the two packs can co-exist with different expirations.
  eliteUntil: timestamp("elite_until", { withTimezone: true }),
  proCreditsCents: integer("pro_credits_cents").notNull().default(0),
  masterArchitect: boolean("master_architect").notNull().default(false),
  referralCount: integer("referral_count").notNull().default(0),
  // PDF#5 §2 — "Win" mechanic. Elite users who complete a planned Vibe
  // cook earn one FineFeud Ticket toward the weekly grand prize draw.
  // Counter is monotonic; spending tickets will decrement when we wire
  // the draw. Free users always stay at 0.
  fineFeudTickets: integer("fine_feud_tickets").notNull().default(0),
  // PDF#6 — Clerk linkage. ff_uid stays the canonical id for existing
  // guest data; on first sign-in we stamp the Clerk userId here so future
  // Clerk-authenticated requests resolve back to the same row.
  clerkUserId: text("clerk_user_id").unique(),
  claimedAt: timestamp("claimed_at", { withTimezone: true }),
  // Participant Registration spec — minimalist user-curated profile.
  // Bio + foodInterests are public (returned by /api/users/:id) and
  // optional. Default empty so existing rows stay valid.
  bio: text("bio").notNull().default(""),
  foodInterests: text("food_interests").array().notNull().default(sql`ARRAY[]::text[]`),
  // Participant Registration spec §3 — Pending = observer (can browse +
  // vote but cannot initiate or join a battle). Active = full participant.
  // Default 'pending' so new claimed users MUST pass through the
  // onboarding "Ready to Fight" choice before they can found/join.
  // Guests are unaffected: requireClaimed still blocks them with 401
  // before requireActive ever runs. Existing rows that were created
  // before this change retain whatever status they already have.
  participantStatus: text("participant_status", { enum: ["pending", "active"] })
    .notNull()
    .default("pending"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const insertUserSchema = createInsertSchema(usersTable).omit({ createdAt: true });
export type InsertUser = z.infer<typeof insertUserSchema>;
export type User = typeof usersTable.$inferSelect;

export const userBadgesTable = pgTable("user_badges", {
  id: text("id").primaryKey(),
  userId: text("user_id").notNull().references(() => usersTable.id),
  badgeId: text("badge_id").notNull(),
  badgeName: text("badge_name").notNull(),
  badgeDescription: text("badge_description").notNull(),
  earnedAt: timestamp("earned_at", { withTimezone: true }).notNull().defaultNow(),
});

export type UserBadge = typeof userBadgesTable.$inferSelect;
