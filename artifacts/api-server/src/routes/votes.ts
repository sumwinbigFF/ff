import { Router, type IRouter } from "express";
import { db, votesTable, submissionsTable, usersTable, challengesTable } from "@workspace/db";
import { eq, and, sql } from "drizzle-orm";
import { ToggleVoteParams, ToggleVoteResponse } from "@workspace/api-zod";

const router: IRouter = Router();

router.post("/submissions/:submissionId/vote", async (req, res): Promise<void> => {
  const params = ToggleVoteParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }

  const [row] = await db
    .select({ submission: submissionsTable, challenge: challengesTable })
    .from(submissionsTable)
    .innerJoin(challengesTable, eq(challengesTable.id, submissionsTable.challengeId))
    .where(eq(submissionsTable.id, params.data.submissionId))
    .limit(1);
  if (!row) {
    res.status(404).json({ error: "Submission not found" });
    return;
  }
  if (new Date(row.challenge.endAt).getTime() <= Date.now()) {
    res.status(400).json({ error: "This battle is over." });
    return;
  }
  if (row.submission.userId === req.userId) {
    res.status(400).json({ error: "You can't vote on your own plate." });
    return;
  }

  const result = await db.transaction(async (tx) => {
    const inserted = await tx
      .insert(votesTable)
      .values({ submissionId: params.data.submissionId, userId: req.userId })
      .onConflictDoNothing()
      .returning({ id: votesTable.id });

    let voted: boolean;
    if (inserted.length > 0) {
      await tx
        .update(usersTable)
        .set({ points: sql`${usersTable.points} + 1` })
        .where(eq(usersTable.id, row.submission.userId));
      voted = true;
    } else {
      const deleted = await tx
        .delete(votesTable)
        .where(and(
          eq(votesTable.submissionId, params.data.submissionId),
          eq(votesTable.userId, req.userId),
        ))
        .returning({ id: votesTable.id });
      if (deleted.length > 0) {
        await tx
          .update(usersTable)
          .set({ points: sql`GREATEST(0, ${usersTable.points} - 1)` })
          .where(eq(usersTable.id, row.submission.userId));
      }
      voted = false;
    }

    const [{ count }] = await tx
      .select({ count: sql<number>`count(*)::int` })
      .from(votesTable)
      .where(eq(votesTable.submissionId, params.data.submissionId));

    return { voted, voteCount: Number(count) || 0 };
  });

  res.json(ToggleVoteResponse.parse(result));
});

export default router;
