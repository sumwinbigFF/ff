import { Router, type IRouter } from "express";
import { db, challengesTable, sourceLinksTable, usersTable } from "@workspace/db";
import { eq, sql } from "drizzle-orm";
import { isElite } from "../lib/elite";
import {
  ListChallengesQueryParams,
  ListChallengesResponse,
  ListActiveChallengesResponse,
  GetChallengeParams,
  GetChallengeResponse,
  GetChallengeLeaderboardParams,
  GetChallengeLeaderboardResponse,
  GetDailyWinnersResponse,
} from "@workspace/api-zod";
import {
  getChallengesWithStats,
  getSubmissionsWithVotes,
  getSubmissionStatus,
  getChallengeLeaderboard,
  refreshChallengeStatuses,
  buildTriRole,
  fetchDisplayNames,
} from "../lib/challengeQueries";
import { lifecycleDates, computePhase } from "../lib/lifecycle";
import { canAccessChallenge, loadAccessibleChallenge } from "../lib/privateAccess";

const router: IRouter = Router();

router.get("/challenges", async (req, res): Promise<void> => {
  const parsed = ListChallengesQueryParams.safeParse(req.query);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }
  const status = parsed.data.status;
  const filter = status === "active" || status === "closed" ? status : undefined;
  const data = await getChallengesWithStats(filter, req.userId);
  res.json(ListChallengesResponse.parse(data));
});

router.get("/challenges/active", async (req, res): Promise<void> => {
  const data = await getChallengesWithStats("active", req.userId);
  res.json(ListActiveChallengesResponse.parse(data));
});

router.get("/challenges/daily-winners", async (req, res): Promise<void> => {
  await refreshChallengeStatuses();

  const todayStart = new Date();
  todayStart.setHours(0, 0, 0, 0);

  const challenges = await db
    .select()
    .from(challengesTable)
    .where(sql`${challengesTable.createdAt} >= ${todayStart}
      AND ${challengesTable.visibility} = 'public'
      AND ${challengesTable.triRoleCompleteAt} IS NOT NULL`);

  const winners = [];
  for (const ch of challenges) {
    const lb = await getChallengeLeaderboard(ch.id);
    if (lb.length > 0) {
      const top = lb[0];
      winners.push({
        challengeId: ch.id,
        challengeTitle: ch.title,
        submissionId: top.submissionId,
        userId: top.userId,
        displayName: top.displayName,
        mediaUrl: top.mediaUrl,
        caption: top.caption,
        voteCount: top.voteCount,
        date: todayStart.toISOString().slice(0, 10),
      });
    }
  }

  winners.sort((a, b) => b.voteCount - a.voteCount);

  // PDF#6 — server-enforced Elite gate (mirror /users/leaderboard).
  // Free users only ever receive the top 3; Elite see them all. We always
  // ship totalCount so the client can render an honest "X more — Unlock
  // Elite" tease without the server leaking the gated rows.
  const FREE_LIMIT = 3;
  const [me] = await db
    .select({ proArchitect: usersTable.proArchitect, proUntil: usersTable.proUntil, eliteUntil: usersTable.eliteUntil, masterArchitect: usersTable.masterArchitect })
    .from(usersTable)
    .where(eq(usersTable.id, req.userId))
    .limit(1);
  const elite = isElite(me ?? null);
  const visible = elite ? winners : winners.slice(0, FREE_LIMIT);

  res.json(
    GetDailyWinnersResponse.parse({
      winners: visible,
      totalCount: winners.length,
      freeLimit: FREE_LIMIT,
      isElite: elite,
    }),
  );
});

router.get("/challenges/:id/leaderboard", async (req, res): Promise<void> => {
  const params = GetChallengeLeaderboardParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }
  const c = await loadAccessibleChallenge(params.data.id);
  if (!c) {
    res.status(404).json({ error: "Challenge not found" });
    return;
  }
  if (!canAccessChallenge(req, res, c)) {
    res.status(403).json({ error: "This is a private feud — invite required." });
    return;
  }
  const data = await getChallengeLeaderboard(params.data.id);
  res.json(GetChallengeLeaderboardResponse.parse(data));
});

