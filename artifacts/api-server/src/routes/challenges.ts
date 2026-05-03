import { Router, type IRouter } from "express";
import { db, challengesTable, sourceLinksTable, usersTable } from "@workspace/db";
import { eq, sql } from "drizzle-orm";
import { isElite } from "../lib/elite";
import { requireClaimed } from "../middlewares/requireClaimed";
import { LeaveArenaResponse } from "@workspace/api-zod";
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
      battleStyle: row.challenges.battleStyle ?? null,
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

/**
 * Elastic Lifecycle spec §2-§5 — `leave_arena()` service.
 *
 * The caller (Founder, Partner, Judge A, or Judge B) drops their slot
 * from a challenge that is still in the Registration ("pending") phase.
 * Locks the row with FOR UPDATE so two concurrent leaves can't race
 * past the void threshold.
 *
 * Outcomes:
 *   • non-founder leave → slot cleared, Arena keeps recruiting.
 *   • founder leave with ≥2 other slots filled → ownership transfers
 *     to the Partner (preferred — Tri-Role keeps Team-A integrity)
 *     or the first available Judge.
 *   • founder leave with <2 other slots filled → status='closed'
 *     so an unfairly-weighted FeudFight can't start (spec §3 "Fairness
 *     First").
 *
 * Once `triRoleCompleteAt` is set the lifecycle clock has already
 * started; we refuse the leave so a Founder can't bail mid-cook.
 */
router.post("/challenges/:id/leave", requireClaimed, async (req, res): Promise<void> => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    res.status(400).json({ error: "Invalid challenge id" });
    return;
  }
  const userId = req.userId;

  const result = await db.transaction(async (tx) => {
    const lockRows = await tx.execute<{
      id: number;
      founder_id: string | null;
      partner_id: string | null;
      judge_id: string | null;
      judge_b_id: string | null;
      tri_role_complete_at: Date | null;
      status: string;
    }>(sql`
      SELECT id, founder_id, partner_id, judge_id, judge_b_id, tri_role_complete_at, status
      FROM challenges
      WHERE id = ${id}
      FOR UPDATE
    `);
    const c = (lockRows as unknown as {
      rows: {
        id: number;
        founder_id: string | null;
        partner_id: string | null;
        judge_id: string | null;
        judge_b_id: string | null;
        tri_role_complete_at: Date | null;
        status: string;
      }[];
    }).rows[0];
    if (!c) return { kind: "notFound" as const };

    // Spec §2: removal is only allowed in the Registration / Dormant
    // phase. Once the Tri-Role activated the 144h clock, leaving would
    // either invalidate live submissions (founder/partner) or void
    // votes already cast (judges).
    if (c.tri_role_complete_at != null || c.status === "closed") {
      return { kind: "wrongPhase" as const };
    }

    let role: "founder" | "partner" | "judge" | "judge_b" | null = null;
    if (c.founder_id === userId) role = "founder";
    else if (c.partner_id === userId) role = "partner";
    else if (c.judge_id === userId) role = "judge";
    else if (c.judge_b_id === userId) role = "judge_b";

    if (!role) return { kind: "notOnRoster" as const };

    if (role !== "founder") {
      // Plain slot vacate. Arena keeps recruiting; partnerFilled etc.
      // flags will flip back to false on the dashboard's next refresh.
      const update: Partial<{ partnerId: null; judgeId: null; judgeBId: null }> =
        role === "partner" ? { partnerId: null }
        : role === "judge" ? { judgeId: null }
        : { judgeBId: null };
      await tx.update(challengesTable).set(update).where(eq(challengesTable.id, id));

      const remaining = [
        c.founder_id,
        role === "partner" ? null : c.partner_id,
        role === "judge" ? null : c.judge_id,
        role === "judge_b" ? null : c.judge_b_id,
      ].filter(Boolean).length;
      return { kind: "ok" as const, outcome: "continued" as const, newFounderId: null, remaining };
    }

    // Founder leaving — count *other* filled slots.
    const otherFilled = [c.partner_id, c.judge_id, c.judge_b_id].filter(Boolean).length;

    // Spec §2: "If > 2, removal is confirmed and remaining users inherit
    // the battle. If <= 2, the Arena is flagged Void/Closed". Counting
    // OTHER participants here, so the threshold is "≥ 2 others remain".
    if (otherFilled < 2) {
      await tx.update(challengesTable)
        .set({ status: "closed", founderId: null })
        .where(eq(challengesTable.id, id));
      return {
        kind: "ok" as const,
        outcome: "voided" as const,
        newFounderId: null,
        remaining: otherFilled,
      };
    }

    // Spec §3 — Tri-Role Integrity. Promote the Partner first (keeps
    // Team-A pairing intact); fall back to a Judge if no Partner. The
    // promoted user's prior slot is also cleared so we don't end up with
    // the same person occupying two slots, then we re-tally remaining.
    const newFounder = c.partner_id ?? c.judge_id ?? c.judge_b_id;
    const transferUpdate: {
      founderId: string | null;
      partnerId?: null;
      judgeId?: null;
      judgeBId?: null;
    } = { founderId: newFounder };
    if (newFounder === c.partner_id) transferUpdate.partnerId = null;
    else if (newFounder === c.judge_id) transferUpdate.judgeId = null;
    else if (newFounder === c.judge_b_id) transferUpdate.judgeBId = null;

    await tx.update(challengesTable).set(transferUpdate).where(eq(challengesTable.id, id));

    // After transfer, the new founder occupies exactly the founder slot.
    // Remaining filled = new founder + any of the other two judge/partner
    // slots that weren't the one we just promoted from.
    const remainingAfterTransfer = otherFilled; // promoted slot moved to founder slot, net same
    return {
      kind: "ok" as const,
      outcome: "transferred" as const,
      newFounderId: newFounder,
      remaining: remainingAfterTransfer,
    };
  });

  if (result.kind === "notFound") {
    res.status(404).json({ error: "Challenge not found" });
    return;
  }
  if (result.kind === "wrongPhase") {
    res.status(400).json({
      error: "This Arena has already activated — you can only leave during the Registration phase.",
    });
    return;
  }
  if (result.kind === "notOnRoster") {
    res.status(400).json({ error: "You are not currently on this Arena's Tri-Role." });
    return;
  }

  res.json(LeaveArenaResponse.parse({
    challengeId: id,
    outcome: result.outcome,
    newFounderId: result.newFounderId,
    remainingFilledSlots: result.remaining,
  }));
});

export default router;
