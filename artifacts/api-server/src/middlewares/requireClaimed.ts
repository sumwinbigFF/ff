import type { Request, Response, NextFunction } from "express";
import { getAuth } from "@clerk/express";

// PDF#6 — Server-side enforcement of the claim gate. Anonymous (ff_uid-only)
// callers can read freely, but every points-awarding or identity-mutating
// route must go through here. We check Clerk session presence directly
// (sessionMiddleware already pivoted req.userId onto the canonical claimed
// row when a Clerk session exists), so a 200 here means "this action is
// attributable to a real Clerk identity, not a throwaway cookie".
export function requireClaimed(
  req: Request,
  res: Response,
  next: NextFunction,
): void {
  let clerkUserId: string | null = null;
  try {
    clerkUserId = getAuth(req)?.userId ?? null;
  } catch {
    clerkUserId = null;
  }
  if (!clerkUserId) {
    res.status(401).json({
      error: "Sign in to do that.",
      code: "claim_required",
    });
    return;
  }
  next();
}
