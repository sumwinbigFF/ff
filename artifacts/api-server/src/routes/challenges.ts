import { Router, type IRouter } from "express";
import { desc, eq, sql, inArray } from "drizzle-orm";
import { db, challengesTable, postsTable } from "@workspace/db";
import {
  GetChallengesResponse, GetChallengeParams, GetChallengeResponse,
} from "@workspace/api-zod";

const router: IRouter = Router();

async function buildChallenge(c: typeof challengesTable.$inferSelect, entryCount: number) {
  return {
    id: c.id,
    title: c.title,
    description: c.description ?? null,
    rules: c.rules ?? null,
    startsAt: c.startsAt?.toISOString() ?? null,
    endsAt: c.endsAt?.toISOString() ?? null,
    status: c.status,
    entryCount,
    thumbnailUrl: c.thumbnailUrl ?? null,
  };
}

router.get("/challenges", async (_req, res): Promise<void> => {
  const challenges = await db.select().from(challengesTable).orderBy(desc(challengesTable.createdAt)).limit(20);

  if (!challenges.length) {
    res.json(GetChallengesResponse.parse([]));
    return;
  }

  const counts = await db
    .select({ challengeId: postsTable.challengeId, count: sql<number>`count(*)::int` })
    .from(postsTable)
    .where(inArray(postsTable.challengeId, challenges.map((c) => c.id)))
    .groupBy(postsTable.challengeId);
  const countMap = new Map(counts.map((c) => [c.challengeId!, c.count]));

  const result = await Promise.all(challenges.map((c) => buildChallenge(c, countMap.get(c.id) ?? 0)));
  res.json(GetChallengesResponse.parse(result));
});

router.get("/challenges/:id", async (req, res): Promise<void> => {
  const params = GetChallengeParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: "Invalid id" });
    return;
  }
  const [challenge] = await db.select().from(challengesTable).where(eq(challengesTable.id, params.data.id));
  if (!challenge) {
    res.status(404).json({ error: "Challenge not found" });
    return;
  }
  const [countRow] = await db.select({ count: sql<number>`count(*)::int` }).from(postsTable).where(eq(postsTable.challengeId, challenge.id));
  res.json(GetChallengeResponse.parse(await buildChallenge(challenge, countRow?.count ?? 0)));
});

export default router;
