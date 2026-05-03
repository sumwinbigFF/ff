import { Router, type IRouter } from "express";
import { db, arenaSurveysTable, challengesTable, usersTable } from "@workspace/db";
import { and, eq, sql } from "drizzle-orm";
import {
  GetArenaSurveyParams,
  GetArenaSurveyResponse,
  SubmitArenaSurveyParams,
  SubmitArenaSurveyBody,
  SubmitArenaSurveyResponse,
} from "@workspace/api-zod";
import { computePhase } from "../lib/lifecycle";

const router: IRouter = Router();

// PDF#2 spec §2 + §5: post-Arena survey for the +50 Architect bonus. Available
// to Tri-Role participants (founder/partner/judge) once the Arena is in the
// outcome or closed phase. Survey row uniqueness on (challenge_id, user_id)
// enforces idempotency so re-submitting can never double-award.

function isParticipant(
  c: { founderId: string | null; partnerId: string | null; judgeId: string | null },
  userId: string,
): boolean {
  return c.founderId === userId || c.partnerId === userId || c.judgeId === userId;
}

router.get("/challenges/:id/survey", async (req, res): Promise<void> => {
  const params = GetArenaSurveyParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }
  const [challenge] = await db
    .select()
    .from(challengesTable)
    .where(eq(challengesTable.id, params.data.id))
    .limit(1);
  if (!challenge) {
    res.status(404).json({ error: "Challenge not found" });
    return;
  }
  if (!isParticipant(challenge, req.userId)) {
    res.status(403).json({ error: "Only Tri-Role participants can take the Arena survey." });
    return;
  }
  const [existing] = await db
    .select({ id: arenaSurveysTable.id })
    .from(arenaSurveysTable)
    .where(and(
      eq(arenaSurveysTable.challengeId, params.data.id),
      eq(arenaSurveysTable.userId, req.userId),
    ))
    .limit(1);
  res.json(GetArenaSurveyResponse.parse({ submitted: !!existing }));
});

import { requireClaimed } from "../middlewares/requireClaimed";
router.post("/challenges/:id/survey", requireClaimed, async (req, res): Promise<void> => {
  const params = SubmitArenaSurveyParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }
  const body = SubmitArenaSurveyBody.safeParse(req.body);
  if (!body.success) {
    res.status(400).json({ error: body.error.message });
    return;
  }

  const result = await db.transaction(async (tx) => {
    // Lock the challenge so phase + participant checks see a consistent view.
    const lockRows = await tx.execute<{
      id: number; status: string; start_at: Date; end_at: Date;
      tri_role_complete_at: Date | null;
      founder_id: string | null; partner_id: string | null; judge_id: string | null;
    }>(sql`
      SELECT id, status, start_at, end_at, tri_role_complete_at,
             founder_id, partner_id, judge_id
      FROM challenges
      WHERE id = ${params.data.id}
      FOR UPDATE
    `);
    const c = (lockRows as unknown as {
      rows: { id: number; status: string; start_at: Date; end_at: Date;
        tri_role_complete_at: Date | null;
        founder_id: string | null; partner_id: string | null; judge_id: string | null }[];
    }).rows[0];
    if (!c) return { kind: "notFound" as const };

    if (!isParticipant(
      { founderId: c.founder_id, partnerId: c.partner_id, judgeId: c.judge_id },
      req.userId,
    )) {
      return { kind: "forbidden" as const };
    }

    const phase = computePhase(
      new Date(c.start_at),
      new Date(c.end_at),
      c.status,
      c.tri_role_complete_at,
    );
    if (phase !== "outcome" && phase !== "closed") {
      return { kind: "tooEarly" as const, phase };
    }

    // Trim long-text fields up-front; api-zod already capped maxLength=500.
    const inserted = await tx
      .insert(arenaSurveysTable)
      .values({
        challengeId: params.data.id,
        userId: req.userId,
        q1: body.data.q1?.trim() || null,
        q2: body.data.q2?.trim() || null,
        q3: body.data.q3?.trim() || null,
      })
      .onConflictDoNothing({ target: [arenaSurveysTable.challengeId, arenaSurveysTable.userId] })
      .returning({ id: arenaSurveysTable.id });

    if (inserted.length === 0) {
      // Idempotent re-submit — already had a survey row, so already paid.
      return { kind: "alreadySubmitted" as const };
    }

    await tx
      .update(usersTable)
      .set({ points: sql`${usersTable.points} + 50` })
      .where(eq(usersTable.id, req.userId));

    return { kind: "awarded" as const };
  });

  if (result.kind === "notFound") {
    res.status(404).json({ error: "Challenge not found" });
    return;
  }
  if (result.kind === "forbidden") {
    res.status(403).json({ error: "Only Tri-Role participants can take the Arena survey." });
    return;
  }
  if (result.kind === "tooEarly") {
    res.status(400).json({
      error: "Survey opens once the Arena reaches the Outcome phase.",
    });
    return;
  }

  res.json(
    SubmitArenaSurveyResponse.parse({
      submitted: true,
      awarded: result.kind === "awarded",
      pointsDelta: result.kind === "awarded" ? 50 : 0,
    }),
  );
});

export default router;
