import { db, usersTable, challengesTable } from "@workspace/db";
import { eq, and, sql } from "drizzle-orm";

export type EliteUser = Pick<typeof usersTable.$inferSelect, "proArchitect" | "proUntil">;

export function isElite(u: EliteUser | null | undefined, now: Date = new Date()): boolean {
  if (!u) return false;
  if (u.proArchitect) return true;
  if (u.proUntil && new Date(u.proUntil).getTime() > now.getTime()) return true;
  return false;
}

export const VOTE_WEIGHT_FREE = 1;
export const VOTE_WEIGHT_ELITE = 5;

export function voteWeightFor(u: EliteUser | null | undefined, now?: Date): number {
  return isElite(u, now) ? VOTE_WEIGHT_ELITE : VOTE_WEIGHT_FREE;
}

export const FREE_TIER_WEEKLY_ARENA_CAP = 1;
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
