import type { Request, Response, NextFunction } from "express";
import { getAuth } from "@clerk/express";
import { db, usersTable } from "@workspace/db";
import { eq } from "drizzle-orm";

// Privileged-action gate: rejects unless the row identified by req.userId
// is actually owned by the current Clerk session. This prevents a stale
// ff_uid cookie (from a previously signed-in user) from authoring actions
// after a different Clerk user signs in.
export async function requireClaimed(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  let clerkUserId: string | null = null;
  try {
    clerkUserId = getAuth(req)?.userId ?? null;
  } catch {
    clerkUserId = null;
  }
  if (!clerkUserId) {
    res.status(401).json({ error: "Sign in to do that.", code: "claim_required" });
    return;
  }
  const [row] = await db
    .select({ clerkUserId: usersTable.clerkUserId })
    .from(usersTable)
    .where(eq(usersTable.id, req.userId))
    .limit(1);
  if (!row) {
    res.status(401).json({ error: "Session expired.", code: "claim_required" });
    return;
  }
  if (row.clerkUserId && row.clerkUserId !== clerkUserId) {
    res.status(409).json({ error: "Account mismatch — please refresh.", code: "claim_mismatch" });
    return;
  }
  if (!row.clerkUserId) {
    res.status(409).json({ error: "Account not linked yet — please retry.", code: "claim_pending" });
    return;
  }
  next();
}
