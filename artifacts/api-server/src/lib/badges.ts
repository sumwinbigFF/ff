import { randomUUID } from "crypto";
import { db, userBadgesTable, usersTable, submissionsTable } from "@workspace/db";
import { and, eq, sql } from "drizzle-orm";

export interface BadgeDef {
  id: string;
  name: string;
  description: string;
}

export const BADGES: Record<string, BadgeDef> = {
  TOP_CHEF: {
    id: "TOP_CHEF",
    name: "Top Chef",
    description: "Finished in the top 3 at least 3 times.",
  },
  BUDGET_KING: {
    id: "BUDGET_KING",
    name: "Budget King",
    description: "5+ submissions under $10.",
  },
  HIGH_PROTEIN: {
    id: "HIGH_PROTEIN",
    name: "High-Protein Hack",
    description: "5+ submissions tagged high-protein.",
  },
  FIRST_PLATE: {
    id: "FIRST_PLATE",
    name: "First Plate",
    description: "Submitted your first plate.",
  },
};

export async function awardBadgeIfMissing(userId: string, badgeId: string): Promise<void> {
  const def = BADGES[badgeId];
  if (!def) return;
  const [existing] = await db
    .select()
    .from(userBadgesTable)
    .where(and(eq(userBadgesTable.userId, userId), eq(userBadgesTable.badgeId, badgeId)))
    .limit(1);
  if (existing) return;
  await db.insert(userBadgesTable).values({
    id: randomUUID(),
    userId,
    badgeId,
    badgeName: def.name,
    badgeDescription: def.description,
  });
}

export async function evaluateUserBadges(userId: string): Promise<void> {
  const [{ subCount }] = await db
    .select({ subCount: sql<number>`count(*)::int` })
    .from(submissionsTable)
    .where(eq(submissionsTable.userId, userId));

  if (subCount >= 1) await awardBadgeIfMissing(userId, "FIRST_PLATE");

  const [{ cheapCount }] = await db
    .select({ cheapCount: sql<number>`count(*)::int` })
    .from(submissionsTable)
    .where(and(eq(submissionsTable.userId, userId), sql`${submissionsTable.cost} IS NOT NULL AND ${submissionsTable.cost} < 10`));

  if (cheapCount >= 5) await awardBadgeIfMissing(userId, "BUDGET_KING");

  const [{ proteinCount }] = await db
    .select({ proteinCount: sql<number>`count(*)::int` })
    .from(submissionsTable)
    .where(and(eq(submissionsTable.userId, userId), sql`lower(${submissionsTable.ingredients}) LIKE '%protein%'`));

  if (proteinCount >= 5) await awardBadgeIfMissing(userId, "HIGH_PROTEIN");

  // Top Chef = finished in the top 3 of at least 3 distinct CLOSED challenges.
  // Active challenges don't count — placements aren't final until the battle ends.
  // We rank submissions per challenge by vote count (DENSE_RANK), then count
  // distinct closed challenges where this user holds rank <= 3.
  const [{ topThreeCount }] = await db.execute<{ topThreeCount: number }>(sql`
    WITH ranked AS (
      SELECT
        s.challenge_id,
        s.user_id,
        DENSE_RANK() OVER (
          PARTITION BY s.challenge_id
          ORDER BY (SELECT COUNT(*) FROM votes v WHERE v.submission_id = s.id) DESC
        ) AS rk
      FROM submissions s
      INNER JOIN challenges c ON c.id = s.challenge_id
      WHERE c.status = 'closed'
    )
    SELECT COUNT(DISTINCT challenge_id)::int AS "topThreeCount"
    FROM ranked
    WHERE user_id = ${userId} AND rk <= 3
  `).then((r) => (r as unknown as { rows: { topThreeCount: number }[] }).rows);

  if (topThreeCount >= 3) await awardBadgeIfMissing(userId, "TOP_CHEF");
}

/**
 * Bumps the user's daily-submission streak. Called after a successful submission.
 * - Same calendar day: no change.
 * - Yesterday: streak += 1.
 * - Anything older (or first ever): streak resets to 1.
 */
export async function updateStreak(userId: string): Promise<void> {
  const [user] = await db.select().from(usersTable).where(eq(usersTable.id, userId)).limit(1);
  if (!user) return;

  const today = new Date().toISOString().slice(0, 10);
  const last = user.lastSubmitDate;

  let newStreak = user.streakDays;
  if (!last) {
    newStreak = 1;
  } else if (last === today) {
    return; // already submitted today; no streak change, no write
  } else {
    const lastMs = new Date(last + "T00:00:00Z").getTime();
    const todayMs = new Date(today + "T00:00:00Z").getTime();
    const diffDays = Math.round((todayMs - lastMs) / 86400000);
    newStreak = diffDays === 1 ? newStreak + 1 : 1;
  }

  await db
    .update(usersTable)
    .set({ streakDays: newStreak, lastSubmitDate: today })
    .where(eq(usersTable.id, userId));
}
