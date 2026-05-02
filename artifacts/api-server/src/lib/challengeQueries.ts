import {
  db,
  challengesTable,
  sourceLinksTable,
  submissionsTable,
  votesTable,
  usersTable,
} from "@workspace/db";
import { eq, sql, desc, and, gte } from "drizzle-orm";
import { lifecycleDates, computePhase } from "./lifecycle";

export async function refreshChallengeStatuses(): Promise<void> {
  await db
    .update(challengesTable)
    .set({ status: "closed" })
    .where(and(eq(challengesTable.status, "active"), sql`${challengesTable.endAt} <= NOW()`));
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

  const voteCounts = db
    .select({
      challengeId: submissionsTable.challengeId,
      count: sql<number>`count(${votesTable.id})::int`.as("vote_count"),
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
    })
    .from(challengesTable)
    .innerJoin(sourceLinksTable, eq(sourceLinksTable.id, challengesTable.sourceLinkId))
    .leftJoin(submissionCounts, eq(submissionCounts.challengeId, challengesTable.id))
    .leftJoin(voteCounts, eq(voteCounts.challengeId, challengesTable.id))
    .$dynamic();

  // Visibility gate: public challenges are always shown; private ones are only
  // shown to their creator (the user who pasted the link). Unknown requesters
  // see only public feuds — invite-only feuds are reachable solely by direct
  // link with the invite token.
  const visibilityClause = requesterUserId
    ? sql`(${challengesTable.visibility} = 'public' OR (${challengesTable.visibility} = 'private' AND ${challengesTable.creatorUserId} = ${requesterUserId}))`
    : sql`${challengesTable.visibility} = 'public'`;

  if (filter) {
    query = query.where(and(eq(challengesTable.status, filter), visibilityClause));
  } else {
    query = query.where(visibilityClause);
  }

  const rows = await query.orderBy(desc(challengesTable.createdAt));

  // Cover image = the most-voted (then most-recent) submission's mediaUrl per challenge.
  // Computed as a single batched query (one row per challenge id) using ROW_NUMBER
  // because correlated subqueries shadow the outer `submissions` alias and silently
  // fall back to the same row for every challenge.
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
            ORDER BY (SELECT COUNT(*) FROM votes v WHERE v.submission_id = s.id) DESC,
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

  return rows.map((r) => {
    const { prepEndAt, voteEndAt } = lifecycleDates(r.challenge.startAt, r.challenge.endAt);
    const phase = computePhase(r.challenge.startAt, r.challenge.endAt, r.challenge.status);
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
      inviteToken: r.challenge.inviteToken,
      creatorUserId: r.challenge.creatorUserId,
      isCreator: !!requesterUserId && r.challenge.creatorUserId === requesterUserId,
      sponsorName: r.challenge.sponsorName,
      sponsorUrl: r.challenge.sponsorUrl,
      maxSubmissionsPerUser: r.challenge.maxSubmissionsPerUser,
      coverImage: coverByChallenge.get(r.challenge.id) ?? r.sourceLink.thumbnailUrl ?? null,
      submissionCount: Number(r.submissionCount) || 0,
      voteCount: Number(r.voteCount) || 0,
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
      voteCount: sql<number>`(SELECT COUNT(*)::int FROM votes WHERE votes.submission_id = ${submissionsTable.id})`,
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
    pointsEarned: r.submission.pointsEarned,
    voteCount: Number(r.voteCount) || 0,
    hasVoted: Boolean(r.hasVoted),
    createdAt: r.submission.createdAt,
  }));
}

export async function getChallengeLeaderboard(challengeId: number) {
  const rows = await db
    .select({
      submission: submissionsTable,
      user: usersTable,
      voteCount: sql<number>`(SELECT COUNT(*)::int FROM votes WHERE votes.submission_id = ${submissionsTable.id})`,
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
