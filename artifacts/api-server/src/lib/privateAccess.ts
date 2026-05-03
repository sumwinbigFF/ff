import type { Request, Response } from "express";
import { db, challengesTable } from "@workspace/db";
import { eq } from "drizzle-orm";

export type Role = "founder" | "partner" | "judge" | "judge_b";

export type AccessibleChallenge = {
  id: number;
  visibility: string;
  inviteToken: string | null;
  founderId: string | null;
  partnerId: string | null;
  judgeId: string | null;
  judgeBId: string | null;
  triRoleCompleteAt: Date | null;
};

const COOKIE_MAX_AGE = 1000 * 60 * 60 * 24 * 365;

export function inviteCookieName(challengeId: number): string {
  return `ff_invite_${challengeId}`;
}

export function setInviteCookie(res: Response, challengeId: number, token: string): void {
  res.cookie(inviteCookieName(challengeId), token, {
    maxAge: COOKIE_MAX_AGE,
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
  });
}

/** Returns the requester's Tri-Role slot on this challenge (or null). */
export function getMyRole(c: Pick<AccessibleChallenge, "founderId" | "partnerId" | "judgeId" | "judgeBId">, userId: string | undefined): Role | null {
  if (!userId) return null;
  if (c.founderId && c.founderId === userId) return "founder";
  if (c.partnerId && c.partnerId === userId) return "partner";
  if (c.judgeId && c.judgeId === userId) return "judge";
  if (c.judgeBId && c.judgeBId === userId) return "judge_b";
  return null;
}

/**
 * Returns true if the current request can access the challenge.
 *
 * Holders of any Tri-Role slot (founder/partner/judge) are always allowed,
 * even on private feuds — that's the whole point of being on the team.
 *
 * Public feuds are otherwise open. Private feuds additionally require either
 * a matching `ff_invite_<id>` cookie OR a `?inviteToken=` query param (which
 * sets the cookie as a side effect so subsequent requests pass without it).
 */
export function canAccessChallenge(
  req: Request,
  res: Response,
  c: AccessibleChallenge,
): boolean {
  // Tri-Role members always pass — even on private feuds and even before
  // the Tri-Role completes (founders need to see their own pending arena).
  if (getMyRole(c, req.userId)) return true;
  // A holder of a valid invite-cookie / ?inviteToken= can also pre-claim
  // access (e.g. someone who clicked the share link without a role tag).
  // Check this BEFORE the pending gate so cookie holders can still see the
  // Team View and pick a role.
  let hasInvite = false;
  if (c.inviteToken) {
    const cookieToken = req.cookies?.[inviteCookieName(c.id)];
    if (cookieToken === c.inviteToken) {
      hasInvite = true;
    } else {
      const q = (req.query as Record<string, unknown> | undefined)?.inviteToken;
      if (typeof q === "string" && q === c.inviteToken) {
        setInviteCookie(res, c.id, q);
        hasInvite = true;
      }
    }
  }
  if (hasInvite) return true;
  // Pending arenas are participant-only. Hide them from drive-by GET /:id
  // even when visibility='public' so non-participants can't discover them
  // via direct ID enumeration before the Tri-Role activates.
  if (!c.triRoleCompleteAt) return false;
  if (c.visibility !== "private") return true;
  return false;
}

export async function loadAccessibleChallenge(
  challengeId: number,
): Promise<AccessibleChallenge | null> {
  const [row] = await db
    .select({
      id: challengesTable.id,
      visibility: challengesTable.visibility,
      inviteToken: challengesTable.inviteToken,
      founderId: challengesTable.founderId,
      partnerId: challengesTable.partnerId,
      judgeId: challengesTable.judgeId,
      judgeBId: challengesTable.judgeBId,
      triRoleCompleteAt: challengesTable.triRoleCompleteAt,
    })
    .from(challengesTable)
    .where(eq(challengesTable.id, challengeId))
    .limit(1);
  return row ?? null;
}
