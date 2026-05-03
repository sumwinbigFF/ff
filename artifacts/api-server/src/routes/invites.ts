import { Router, type IRouter } from "express";
import { sql } from "drizzle-orm";
import { db, challengesTable, usersTable } from "@workspace/db";
import { eq } from "drizzle-orm";
import { AcceptInviteBody, AcceptInviteResponse } from "@workspace/api-zod";
import { setInviteCookie, getMyRole } from "../lib/privateAccess";
import { TOTAL_MS } from "../lib/lifecycle";
import { recordReferral } from "../lib/referrals";

const router: IRouter = Router();

import { requireClaimed } from "../middlewares/requireClaimed";
import { requireActive } from "../middlewares/requireActive";
// Note: only the *slot-claim* path (requestedRole !== null) is gated below;
// observers can still hit this endpoint with no role to receive the invite
// cookie + read access on private arenas.
router.post("/invites/:token/accept", requireClaimed, async (req, res): Promise<void> => {
  const token = req.params.token;
  if (!token || typeof token !== "string" || token.length > 200) {
    res.status(400).json({ error: "Invalid invite token" });
    return;
  }
  const parsedBody = AcceptInviteBody.safeParse(req.body ?? {});
  if (!parsedBody.success) {
    res.status(400).json({ error: parsedBody.error.message });
    return;
  }
  // Back-compat: legacy clients send `role=judge` meaning Team A judge.
  // New clients send `judge_a` (Team A judge, picked by Founder) or
  // `judge_b` (Team B judge, picked by Partner/Competitor).
  const rawRole = parsedBody.data.role ?? null;
  const requestedRole: "partner" | "judge_a" | "judge_b" | null =
    rawRole === "judge" ? "judge_a" : (rawRole as "partner" | "judge_a" | "judge_b" | null);

  // Single transaction: lock the challenge row, optionally claim the slot,
  // and (if Tri-Role just completed) restart the lifecycle clock + mark the
  // founder as Pro Architect. The row lock prevents two concurrent partner
  // claims from both succeeding.
  const result = await db.transaction(async (tx) => {
    const lockRows = await tx.execute<{
      id: number;
      founder_id: string | null;
      partner_id: string | null;
      judge_id: string | null;
      judge_b_id: string | null;
      tri_role_complete_at: Date | null;
    }>(sql`
      SELECT id, founder_id, partner_id, judge_id, judge_b_id, tri_role_complete_at
      FROM challenges
      WHERE invite_token = ${token}
      FOR UPDATE
    `);
    const challenge = (lockRows as unknown as {
      rows: {
        id: number;
        founder_id: string | null;
        partner_id: string | null;
        judge_id: string | null;
        judge_b_id: string | null;
        tri_role_complete_at: Date | null;
      }[];
    }).rows[0];
    if (!challenge) return { kind: "notFound" as const };

    const current = {
      founderId: challenge.founder_id,
      partnerId: challenge.partner_id,
      judgeId: challenge.judge_id,
      judgeBId: challenge.judge_b_id,
    };
    let role = getMyRole(current, req.userId);
    let slotFilled = false;
    let triRoleNowComplete = false;

    // Only attempt to claim a slot if the requester explicitly asked for one
    // AND isn't already on this team (a founder can't double-book as judge).
    // Participant gate: pending users can still observe but can't fill a slot.
    if (requestedRole && !role) {
      const [me] = await tx
        .select({ status: usersTable.participantStatus })
        .from(usersTable)
        .where(eq(usersTable.id, req.userId))
        .limit(1);
      if (me?.status !== "active") {
        return { kind: "pending" as const };
      }
    }
    if (requestedRole && !role) {
      if (requestedRole === "partner" && !challenge.partner_id) {
        await tx.update(challengesTable)
          .set({ partnerId: req.userId })
          .where(eq(challengesTable.id, challenge.id));
        current.partnerId = req.userId;
        role = "partner";
        slotFilled = true;
      } else if (requestedRole === "judge_a" && !challenge.judge_id) {
        await tx.update(challengesTable)
          .set({ judgeId: req.userId })
          .where(eq(challengesTable.id, challenge.id));
        current.judgeId = req.userId;
        role = "judge";
        slotFilled = true;
      } else if (requestedRole === "judge_b" && !challenge.judge_b_id) {
        await tx.update(challengesTable)
          .set({ judgeBId: req.userId })
          .where(eq(challengesTable.id, challenge.id));
        current.judgeBId = req.userId;
        role = "judge_b";
        slotFilled = true;
      }
      // If the slot was already filled by someone else, fall through silently
      // — the user still gets the invite cookie + read access, just no role.
    }

    // 2-Judge spec §2: Arena activates only when ALL FOUR slots are filled
    // (Team A = Founder + Judge A; Team B = Partner + Judge B). Start the
    // 144h lifecycle clock + promote the founder on the transition.
    if (
      slotFilled &&
      !challenge.tri_role_complete_at &&
      current.partnerId &&
      current.judgeId &&
      current.judgeBId
    ) {
      const now = new Date();
      await tx.update(challengesTable)
        .set({
          triRoleCompleteAt: now,
          startAt: now,
          endAt: new Date(now.getTime() + TOTAL_MS),
          // If recruitment took >144h, refreshChallengeStatuses() may have
          // already flipped status='closed' on the placeholder window
          // (now defended against, but be defensive against pre-fix rows).
          // Re-activate so the fresh lifecycle window is honored.
          status: "active",
        })
        .where(eq(challengesTable.id, challenge.id));
      if (current.founderId) {
        // PDF spec §1: "Tri-Role fulfilled (+50)". Founder is the recipient
        // since they assembled the team. Idempotent: the surrounding `if`
        // only fires when triRoleCompleteAt was previously NULL.
        await tx.update(usersTable)
          .set({
            proArchitect: true,
            points: sql`${usersTable.points} + 50`,
          })
          .where(eq(usersTable.id, current.founderId));
      }
      triRoleNowComplete = true;
    }

    // PDF#3 §1 — Recursive Referral Engine. Whenever an invite acceptance
    // pulls a NEW user into the founder's Arena (different identity, didn't
    // already hold a slot), record it as a converted referral. The unique
    // (referrer, referred) index guarantees a given pair only ever counts
    // once — even if the same friend joins multiple Arenas you founded.
    if (slotFilled && current.founderId && current.founderId !== req.userId) {
      await recordReferral(tx, {
        referrerUserId: current.founderId,
        referredUserId: req.userId,
        arenaId: challenge.id,
        source: "arena_invite",
      });
    }

    return { kind: "ok" as const, challengeId: challenge.id, role, slotFilled, triRoleNowComplete };
  });

  if (result.kind === "notFound") {
    res.status(404).json({ error: "Invite not found or expired" });
    return;
  }
  if (result.kind === "pending") {
    res.status(403).json({
      error: "Toggle 'Ready to Fight' on your dashboard to join a battle.",
      code: "participant_pending",
    });
    return;
  }

  setInviteCookie(res, result.challengeId, token);
  res.json(AcceptInviteResponse.parse({
    challengeId: result.challengeId,
    role: result.role,
    slotFilled: result.slotFilled,
    triRoleNowComplete: result.triRoleNowComplete,
  }));
});

export default router;
