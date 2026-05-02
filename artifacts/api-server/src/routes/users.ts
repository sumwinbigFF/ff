import { Router, type IRouter } from "express";
import { db, usersTable, userBadgesTable } from "@workspace/db";
import { eq, inArray, desc } from "drizzle-orm";
import { GetMeResponse, GetUserLeaderboardResponse } from "@workspace/api-zod";

const router: IRouter = Router();

router.get("/users/me", async (req, res): Promise<void> => {
  const [user] = await db.select().from(usersTable).where(eq(usersTable.id, req.userId)).limit(1);
  if (!user) {
    res.status(404).json({ error: "User not found" });
    return;
  }
  const badges = await db
    .select()
    .from(userBadgesTable)
    .where(eq(userBadgesTable.userId, req.userId))
    .orderBy(desc(userBadgesTable.earnedAt));

  res.json(
    GetMeResponse.parse({
      id: user.id,
      displayName: user.displayName,
      points: user.points,
      submissionCount: user.submissionCount,
      winCount: user.winCount,
      streakDays: user.streakDays,
      proArchitect: user.proArchitect,
      badges: badges.map((b) => ({
        id: b.badgeId,
        name: b.badgeName,
        description: b.badgeDescription,
        earnedAt: b.earnedAt,
      })),
      createdAt: user.createdAt,
    }),
  );
});

router.get("/users/leaderboard", async (_req, res): Promise<void> => {
  const rows = await db
    .select()
    .from(usersTable)
    .orderBy(desc(usersTable.points), desc(usersTable.winCount))
    .limit(20);

  const userIds = rows.map((u) => u.id);
  const badges = userIds.length
    ? await db.select().from(userBadgesTable).where(inArray(userBadgesTable.userId, userIds))
    : [];
  const badgesByUser = new Map<string, string[]>();
  for (const b of badges) {
    const list = badgesByUser.get(b.userId) ?? [];
    list.push(b.badgeName);
    badgesByUser.set(b.userId, list);
  }

  const data = rows.map((u, i) => ({
    rank: i + 1,
    userId: u.id,
    displayName: u.displayName,
    points: u.points,
    winCount: u.winCount,
    submissionCount: u.submissionCount,
    streakDays: u.streakDays,
    badges: badgesByUser.get(u.id) ?? [],
  }));
  res.json(GetUserLeaderboardResponse.parse(data));
});

export default router;
