import type { Request, Response } from "express";
import { db, challengesTable } from "@workspace/db";
import { eq } from "drizzle-orm";

export type AccessibleChallenge = {
  id: number;
  visibility: string;
  inviteToken: string | null;
  creatorUserId: string | null;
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

/**
 * Returns true if the current request can access the challenge.
 * Public feuds: always true. Private: creator OR holds matching invite cookie.
 * Optionally consumes a `?inviteToken=` query param: if it matches, sets the
 * invite cookie as a side effect so subsequent requests pass without it.
 */
export function canAccessChallenge(
  req: Request,
  res: Response,
  c: AccessibleChallenge,
): boolean {
  if (c.visibility !== "private") return true;
  if (c.creatorUserId && c.creatorUserId === req.userId) return true;
  const name = inviteCookieName(c.id);
  const cookieToken = req.cookies?.[name];
  if (c.inviteToken && cookieToken === c.inviteToken) return true;
  const q = (req.query as Record<string, unknown> | undefined)?.inviteToken;
  if (typeof q === "string" && c.inviteToken && q === c.inviteToken) {
    setInviteCookie(res, c.id, q);
    return true;
  }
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
      creatorUserId: challengesTable.creatorUserId,
    })
    .from(challengesTable)
    .where(eq(challengesTable.id, challengeId))
    .limit(1);
  return row ?? null;
}
