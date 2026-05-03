import { Router, type IRouter } from "express";
import { getAuth } from "@clerk/express";
import { db, usersTable } from "@workspace/db";
import { eq, sql } from "drizzle-orm";
import { logger } from "../lib/logger";

// PDF#6 — Account claim. The guest ff_uid cookie keeps all the user's
// existing points/submissions/votes; once they sign in via Clerk we
// stamp clerk_user_id onto the existing row so future Clerk-authenticated
// requests resolve back to it. Idempotent and atomic — race-safe via the
// users.clerk_user_id UNIQUE constraint.
const router: IRouter = Router();

router.post("/users/claim", async (req, res): Promise<void> => {
  const auth = getAuth(req);
  const clerkUserId = auth?.userId;
  if (!clerkUserId) {
    res.status(401).json({ error: "Sign in first." });
    return;
  }

  // Try to claim atomically. If the Clerk identity is already linked to a
  // *different* ff_uid (because the user previously signed in from another
  // device or browser), the UPDATE finds 0 rows; the next sessionMiddleware
  // tick will re-issue the cookie to the canonical row, so we just report
  // back what the canonical id is.
  let updated: { id: string }[] = [];
  try {
    updated = await db
      .update(usersTable)
      .set({ clerkUserId, claimedAt: sql`NOW()` })
      .where(
        sql`${usersTable.id} = ${req.userId} AND (${usersTable.clerkUserId} IS NULL OR ${usersTable.clerkUserId} = ${clerkUserId})`,
      )
      .returning({ id: usersTable.id });
  } catch (err) {
    // Unique-violation: this Clerk identity is already linked to another
    // ff_uid row. Fall through to lookup branch below.
    logger.info({ err, clerkUserId }, "claim unique violation, resolving canonical");
  }

  if (updated.length > 0) {
    logger.info({ ffUid: req.userId, clerkUserId }, "user claimed");
    res.json({ linkedUserId: updated[0].id, alreadyClaimed: false });
    return;
  }

  const [linked] = await db
    .select({ id: usersTable.id })
    .from(usersTable)
    .where(eq(usersTable.clerkUserId, clerkUserId))
    .limit(1);

  if (linked) {
    res.json({ linkedUserId: linked.id, alreadyClaimed: true });
    return;
  }

  res.status(409).json({ error: "Claim could not be completed." });
});

export default router;
