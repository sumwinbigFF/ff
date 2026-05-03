import { Router, type IRouter } from "express";
import { db, votesTable, submissionsTable, usersTable, challengesTable } from "@workspace/db";
import { eq, and, sql } from "drizzle-orm";
import { ToggleVoteParams, ToggleVoteResponse } from "@workspace/api-zod";
import { computePhase } from "../lib/lifecycle";
import { canAccessChallenge } from "../lib/privateAccess";
import { voteWeightFor } from "../lib/elite";
import { getSubmissionStatus } from "../lib/challengeQueries";

const ROLE_LABEL: Record<"founder" | "partner" | "judge" | "judge_b", string> = {
  founder: "Founder",
  partner: "Competitor",
  judge: "Judge A",
  judge_b: "Judge B",
};

const router: IRouter = Router();

import { requireClaimed } from "../middlewares/requireClaimed";
router.post("/submissions/:submissionId/vote", requireClaimed, async (req, res): Promise<void> => {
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
  if (!canAccessChallenge(req, res, {
    id: row.challenge.id,
    visibility: row.challenge.visibility,
    inviteToken: row.challenge.inviteToken,
    founderId: row.challenge.founderId,
    partnerId: row.challenge.partnerId,
    judgeId: row.challenge.judgeId,
    judgeBId: row.challenge.judgeBId,
    triRoleCompleteAt: row.challenge.triRoleCompleteAt,
  })) {
    res.status(403).json({ error: "This is a private feud — invite required." });
    return;
  }
  const phase = computePhase(
    new Date(row.challenge.startAt),
    new Date(row.challenge.endAt),
    row.challenge.status,
    row.challenge.triRoleCompleteAt,
  );
  if (phase !== "voting") {
    const reason =
      phase === "pending" ? "This arena is still recruiting — Partner and Judge slots must be filled before voting opens."
      : phase === "prep" ? "Voting hasn't opened yet — this arena is still in the Prep phase."
      : phase === "outcome" ? "Voting is closed — this arena is in the Outcome phase."
      : "This battle is over.";
    res.status(400).json({ error: reason });
    return;
  }
  // PDF "Scoring & Submission Engine" §3 — voting stays locked until 100%
  // of the filled role-slots have submitted their content. We name the
  // missing nodes so the UI can prompt the right person.
  const status = await getSubmissionStatus(row.challenge.id, {
    founderId: row.challenge.founderId,
    partnerId: row.challenge.partnerId,
    judgeId: row.challenge.judgeId,
    judgeBId: row.challenge.judgeBId,
  });
  if (!status.allSubmitted) {
    const missing = status.missingRoles.map((r) => ROLE_LABEL[r]).join(", ");
    res.status(400).json({
      error: `Voting locks until all ${status.requiredCount} nodes submit — still waiting on ${missing}.`,
      code: "vote_gate_submissions_pending",
    });
    return;
  }
  if (row.submission.userId === req.userId) {
    res.status(400).json({ error: "You can't vote on your own plate." });
    return;
  }

  // PDF#4 §4 — pre-fetch voter Elite state outside the tx so the weight
  // (1 free, 5 Elite) is stamped into the vote row and used for the
  // author's point payout in the same atomic step.
  const [voter] = await db
    .select({ proArchitect: usersTable.proArchitect, proUntil: usersTable.proUntil, eliteUntil: usersTable.eliteUntil, masterArchitect: usersTable.masterArchitect })
    .from(usersTable)
    .where(eq(usersTable.id, req.userId))
    .limit(1);
  const weight = voteWeightFor(voter ?? null);

  const result = await db.transaction(async (tx) => {
    const inserted = await tx
      .insert(votesTable)
      .values({ submissionId: params.data.submissionId, userId: req.userId, weight })
      .onConflictDoNothing()
      .returning({ id: votesTable.id, weight: votesTable.weight });

    let voted: boolean;
    if (inserted.length > 0) {
      // PDF#2 §2/§5 + PDF#4 §4: author award is +weight (1 free, 5 Elite),
      // voter still gets the flat +2 engagement reward (Elite voting weight
      // does NOT inflate the voter's own ladder progression).
      const grantedWeight = inserted[0].weight ?? weight;
      await tx
        .update(usersTable)
        .set({ points: sql`${usersTable.points} + ${grantedWeight}` })
        .where(eq(usersTable.id, row.submission.userId));
      await tx
        .update(usersTable)
        .set({ points: sql`${usersTable.points} + 2` })
        .where(eq(usersTable.id, req.userId));
      voted = true;
    } else {
      const deleted = await tx
        .delete(votesTable)
        .where(and(
          eq(votesTable.submissionId, params.data.submissionId),
          eq(votesTable.userId, req.userId),
        ))
        .returning({ id: votesTable.id, weight: votesTable.weight });
      if (deleted.length > 0) {
        const refund = deleted[0].weight ?? weight;
        // Symmetric refund — clamp at 0 so a user can never go negative even
        // if they un-vote after admin point adjustments.
        await tx
          .update(usersTable)
          .set({ points: sql`GREATEST(0, ${usersTable.points} - ${refund})` })
          .where(eq(usersTable.id, row.submission.userId));
        await tx
          .update(usersTable)
          .set({ points: sql`GREATEST(0, ${usersTable.points} - 2)` })
          .where(eq(usersTable.id, req.userId));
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
