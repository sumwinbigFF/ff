import { pgTable, serial, text, integer, timestamp, uniqueIndex, index } from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";
import { usersTable } from "./users";
import { challengesTable } from "./challenges";

// PDF#3 §1: Recursive Referral Engine. One row per (referrer, referred)
// pair — uniqueness enforces idempotent tier rewards. Source records WHICH
// surface drove the conversion (arena invite vs. food-feed share) so we can
// later attribute virality.
export const referralsTable = pgTable(
  "referrals",
  {
    id: serial("id").primaryKey(),
    referrerUserId: text("referrer_user_id").notNull().references(() => usersTable.id),
    referredUserId: text("referred_user_id").notNull().references(() => usersTable.id),
    arenaId: integer("arena_id").references(() => challengesTable.id),
    source: text("source").notNull().default("arena_invite"),
    status: text("status").notNull().default("converted"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => ({
    pairUniq: uniqueIndex("referrals_pair_uniq").on(t.referrerUserId, t.referredUserId),
    referrerIdx: index("referrals_referrer_idx").on(t.referrerUserId, sql`created_at DESC`),
  }),
);

export type Referral = typeof referralsTable.$inferSelect;
