import { Router, type IRouter } from "express";
import { db, submissionsTable, challengesTable, usersTable } from "@workspace/db";
import { and, eq, sql } from "drizzle-orm";
import {
  CreateSubmissionBody,
  CreateSubmissionParams,
  ListSubmissionsParams,
  ListSubmissionsResponse,
} from "@workspace/api-zod";
import { getSubmissionsWithVotes, refreshChallengeStatuses } from "../lib/challengeQueries";
import { evaluateUserBadges, updateStreak } from "../lib/badges";
import { computePhase } from "../lib/lifecycle";
import { canAccessChallenge, loadAccessibleChallenge } from "../lib/privateAccess";

const router: IRouter = Router();

router.get("/challenges/:challengeId/submissions", async (req, res): Promise<void> => {
  const params = ListSubmissionsParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }
  const access = await loadAccessibleChallenge(params.data.challengeId);
  if (!access) {
    res.status(404).json({ error: "Challenge not found" });
    return;
  }
  if (!canAccessChallenge(req, res, access)) {
    res.status(403).json({ error: "This is a private feud — invite required." });
    return;
  }
  const data = await getSubmissionsWithVotes(params.data.challengeId, req.userId);
  res.json(ListSubmissionsResponse.parse(data));
});

import { requireClaimed } from "../middlewares/requireClaimed";
router.post("/challenges/:challengeId/submissions", requireClaimed, async (req, res): Promise<void> => {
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

  const access = await loadAccessibleChallenge(params.data.challengeId);
  if (!access) {
    res.status(404).json({ error: "Challenge not found" });
    return;
  }
  if (!canAccessChallenge(req, res, access)) {
    res.status(403).json({ error: "This is a private feud — invite required." });
    return;
  }

  await refreshChallengeStatuses();
  const cost = parsed.data.cost != null ? String(parsed.data.cost) : null;

  // Lock the challenge row inside a transaction so the count-then-insert is
  // atomic per challenge — two concurrent submissions cannot both pass the
  // maxSubmissionsPerUser cap.
  const txResult = await db.transaction(async (tx) => {
    const lockRows = await tx.execute<{
      id: number; status: string; start_at: Date; end_at: Date;
      max_submissions_per_user: number | null;
      tri_role_complete_at: Date | null;
    }>(sql`
      SELECT id, status, start_at, end_at, max_submissions_per_user, tri_role_complete_at
      FROM challenges
      WHERE id = ${params.data.challengeId}
      FOR UPDATE
    `);
    const challenge = (lockRows as unknown as {
      rows: { id: number; status: string; start_at: Date; end_at: Date; max_submissions_per_user: number | null; tri_role_complete_at: Date | null }[];
    }).rows[0];
    if (!challenge) return { kind: "notFound" as const };
    const phase = computePhase(
      new Date(challenge.start_at),
      new Date(challenge.end_at),
      challenge.status,
      challenge.tri_role_complete_at,
    );
    if (phase !== "prep") {
      return { kind: "wrongPhase" as const, phase };
    }
    if (challenge.max_submissions_per_user != null) {
      const [{ existing }] = await tx
        .select({ existing: sql<number>`count(*)::int` })
        .from(submissionsTable)
        .where(and(eq(submissionsTable.challengeId, challenge.id), eq(submissionsTable.userId, req.userId)));
      if (existing >= challenge.max_submissions_per_user) {
        return { kind: "limit" as const, max: challenge.max_submissions_per_user };
      }
    }
    // PDF "FineFeud Architect" §1 — Global Arenas cap at 99 distinct
    // challengers (cooks). Returning cooks adding more plates are fine
    // (still gated by maxSubmissionsPerUser); the cap only blocks net-new
    // cooks once 99 unique users have already submitted at least one plate.
    const [hasMine] = await tx
      .select({ n: sql<number>`count(*)::int` })
      .from(submissionsTable)
      .where(and(eq(submissionsTable.challengeId, challenge.id), eq(submissionsTable.userId, req.userId)));
    if (Number(hasMine?.n ?? 0) === 0) {
      const [{ cooks }] = await tx
        .select({ cooks: sql<number>`count(distinct ${submissionsTable.userId})::int` })
        .from(submissionsTable)
        .where(eq(submissionsTable.challengeId, challenge.id));
      if (Number(cooks ?? 0) >= 99) {
        return { kind: "arenaFull" as const };
      }
    }
    const [submission] = await tx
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
    return { kind: "ok" as const, submission };
  });

  if (txResult.kind === "notFound") {
    res.status(404).json({ error: "Challenge not found" });
    return;
  }
  if (txResult.kind === "wrongPhase") {
    const reason =
      txResult.phase === "pending" ? "This arena is still recruiting — Partner and Judge slots must be filled before cooking opens."
      : txResult.phase === "voting" ? "Cooking is closed — this arena is in the Voting phase."
      : txResult.phase === "outcome" ? "Cooking is closed — this arena is in the Outcome phase."
      : "This battle is over.";
    res.status(400).json({ error: reason });
    return;
  }
  if (txResult.kind === "limit") {
    res.status(409).json({
      error: `Limit reached: ${txResult.max} plate${txResult.max === 1 ? "" : "s"} per cook in this arena.`,
    });
    return;
  }
  if (txResult.kind === "arenaFull") {
    res.status(409).json({
      error: "This Global Arena is full — 99 cooks already in. Find another arena or start your own.",
      code: "arena_full",
    });
    return;
  }
  const submission = txResult.submission;

  await db
    .update(usersTable)
    .set({
      points: sql`${usersTable.points} + 5`,
      submissionCount: sql`${usersTable.submissionCount} + 1`,
    })
    .where(eq(usersTable.id, req.userId));

  await updateStreak(req.userId);
  await evaluateUserBadges(req.userId);

  const list = await getSubmissionsWithVotes(params.data.challengeId, req.userId);
  const created = list.find((s) => s.id === submission.id);
  res.status(201).json(created);
});

export default router;
