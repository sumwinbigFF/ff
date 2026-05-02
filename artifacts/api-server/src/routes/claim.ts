import { Router, type IRouter } from "express";
import { getAuth } from "@clerk/express";
import { db, usersTable } from "@workspace/db";
import { eq, sql } from "drizzle-orm";
import { logger } from "../lib/logger";

// PDF#6 — Account claim. The guest ff_uid cookie keeps all the user's
// existing points/submissions/votes; once they sign in via Clerk we
// stamp clerk_user_id onto the existing row so future Clerk-authenticated
// requests resolve back to it. Idempotent — safe to call repeatedly.
const router: IRouter = Router();

router.post("/users/claim", async (req, res): Promise<void> => {
  const auth = getAuth(req);
  const clerkUserId = auth?.userId;
  if (!clerkUserId) {
    res.status(401).json({ error: "Sign in first." });
    return;
  }

  // Is this Clerk identity already linked to a different ff_uid? If so,
  // surface that row so the client can switch its cookie to the prior
  // identity (avoids forking the user's history across two anon ids).
  const [existing] = await db
    .select({ id: usersTable.id })
    .from(usersTable)
    .where(eq(usersTable.clerkUserId, clerkUserId))
    .limit(1);

  if (existing && existing.id !== req.userId) {
    res.json({ linkedUserId: existing.id, alreadyClaimed: true });
    return;
  }

  if (existing && existing.id === req.userId) {
    res.json({ linkedUserId: existing.id, alreadyClaimed: true });
    return;
  }

  await db
    .update(usersTable)
    .set({ clerkUserId, claimedAt: sql`NOW()` })
    .where(eq(usersTable.id, req.userId));

  logger.info({ ffUid: req.userId, clerkUserId }, "user claimed");
  res.json({ linkedUserId: req.userId, alreadyClaimed: false });
});

export default router;
