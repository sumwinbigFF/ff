import {
  db,
  challengesTable,
  sourceLinksTable,
  submissionsTable,
  votesTable,
  usersTable,
} from "@workspace/db";
import { eq, sql, desc, and, gte } from "drizzle-orm";

export async function refreshChallengeStatuses(): Promise<void> {
  await db
    .update(challengesTable)
    .set({ status: "closed" })
    .where(and(eq(challengesTable.status, "active"), sql`${challengesTable.endAt} <= NOW()`));
}

export async function getChallengesWithStats(filter?: "active" | "closed") {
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

  // Cover image = the most-voted (then most-recent) submission's mediaUrl per challenge.
  const coverImages = db
    .select({
      challengeId: submissionsTable.challengeId,
      mediaUrl: sql<string>`(
        SELECT s.media_url FROM submissions s
        LEFT JOIN votes v ON v.submission_id = s.id
        WHERE s.challenge_id = ${submissionsTable.challengeId}
        GROUP BY s.id
        ORDER BY COUNT(v.id) DESC, s.created_at DESC
        LIMIT 1
      )`.as("cover_image"),
    })
    .from(submissionsTable)
    .groupBy(submissionsTable.challengeId)
    .as("cover_images");

  let query = db
    .select({
      challenge: challengesTable,
      sourceLink: sourceLinksTable,
      submissionCount: sql<number>`COALESCE(${submissionCounts.count}, 0)`,
      voteCount: sql<number>`COALESCE(${voteCounts.count}, 0)`,
      coverImage: coverImages.mediaUrl,
    })
    .from(challengesTable)
    .innerJoin(sourceLinksTable, eq(sourceLinksTable.id, challengesTable.sourceLinkId))
    .leftJoin(submissionCounts, eq(submissionCounts.challengeId, challengesTable.id))
    .leftJoin(voteCounts, eq(voteCounts.challengeId, challengesTable.id))
    .leftJoin(coverImages, eq(coverImages.challengeId, challengesTable.id))
    .$dynamic();

  if (filter) {
    query = query.where(eq(challengesTable.status, filter));
  }

  const rows = await query.orderBy(desc(challengesTable.createdAt));

  return rows.map((r) => ({
    id: r.challenge.id,
    sourceLinkId: r.challenge.sourceLinkId,
    title: r.challenge.title,
    prompt: r.challenge.prompt,
    startAt: r.challenge.startAt,
    endAt: r.challenge.endAt,
    status: r.challenge.status,
    sponsorName: r.challenge.sponsorName,
    sponsorUrl: r.challenge.sponsorUrl,
    coverImage: r.coverImage ?? r.sourceLink.thumbnailUrl ?? null,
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
  }));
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
