import { randomUUID } from "crypto";
import { db, userBadgesTable, usersTable, submissionsTable, votesTable } from "@workspace/db";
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

  const [user] = await db.select().from(usersTable).where(eq(usersTable.id, userId)).limit(1);
  if (user && user.winCount >= 3) await awardBadgeIfMissing(userId, "TOP_CHEF");
}
