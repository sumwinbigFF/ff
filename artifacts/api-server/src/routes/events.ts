import { Router, type IRouter } from "express";
import { db, pantryClicksTable, challengesTable } from "@workspace/db";
import { eq, sql } from "drizzle-orm";
import {
  RecordPantryClickBody,
  RecordPantryClickResponse,
} from "@workspace/api-zod";
import { canAccessChallenge, loadAccessibleChallenge } from "../lib/privateAccess";

const router: IRouter = Router();

// PDF#6 — Conversion-to-revenue tracking. Idempotent per (user, challenge)
// so the user can tap "Get Ingredients" as many times as they want without
// double-counting the funnel; we just bump click_count and lastClickAt.
router.post("/events/pantry-click", async (req, res): Promise<void> => {
  const body = RecordPantryClickBody.safeParse(req.body);
  if (!body.success) {
    res.status(400).json({ error: body.error.message });
    return;
  }

  // Validate the challenge actually exists and is accessible to this user.
  // Private feuds must not leak via event endpoints — without the
  // canAccessChallenge guard, a curious user could probe arena IDs and
  // (via the response) confirm the challenge exists, which is exactly
  // the leak the private-feud invariant is supposed to prevent.
  const c = await loadAccessibleChallenge(body.data.challengeId);
  if (!c) {
    res.status(404).json({ error: "Challenge not found" });
    return;
  }
  if (!canAccessChallenge(req, res, c)) {
    res.status(403).json({ error: "This is a private feud — invite required." });
    return;
  }

  const [sponsorRow] = await db
    .select({ sponsorName: challengesTable.sponsorName })
    .from(challengesTable)
    .where(eq(challengesTable.id, body.data.challengeId))
    .limit(1);

  const [row] = await db
    .insert(pantryClicksTable)
    .values({
      userId: req.userId,
      challengeId: body.data.challengeId,
      sponsorName: sponsorRow?.sponsorName ?? null,
    })
    .onConflictDoUpdate({
      target: [pantryClicksTable.userId, pantryClicksTable.challengeId],
      set: {
        clickCount: sql`${pantryClicksTable.clickCount} + 1`,
        lastClickAt: new Date(),
      },
    })
    .returning({
      clickCount: pantryClicksTable.clickCount,
      firstClickAt: pantryClicksTable.firstClickAt,
    });

  res.json(RecordPantryClickResponse.parse({
    ok: true,
    clickCount: row.clickCount,
    firstClickAt: row.firstClickAt,
  }));
});

export default router;