router.get("/challenges/:id", async (req, res): Promise<void> => {
  const params = GetChallengeParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }
  await refreshChallengeStatuses();

  const [row] = await db
    .select()
    .from(challengesTable)
    .innerJoin(sourceLinksTable, eq(sourceLinksTable.id, challengesTable.sourceLinkId))
    .where(eq(challengesTable.id, params.data.id))
    .limit(1);

  if (!row) {
    res.status(404).json({ error: "Challenge not found" });
    return;
  }

  const allowed = canAccessChallenge(req, res, {
    id: row.challenges.id,
    visibility: row.challenges.visibility,
    inviteToken: row.challenges.inviteToken,
    founderId: row.challenges.founderId,
    partnerId: row.challenges.partnerId,
    judgeId: row.challenges.judgeId,
    judgeBId: row.challenges.judgeBId,
    triRoleCompleteAt: row.challenges.triRoleCompleteAt,
  });
  if (!allowed) {
    res.status(403).json({ error: "This is a private feud — invite required." });
    return;
  }

  const submissions = await getSubmissionsWithVotes(params.data.id, req.userId);
  const leaderboard = await getChallengeLeaderboard(params.data.id);
  const submissionCount = submissions.length;
  const voteCount = submissions.reduce((sum, s) => sum + s.voteCount, 0);
  const coverImage =
    leaderboard[0]?.mediaUrl ?? submissions[0]?.mediaUrl ?? row.source_links.thumbnailUrl ?? null;

  // PDF#4 §2 — Entry Velocity (subs/hour over last 6h) + top "Community
  // Wisdom" blurb. Two cheap SQL aggregates side-by-side so we don't
  // round-trip three times for one card.
  const sixHoursAgo = new Date(Date.now() - 6 * 60 * 60 * 1000);
  const recentSubs = submissions.filter(
    (s) => new Date(s.createdAt).getTime() >= sixHoursAgo.getTime(),
  ).length;
  const entryVelocity = recentSubs / 6;
  const [topBlurb] = await db
    .select({ body: sql<string>`body`, votes: sql<number>`vote_count` })
    .from(sql`expert_blurbs`)
    .where(sql`challenge_id = ${params.data.id}`)
    .orderBy(sql`vote_count DESC, created_at ASC`)
    .limit(1);

  const { prepEndAt, voteEndAt } = lifecycleDates(row.challenges.startAt, row.challenges.endAt);
  const phase = computePhase(
    row.challenges.startAt,
    row.challenges.endAt,
    row.challenges.status,
    row.challenges.triRoleCompleteAt,
  );
  const nameById = await fetchDisplayNames([
    row.challenges.founderId,
    row.challenges.partnerId,
    row.challenges.judgeId,
    row.challenges.judgeBId,
  ]);
  const triRole = buildTriRole(row.challenges, req.userId, nameById);
  const submissionStatus = await getSubmissionStatus(params.data.id, {
    founderId: row.challenges.founderId,
    partnerId: row.challenges.partnerId,
    judgeId: row.challenges.judgeId,
    judgeBId: row.challenges.judgeBId,
  });

  res.json(
    GetChallengeResponse.parse({
      id: row.challenges.id,
      sourceLinkId: row.challenges.sourceLinkId,
      title: row.challenges.title,
      prompt: row.challenges.prompt,
      startAt: row.challenges.startAt,
      endAt: row.challenges.endAt,
      prepEndAt,
      voteEndAt,
      phase,
      status: row.challenges.status,
      visibility: row.challenges.visibility,
      inviteToken: triRole.isFounder ? row.challenges.inviteToken : null,
      triRole,
      sponsorName: row.challenges.sponsorName,
      sponsorUrl: row.challenges.sponsorUrl,
      maxSubmissionsPerUser: row.challenges.maxSubmissionsPerUser,
      coverImage,
      submissionCount,
      voteCount,
      submissionStatus,
      category: row.source_links.category,
      entryVelocity,
      topBlurbBody: topBlurb?.body ?? null,
      topBlurbVotes: Number(topBlurb?.votes ?? 0),
      sourceLink: {
        id: row.source_links.id,
        url: row.source_links.url,
        platform: row.source_links.platform,
        title: row.source_links.title,
        category: row.source_links.category,
        thumbnailUrl: row.source_links.thumbnailUrl,
        createdAt: row.source_links.createdAt,
      },
      submissions,
      leaderboard,
      createdAt: row.challenges.createdAt,
    }),
  );
});

export default router;
