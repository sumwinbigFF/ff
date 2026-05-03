import {
  db,
  challengesTable,
  sourceLinksTable,
  submissionsTable,
  votesTable,
  usersTable,
  expertBlurbsTable,
} from "@workspace/db";
import { eq, sql, desc, and, inArray } from "drizzle-orm";
import { lifecycleDates, computePhase } from "./lifecycle";

// PDF#4 §2 — Entry Velocity = submissions in the last 6 hours / 6.
// Inlined as a scalar subquery so we don't need a temp table just to
// surface the number on every challenge card.
const ENTRY_VELOCITY_SQL = sql<number>`(
  SELECT COALESCE(COUNT(*), 0)::float / 6.0
  FROM submissions s_v
  WHERE s_v.challenge_id = ${challengesTable.id}
    AND s_v.created_at >= NOW() - INTERVAL '6 hours'
)`;

// Top "Community Wisdom" blurb (highest vote_count, oldest tiebreak).
// Returned as a single value via a lateral subquery; null when no blurbs.
const TOP_BLURB_BODY_SQL = sql<string | null>`(
  SELECT body FROM expert_blurbs
  WHERE expert_blurbs.challenge_id = ${challengesTable.id}
  ORDER BY vote_count DESC, created_at ASC
  LIMIT 1
)`;
const TOP_BLURB_VOTES_SQL = sql<number>`COALESCE((
  SELECT vote_count FROM expert_blurbs
  WHERE expert_blurbs.challenge_id = ${challengesTable.id}
  ORDER BY vote_count DESC, created_at ASC
  LIMIT 1
), 0)`;

export async function refreshChallengeStatuses(): Promise<void> {
  // Only auto-close arenas whose Tri-Role lifecycle has actually started.
  // Pending arenas (tri_role_complete_at IS NULL) carry placeholder
  // start/end timestamps that must NOT trigger auto-close — otherwise an
  // arena that takes >144h to recruit would be permanently bricked.
  await db
    .update(challengesTable)
    .set({ status: "closed" })
    .where(
      and(
        eq(challengesTable.status, "active"),
        sql`${challengesTable.triRoleCompleteAt} IS NOT NULL`,
        sql`${challengesTable.endAt} <= NOW()`,
      ),
    );

  // PDF spec §1: "Battle completion (+100)". Pay out the winner of every
  // newly-closed arena, exactly once. Single statement so it's atomic, with
  // FOR UPDATE SKIP LOCKED on the inner select so concurrent callers can't
  // double-claim the same row. Aggregates by winner so a user who wins N
  // arenas in one batch gets +N×100 / +N wins (not just +100). Empty-arena
  // rows still get a winner_payout_at stamp so we don't re-scan them forever.
  await db.execute(sql`
    WITH claimed AS (
      UPDATE challenges
      SET winner_payout_at = NOW()
      WHERE id IN (
        SELECT id FROM challenges
        WHERE status = 'closed'
          AND tri_role_complete_at IS NOT NULL
          AND winner_payout_at IS NULL
        FOR UPDATE SKIP LOCKED
      )
      RETURNING id
    ),
    winners AS (
      SELECT
        cl.id AS challenge_id,
        (
          SELECT s.user_id
          FROM submissions s
          LEFT JOIN votes v ON v.submission_id = s.id
          WHERE s.challenge_id = cl.id
          GROUP BY s.id, s.user_id, s.created_at
          ORDER BY COALESCE(SUM(v.weight), 0) DESC, s.created_at ASC
          LIMIT 1
        ) AS winner_user_id
      FROM claimed cl
    ),
    agg AS (
      SELECT winner_user_id, COUNT(*)::int AS wins
      FROM winners
      WHERE winner_user_id IS NOT NULL
      GROUP BY winner_user_id
    )
    UPDATE users
    SET points    = points    + (agg.wins * 100),
        win_count = win_count + agg.wins
    FROM agg
    WHERE users.id = agg.winner_user_id
  `);
}

export type TriRolePayload = {
  founderId: string | null;
  founderName: string | null;
  partnerId: string | null;
  partnerName: string | null;
  judgeId: string | null;
  judgeName: string | null;
  judgeBId: string | null;
  judgeBName: string | null;
  triRoleCompleteAt: Date | null;
  arenaActivationTimeSec: number | null;
  myRole: "founder" | "partner" | "judge" | "judge_b" | null;
  isFounder: boolean;
  isPartner: boolean;
  isJudge: boolean;
  isJudgeB: boolean;
};

/**
 * Build the TriRole payload exposed on Challenge responses. Display names are
 * looked up from `nameById` (caller passes a pre-fetched map so we don't issue
 * one query per challenge). `myRole` is server-computed — clients must never
 * compare user IDs themselves (the `me` and `challenge` queries can race).
 */
