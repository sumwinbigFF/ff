import { Router, type IRouter } from "express";
import { db, submissionsTable, challengesTable, usersTable } from "@workspace/db";
import { eq, sql } from "drizzle-orm";
import {
  CreateSubmissionBody,
  CreateSubmissionParams,
  ListSubmissionsParams,
  ListSubmissionsResponse,
} from "@workspace/api-zod";
import { getSubmissionsWithVotes, refreshChallengeStatuses } from "../lib/challengeQueries";
import { evaluateUserBadges } from "../lib/badges";

const router: IRouter = Router();

router.get("/challenges/:challengeId/submissions", async (req, res): Promise<void> => {
  const params = ListSubmissionsParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }
  const data = await getSubmissionsWithVotes(params.data.challengeId, req.userId);
  res.json(ListSubmissionsResponse.parse(data));
});

router.post("/challenges/:challengeId/submissions", async (req, res): Promise<void> => {
  const params = CreateSubmissionParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }
  const parsed = CreateSubmissionBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  await refreshChallengeStatuses();
  const [challenge] = await db
    .select()
    .from(challengesTable)
    .where(eq(challengesTable.id, params.data.challengeId))
    .limit(1);
  if (!challenge) {
    res.status(404).json({ error: "Challenge not found" });
    return;
  }
  if (challenge.status !== "active" || new Date(challenge.endAt).getTime() <= Date.now()) {
    res.status(400).json({ error: "This battle is over." });
    return;
  }

  const cost = parsed.data.cost != null ? String(parsed.data.cost) : null;

  const [submission] = await db
    .insert(submissionsTable)
    .values({
      challengeId: params.data.challengeId,
      userId: req.userId,
      mediaUrl: parsed.data.mediaUrl,
      caption: parsed.data.caption,
      cost,
      ingredients: parsed.data.ingredients ?? null,
      pointsEarned: 5,
    })
    .returning();

  await db
    .update(usersTable)
    .set({
      points: sql`${usersTable.points} + 5`,
      submissionCount: sql`${usersTable.submissionCount} + 1`,
    })
    .where(eq(usersTable.id, req.userId));

  await evaluateUserBadges(req.userId);

  const list = await getSubmissionsWithVotes(params.data.challengeId, req.userId);
  const created = list.find((s) => s.id === submission.id);
  res.status(201).json(created);
});

export default router;
