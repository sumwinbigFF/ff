import { Router, type IRouter } from "express";
import { db, sourceLinksTable, challengesTable, usersTable, votesTable, submissionsTable } from "@workspace/db";
import { desc, eq, sql, and } from "drizzle-orm";
import { GetFeedResponse } from "@workspace/api-zod";
import { computePhase } from "../lib/lifecycle";

const router: IRouter = Router();

// PDF#3 §5 + user spec — "food content scrolling" discovery surface.
// Returns the freshest public Arenas (with a Tri-Role completed) so
// scrollers can see live battles in progress. Each item carries the
// stats needed to render a card: thumbnail + title + founder + live
// vote/submission counts + phase, plus a `sourceUrl` so the frontend
// can pre-fill the "Battle this hack" CTA which kicks off a NEW Arena
// from the same source link.
router.get("/feed", async (_req, res): Promise<void> => {
  const limit = 30;
  const rows = await db
    .select({
      sourceLinkId: sourceLinksTable.id,
      sourceUrl: sourceLinksTable.url,
      platform: sourceLinksTable.platform,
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
      voteCount: sql<number>`(
        SELECT COUNT(*)::int FROM ${votesTable}
        JOIN ${submissionsTable} ON ${submissionsTable.id} = ${votesTable.submissionId}
        WHERE ${submissionsTable.challengeId} = ${challengesTable.id}
      )`,
      submissionCount: sql<number>`(
        SELECT COUNT(*)::int FROM ${submissionsTable}
        WHERE ${submissionsTable.challengeId} = ${challengesTable.id}
      )`,
      createdAt: challengesTable.createdAt,
    })
    .from(challengesTable)
    .innerJoin(sourceLinksTable, eq(sourceLinksTable.id, challengesTable.sourceLinkId))
    .leftJoin(usersTable, eq(usersTable.id, challengesTable.founderId))
    .where(and(
      eq(challengesTable.visibility, "public"),
      // Hide pending arenas from the public feed — they have no team yet.
      sql`${challengesTable.triRoleCompleteAt} IS NOT NULL`,
    ))
    .orderBy(desc(challengesTable.createdAt))
    .limit(limit);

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
        createdAt: r.createdAt,
      })),
    }),
  );
});

export default router;