export function buildTriRole(
  c: {
    founderId: string | null;
    partnerId: string | null;
    judgeId: string | null;
    judgeBId: string | null;
    triRoleCompleteAt: Date | null;
    createdAt: Date;
  },
  requesterUserId: string | undefined,
  nameById: Map<string, string>,
): TriRolePayload {
  const isFounder = !!requesterUserId && c.founderId === requesterUserId;
  const isPartner = !!requesterUserId && c.partnerId === requesterUserId;
  const isJudge = !!requesterUserId && c.judgeId === requesterUserId;
  const isJudgeB = !!requesterUserId && c.judgeBId === requesterUserId;
  const myRole: "founder" | "partner" | "judge" | "judge_b" | null = isFounder
    ? "founder"
    : isPartner
      ? "partner"
      : isJudge
        ? "judge"
        : isJudgeB
          ? "judge_b"
          : null;
  const arenaActivationTimeSec = c.triRoleCompleteAt
    ? Math.max(0, Math.floor((c.triRoleCompleteAt.getTime() - c.createdAt.getTime()) / 1000))
    : null;
  return {
    founderId: c.founderId,
    founderName: c.founderId ? nameById.get(c.founderId) ?? null : null,
    partnerId: c.partnerId,
    partnerName: c.partnerId ? nameById.get(c.partnerId) ?? null : null,
    judgeId: c.judgeId,
    judgeName: c.judgeId ? nameById.get(c.judgeId) ?? null : null,
    judgeBId: c.judgeBId,
    judgeBName: c.judgeBId ? nameById.get(c.judgeBId) ?? null : null,
    triRoleCompleteAt: c.triRoleCompleteAt,
    arenaActivationTimeSec,
    myRole,
    isFounder,
    isPartner,
    isJudge,
    isJudgeB,
  };
}

/** Look up display names for a set of user ids in one query. */
export async function fetchDisplayNames(ids: Iterable<string | null | undefined>): Promise<Map<string, string>> {
  const set = new Set<string>();
  for (const id of ids) if (id) set.add(id);
  const map = new Map<string, string>();
  if (set.size === 0) return map;
  const rows = await db
    .select({ id: usersTable.id, displayName: usersTable.displayName })
    .from(usersTable)
    .where(inArray(usersTable.id, [...set]));
  for (const r of rows) map.set(r.id, r.displayName);
  return map;
}

