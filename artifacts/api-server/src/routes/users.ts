import { Router, type IRouter } from "express";
import { db, usersTable, userBadgesTable, challengesTable, submissionsTable, votesTable } from "@workspace/db";
import { eq, inArray, desc, and, sql } from "drizzle-orm";
import { GetMeResponse, GetUserLeaderboardResponse } from "@workspace/api-zod";
import { isVibePlus, getWeeklyArenasFounded, isElite } from "../lib/elite";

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

  // PDF#2 spec §3: "Architect Streak" — surface "Start your 2nd Arena" once
  // the user has at least one closed founded arena. Counted server-side so
  // the client never has to fetch the full list just to render the CTA.
  const [{ count: foundedClosedCount }] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(challengesTable)
    .where(and(
      eq(challengesTable.founderId, req.userId),
      eq(challengesTable.status, "closed"),
    ));

  // PDF#3 §3: feed the Smart-Reward CTA on the home tile + nav. We
  // compute next-tier remaining inline so the home page doesn't need a
  // second round-trip just to know if you're "1 rival away from a reward".
  const { nextTierGap } = await import("../lib/referrals");
  const tier = nextTierGap(user.referralCount);

  // PDF#4 §4 — Elite + weekly cap surface. Compute server-side so the UI
  // never has to know the policy: it just renders the badge or the
  // upgrade prompt off these flags.
  const eliteFlag = isElite(user);
  const vibePlusFlag = isVibePlus(user);
  const weeklyArenasFounded = await getWeeklyArenasFounded(user.id);

  res.json(
    GetMeResponse.parse({
      id: user.id,
      displayName: user.displayName,
      points: user.points,
      submissionCount: user.submissionCount,
      winCount: user.winCount,
      streakDays: user.streakDays,
      proArchitect: user.proArchitect,
      foundedClosedCount: Number(foundedClosedCount) || 0,
      proUntil: user.proUntil,
      proCreditsCents: user.proCreditsCents,
      masterArchitect: user.masterArchitect,
      referralCount: user.referralCount,
      nextTier: tier.nextTier,
      nextTierRemaining: tier.remaining,
      isElite: eliteFlag,
      isVibePlus: vibePlusFlag,
      weeklyArenasFounded,
      fineFeudTickets: user.fineFeudTickets,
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

router.get("/users/leaderboard", async (req, res): Promise<void> => {
  // PDF#4 §4 — server-enforced Elite gate. Non-Elite callers ONLY ever
  // receive the top 3 rows; Elite get up to 100. The frontend tease is a
  // UX hint, not a security boundary — the API can never expose ranks
  // 4-100 to free users.
  const [me] = await db
    .select({ proArchitect: usersTable.proArchitect, proUntil: usersTable.proUntil, eliteUntil: usersTable.eliteUntil, masterArchitect: usersTable.masterArchitect })
    .from(usersTable)
    .where(eq(usersTable.id, req.userId))
    .limit(1);
  const elite = isElite(me ?? null);
  const limit = elite ? 100 : 3;
  const rows = await db
    .select()
    .from(usersTable)
    .orderBy(desc(usersTable.points), desc(usersTable.winCount))
    .limit(limit);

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

/**
 * Public profile snapshot. Anyone (signed-in or not) can fetch any user's
 * leaderboard-grade stats + last 6 plates. Excludes anything tier-bearing
 * (proCreditsCents, fineFeudTickets, eliteUntil etc.) so the response is
 * safe to surface without an auth check.
 */
router.get("/users/:id", async (req, res): Promise<void> => {
  const userId = req.params.id;
  if (!userId || userId === "me" || userId === "leaderboard") {
    // Avoid colliding with /users/me + /users/leaderboard — Express tries
    // both routes but a stray "me" reaching here means a misroute; bail.
    res.status(404).json({ error: "User not found" });
    return;
  }
  const [user] = await db.select().from(usersTable).where(eq(usersTable.id, userId)).limit(1);
  if (!user) {
    res.status(404).json({ error: "User not found" });
    return;
  }
  const badges = await db
    .select()
    .from(userBadgesTable)
    .where(eq(userBadgesTable.userId, userId))
    .orderBy(desc(userBadgesTable.earnedAt));

  // Last 6 plates with their challenge title + denormalized vote count.
  // Cap is small enough that the (count(*)) per row stays cheap.
  const plates = await db
    .select({
      submissionId: submissionsTable.id,
      challengeId: submissionsTable.challengeId,
      challengeTitle: challengesTable.title,
      mediaUrl: submissionsTable.mediaUrl,
      caption: submissionsTable.caption,
      createdAt: submissionsTable.createdAt,
      voteCount: sql<number>`(
        SELECT COALESCE(SUM(${votesTable.weight}), 0)::int FROM ${votesTable}
        WHERE ${votesTable.submissionId} = ${submissionsTable.id}
      )`,
    })
    .from(submissionsTable)
    .innerJoin(challengesTable, eq(challengesTable.id, submissionsTable.challengeId))
    .where(eq(submissionsTable.userId, userId))
    .orderBy(desc(submissionsTable.createdAt))
    .limit(6);

  // Public profile intentionally omits all tier/credit fields
  // (proArchitect, masterArchitect, isElite, proCreditsCents, eliteUntil,
  // fineFeudTickets) so the response is safe to surface to anonymous
  // visitors and doesn't leak monetization status.
  res.json({
    id: user.id,
    displayName: user.displayName,
    points: user.points,
    winCount: user.winCount,
    submissionCount: user.submissionCount,
    streakDays: user.streakDays,
    referralCount: user.referralCount,
    badges: badges.map((b) => ({
      id: b.badgeId,
      name: b.badgeName,
      description: b.badgeDescription,
      earnedAt: b.earnedAt,
    })),
    recentPlates: plates.map((p) => ({
      submissionId: p.submissionId,
      challengeId: p.challengeId,
      challengeTitle: p.challengeTitle,
      mediaUrl: p.mediaUrl,
      caption: p.caption,
      voteCount: Number(p.voteCount) || 0,
      createdAt: p.createdAt,
    })),
    createdAt: user.createdAt,
  });
});

export default router;
