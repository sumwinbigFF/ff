import { Router, type IRouter } from "express";
import { db, sourceLinksTable, challengesTable, usersTable, votesTable, submissionsTable } from "@workspace/db";
import { desc, eq, sql, and } from "drizzle-orm";
import { GetFeedQueryParams, GetFeedResponse } from "@workspace/api-zod";
import { computePhase } from "../lib/lifecycle";

const router: IRouter = Router();

// PDF#3 §5 + PDF#4 §2/§3 — "food content scrolling" Buzz Feed. Two new
// dimensions on top of the original feed: a `?category=` filter and a
// `?sort=trending` mode that orders by Entry Velocity (submissions per
// hour over the last 6 hours). Trending falls back to recency on ties so
// brand-new arenas with no submissions yet aren't promoted forever.
router.get("/feed", async (req, res): Promise<void> => {
  const parsed = GetFeedQueryParams.safeParse(req.query);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }
  const { category, sort } = parsed.data;
  const limit = 30;
  const trending = sort === "trending";

  // Compute these as inline scalar subqueries so a single round-trip
  // returns everything the feed card needs to render.
  const entryVelocityExpr = sql<number>`(
    SELECT COALESCE(COUNT(*), 0)::float / 6.0
    FROM ${submissionsTable} s_v
    WHERE s_v.challenge_id = ${challengesTable.id}
      AND s_v.created_at >= NOW() - INTERVAL '6 hours'
  )`;
  const topBlurbBodyExpr = sql<string | null>`(
    SELECT body FROM expert_blurbs
    WHERE expert_blurbs.challenge_id = ${challengesTable.id}
    ORDER BY vote_count DESC, created_at ASC
    LIMIT 1
  )`;
  const topBlurbVotesExpr = sql<number>`COALESCE((
    SELECT vote_count FROM expert_blurbs
    WHERE expert_blurbs.challenge_id = ${challengesTable.id}
    ORDER BY vote_count DESC, created_at ASC
    LIMIT 1
  ), 0)`;

  const where = and(
    eq(challengesTable.visibility, "public"),
    sql`${challengesTable.triRoleCompleteAt} IS NOT NULL`,
    category ? eq(sourceLinksTable.category, category) : undefined,
  );

  const baseQuery = db
    .select({
      sourceLinkId: sourceLinksTable.id,
      sourceUrl: sourceLinksTable.url,
      platform: sourceLinksTable.platform,
      category: sourceLinksTable.category,
      thumbnailUrl: sourceLinksTable.thumbnailUrl,
      challengeId: challengesTable.id,
      challengeTitle: challengesTable.title,
      sponsorName: challengesTable.sponsorName,
      visibility: challengesTable.visibility,
      status: challengesTable.status,
      startAt: challengesTable.startAt,
      endAt: challengesTable.endAt,
      triRoleCompleteAt: challengesTable.triRoleCompleteAt,
      founderId: challengesTable.founderId,
      founderName: usersTable.displayName,
      // PDF#4 §4 — Elite voters carry weight=2 (rebalanced from 5 — see lib/elite); sum weights so Elite
      // votes actually drive ranking instead of being counted as 1.
      voteCount: sql<number>`(
        SELECT COALESCE(SUM(${votesTable.weight}), 0)::int FROM ${votesTable}
        JOIN ${submissionsTable} ON ${submissionsTable.id} = ${votesTable.submissionId}
        WHERE ${submissionsTable.challengeId} = ${challengesTable.id}
      )`,
      submissionCount: sql<number>`(
        SELECT COUNT(*)::int FROM ${submissionsTable}
        WHERE ${submissionsTable.challengeId} = ${challengesTable.id}
      )`,
      entryVelocity: entryVelocityExpr,
      topBlurbBody: topBlurbBodyExpr,
      topBlurbVotes: topBlurbVotesExpr,
      createdAt: challengesTable.createdAt,
    })
    .from(challengesTable)
    .innerJoin(sourceLinksTable, eq(sourceLinksTable.id, challengesTable.sourceLinkId))
    .leftJoin(usersTable, eq(usersTable.id, challengesTable.founderId))
    .where(where);

  const rows = trending
    ? await baseQuery
        .orderBy(sql`${entryVelocityExpr} DESC`, desc(challengesTable.createdAt))
        .limit(limit)
    : await baseQuery.orderBy(desc(challengesTable.createdAt)).limit(limit);

  const now = new Date();
  res.json(
    GetFeedResponse.parse({
      items: rows.map((r) => ({
        sourceLinkId: r.sourceLinkId,
        sourceUrl: r.sourceUrl,
        platform: r.platform,
        thumbnailUrl: r.thumbnailUrl,
        challengeId: r.challengeId,
        challengeTitle: r.challengeTitle,
        sponsorName: r.sponsorName,
        founderId: r.founderId,
        founderName: r.founderName ?? "(unknown)",
        voteCount: Number(r.voteCount) || 0,
        submissionCount: Number(r.submissionCount) || 0,
        phase: computePhase(
          new Date(r.startAt),
          new Date(r.endAt),
          r.status,
          r.triRoleCompleteAt,
          now,
        ),
        category: r.category,
        entryVelocity: Number(r.entryVelocity) || 0,
        topBlurbBody: r.topBlurbBody ?? null,
        topBlurbVotes: Number(r.topBlurbVotes) || 0,
        createdAt: r.createdAt,
      })),
    }),
  );
});

export default router;
