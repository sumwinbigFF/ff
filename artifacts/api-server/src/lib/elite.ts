import { db, usersTable, challengesTable } from "@workspace/db";
import { eq, and, sql } from "drizzle-orm";

export type EliteUser = Pick<
  typeof usersTable.$inferSelect,
  "proArchitect" | "proUntil" | "eliteUntil" | "masterArchitect"
>;

// PDF#6 — Elite is granted by ANY of:
//   • masterArchitect — Tier 3 referral reward (permanent, Hosted-Menu unlock)
//   • proArchitect=true — legacy permanent flag (older referral grants)
//   • eliteUntil > now — Eclair pack ($10 / +30d full Elite) AND Tier 1
//     referral reward (the +30d window now writes eliteUntil so referred
//     users keep their Top-100 / 5x vote-weight access).
// The Bagel pack ($5 / +30d Vibe+) bumps proUntil only and does NOT confer
// Elite here — that surface is for the Vibe planner (isVibePlus below).
export function isElite(u: EliteUser | null | undefined, now: Date = new Date()): boolean {
  if (!u) return false;
  if (u.proArchitect) return true;
  if (u.masterArchitect) return true;
  if (u.eliteUntil && new Date(u.eliteUntil).getTime() > now.getTime()) return true;
  return false;
}

export function isVibePlus(u: EliteUser | null | undefined, now: Date = new Date()): boolean {
  if (!u) return false;
  if (isElite(u, now)) return true;
  if (u.proUntil && new Date(u.proUntil).getTime() > now.getTime()) return true;
  return false;
}

// Free vs Paid spec — spec calls out "5× vote weight" as the most
// pay-to-win element. Reduced to 2× on 2026-05-03 so Elite still feels
// rewarded ("your votes count double") without overwhelming the
// majority-rules feel of the community jury.
export const VOTE_WEIGHT_FREE = 1;
export const VOTE_WEIGHT_ELITE = 2;

export function voteWeightFor(u: EliteUser | null | undefined, now?: Date): number {
  return isElite(u, now) ? VOTE_WEIGHT_ELITE : VOTE_WEIGHT_FREE;
}

// PDF "Elastic Lifecycle" §1 — Free tier weekly conversion cap raised
// from 1 → 2 on 2026-05-03 to reduce commitment anxiety while keeping
// scarcity that motivates Elite upgrades.
export const FREE_TIER_WEEKLY_ARENA_CAP = 2;
export const WEEK_MS = 7 * 24 * 60 * 60 * 1000;

export async function getWeeklyArenasFounded(
  userId: string,
  now: Date = new Date(),
): Promise<number> {
  const since = new Date(now.getTime() - WEEK_MS);
  const [{ count }] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(challengesTable)
    .where(and(
      eq(challengesTable.founderId, userId),
      sql`${challengesTable.createdAt} >= ${since}`,
    ));
  return Number(count) || 0;
}