export async function getChallengesWithStats(
  filter?: "active" | "closed",
  requesterUserId?: string,
) {
  await refreshChallengeStatuses();

  const submissionCounts = db
    .select({
      challengeId: submissionsTable.challengeId,
      count: sql<number>`count(*)::int`.as("sub_count"),
    })
    .from(submissionsTable)
    .groupBy(submissionsTable.challengeId)
    .as("submission_counts");

  // PDF#4 §4 — Elite voters carry weight=5; sum weights so Elite votes
  // affect ranking, not just point payouts.
  const voteCounts = db
    .select({
      challengeId: submissionsTable.challengeId,
      count: sql<number>`COALESCE(SUM(${votesTable.weight}), 0)::int`.as("vote_count"),
    })
    .from(submissionsTable)
    .leftJoin(votesTable, eq(votesTable.submissionId, submissionsTable.id))
    .groupBy(submissionsTable.challengeId)
    .as("vote_counts");

  let query = db
    .select({
      challenge: challengesTable,
      sourceLink: sourceLinksTable,
      submissionCount: sql<number>`COALESCE(${submissionCounts.count}, 0)`,
      voteCount: sql<number>`COALESCE(${voteCounts.count}, 0)`,
      entryVelocity: ENTRY_VELOCITY_SQL,
      topBlurbBody: TOP_BLURB_BODY_SQL,
      topBlurbVotes: TOP_BLURB_VOTES_SQL,
    })
    .from(challengesTable)
    .innerJoin(sourceLinksTable, eq(sourceLinksTable.id, challengesTable.sourceLinkId))
    .leftJoin(submissionCounts, eq(submissionCounts.challengeId, challengesTable.id))
    .leftJoin(voteCounts, eq(voteCounts.challengeId, challengesTable.id))
    .$dynamic();

  // Combined visibility + Tri-Role gate for list endpoints:
  //   1. Visibility — public feuds always; private only to participants.
  //   2. Pending — feuds without a complete Tri-Role are hidden from
  //      non-participants so the public feed only shows activated Arenas.
  // Direct GET /challenges/:id (single-fetch) bypasses these via canAccessChallenge.
  const visibilityClause = requesterUserId
    ? sql`(
        ${challengesTable.visibility} = 'public'
        OR (${challengesTable.visibility} = 'private' AND (
          ${challengesTable.founderId} = ${requesterUserId}
          OR ${challengesTable.partnerId} = ${requesterUserId}
          OR ${challengesTable.judgeId} = ${requesterUserId}
          OR ${challengesTable.judgeBId} = ${requesterUserId}
        ))
      ) AND (
        ${challengesTable.triRoleCompleteAt} IS NOT NULL
        OR ${challengesTable.founderId} = ${requesterUserId}
        OR ${challengesTable.partnerId} = ${requesterUserId}
        OR ${challengesTable.judgeId} = ${requesterUserId}
        OR ${challengesTable.judgeBId} = ${requesterUserId}
      )`
    : sql`${challengesTable.visibility} = 'public' AND ${challengesTable.triRoleCompleteAt} IS NOT NULL`;

  if (filter) {
    query = query.where(and(eq(challengesTable.status, filter), visibilityClause));
  } else {
    query = query.where(visibilityClause);
  }

  const rows = await query.orderBy(desc(challengesTable.createdAt));

  // Cover image = the most-voted (then most-recent) submission's mediaUrl per challenge.
  const coverByChallenge = new Map<number, string>();
  if (rows.length > 0) {
    const ids = rows.map((r) => r.challenge.id);
    const idList = sql.join(ids.map((id) => sql`${id}`), sql`, `);
    const result = await db.execute<{ challenge_id: number; media_url: string }>(sql`
      WITH ranked AS (
        SELECT
          s.challenge_id,
          s.media_url,
          ROW_NUMBER() OVER (
            PARTITION BY s.challenge_id
            ORDER BY (SELECT COALESCE(SUM(weight), 0) FROM votes v WHERE v.submission_id = s.id) DESC,
                     s.created_at DESC
          ) AS rn
        FROM submissions s
        WHERE s.challenge_id IN (${idList})
      )
      SELECT challenge_id, media_url FROM ranked WHERE rn = 1
    `);
    const coverRows = (result as unknown as { rows: { challenge_id: number; media_url: string }[] }).rows ?? [];
    for (const row of coverRows) {
      coverByChallenge.set(row.challenge_id, row.media_url);
    }
  }

  const nameById = await fetchDisplayNames(
    rows.flatMap((r) => [r.challenge.founderId, r.challenge.partnerId, r.challenge.judgeId, r.challenge.judgeBId]),
  );

  return rows.map((r) => {
    const { prepEndAt, voteEndAt } = lifecycleDates(r.challenge.startAt, r.challenge.endAt);
    const phase = computePhase(
      r.challenge.startAt,
      r.challenge.endAt,
      r.challenge.status,
      r.challenge.triRoleCompleteAt,
    );
    const triRole = buildTriRole(r.challenge, requesterUserId, nameById);
    return {
      id: r.challenge.id,
      sourceLinkId: r.challenge.sourceLinkId,
      title: r.challenge.title,
      prompt: r.challenge.prompt,
      startAt: r.challenge.startAt,
      endAt: r.challenge.endAt,
      prepEndAt,
      voteEndAt,
      phase,
      status: r.challenge.status,
      visibility: r.challenge.visibility,
      // Only the founder receives the invite token in the response — that's
      // who builds the role-tagged share URLs in the Team View.
      inviteToken: triRole.isFounder ? r.challenge.inviteToken : null,
      triRole,
      sponsorName: r.challenge.sponsorName,
      sponsorUrl: r.challenge.sponsorUrl,
      maxSubmissionsPerUser: r.challenge.maxSubmissionsPerUser,
      coverImage: coverByChallenge.get(r.challenge.id) ?? r.sourceLink.thumbnailUrl ?? null,
      submissionCount: Number(r.submissionCount) || 0,
      voteCount: Number(r.voteCount) || 0,
      category: r.sourceLink.category,
      entryVelocity: Number(r.entryVelocity) || 0,
      topBlurbBody: r.topBlurbBody ?? null,
      topBlurbVotes: Number(r.topBlurbVotes) || 0,
      battleStyle: r.challenge.battleStyle ?? null,
      sourceLink: {
        id: r.sourceLink.id,
        url: r.sourceLink.url,
        platform: r.sourceLink.platform,
        title: r.sourceLink.title,
        category: r.sourceLink.category,
        thumbnailUrl: r.sourceLink.thumbnailUrl,
        createdAt: r.sourceLink.createdAt,
      },
      createdAt: r.challenge.createdAt,
    };
  });
}

export async function getSubmissionsWithVotes(challengeId: number, currentUserId: string) {
  const rows = await db
    .select({
      submission: submissionsTable,
      user: usersTable,
      voteCount: sql<number>`(SELECT COALESCE(SUM(weight), 0)::int FROM votes WHERE votes.submission_id = ${submissionsTable.id})`,
      hasVoted: sql<boolean>`EXISTS (SELECT 1 FROM votes WHERE votes.submission_id = ${submissionsTable.id} AND votes.user_id = ${currentUserId})`,
    })
    .from(submissionsTable)
    .innerJoin(usersTable, eq(usersTable.id, submissionsTable.userId))
    .where(eq(submissionsTable.challengeId, challengeId))
    .orderBy(desc(submissionsTable.createdAt));

  return rows.map((r) => ({
    id: r.submission.id,
    challengeId: r.submission.challengeId,
    userId: r.submission.userId,
    displayName: r.user.displayName,
    mediaUrl: r.submission.mediaUrl,
    caption: r.submission.caption,
    cost: r.submission.cost ? Number(r.submission.cost) : null,
    ingredients: r.submission.ingredients,
    hasProcessCuts: r.submission.hasProcessCuts,
    hasFinalResult: r.submission.hasFinalResult,
    expertBlurb: r.submission.expertBlurb,
    totalScore: r.submission.totalScore,
    pointsEarned: r.submission.pointsEarned,
    voteCount: Number(r.voteCount) || 0,
    hasVoted: Boolean(r.hasVoted),
    createdAt: r.submission.createdAt,
  }));
}

/**
 * PDF "Scoring & Submission Engine" §3 — voting locks until 100% of the
 * filled role-slots have submitted at least one row. Returns a per-node
 * tracker the UI can render and the votes-route uses as a hard gate.
 *
 * "Required" = role slots that are actually filled on the Tri-Role. A
 * pending Arena (only founder + partner so far) requires both of them; a
 * fully-activated 4-slot Arena requires all four.
 */
export async function getSubmissionStatus(
  challengeId: number,
  roles: {
    founderId: string | null;
    partnerId: string | null;
    judgeId: string | null;
    judgeBId: string | null;
  },
): Promise<{
  founderSubmitted: boolean;
  partnerSubmitted: boolean;
  judgeSubmitted: boolean;
  judgeBSubmitted: boolean;
  submittedCount: number;
  requiredCount: number;
  allSubmitted: boolean;
  missingRoles: ("founder" | "partner" | "judge" | "judge_b")[];
}> {
  const subRows = await db
    .selectDistinct({ userId: submissionsTable.userId })
    .from(submissionsTable)
    .where(eq(submissionsTable.challengeId, challengeId));
  const submittedSet = new Set(subRows.map((r) => r.userId));

  const founderSubmitted = !!roles.founderId && submittedSet.has(roles.founderId);
  const partnerSubmitted = !!roles.partnerId && submittedSet.has(roles.partnerId);
  const judgeSubmitted = !!roles.judgeId && submittedSet.has(roles.judgeId);
  const judgeBSubmitted = !!roles.judgeBId && submittedSet.has(roles.judgeBId);

  const required: ("founder" | "partner" | "judge" | "judge_b")[] = [];
  if (roles.founderId) required.push("founder");
  if (roles.partnerId) required.push("partner");
  if (roles.judgeId) required.push("judge");
  if (roles.judgeBId) required.push("judge_b");

  const missingRoles: ("founder" | "partner" | "judge" | "judge_b")[] = [];
  if (roles.founderId && !founderSubmitted) missingRoles.push("founder");
  if (roles.partnerId && !partnerSubmitted) missingRoles.push("partner");
  if (roles.judgeId && !judgeSubmitted) missingRoles.push("judge");
  if (roles.judgeBId && !judgeBSubmitted) missingRoles.push("judge_b");

  const submittedCount = required.length - missingRoles.length;
  return {
    founderSubmitted,
    partnerSubmitted,
    judgeSubmitted,
    judgeBSubmitted,
    submittedCount,
    requiredCount: required.length,
    allSubmitted: required.length > 0 && missingRoles.length === 0,
    missingRoles,
  };
}

export async function getChallengeLeaderboard(challengeId: number) {
  const rows = await db
    .select({
      submission: submissionsTable,
      user: usersTable,
      voteCount: sql<number>`(SELECT COALESCE(SUM(weight), 0)::int FROM votes WHERE votes.submission_id = ${submissionsTable.id})`,
    })
    .from(submissionsTable)
    .innerJoin(usersTable, eq(usersTable.id, submissionsTable.userId))
    .where(eq(submissionsTable.challengeId, challengeId));

  const sorted = rows
    .map((r) => ({
      submissionId: r.submission.id,
      userId: r.submission.userId,
      displayName: r.user.displayName,
      mediaUrl: r.submission.mediaUrl,
      caption: r.submission.caption,
      voteCount: Number(r.voteCount) || 0,
    }))
    .sort((a, b) => b.voteCount - a.voteCount)
    .slice(0, 3)
    .map((x, i) => ({ rank: i + 1, ...x }));

  return sorted;
}
