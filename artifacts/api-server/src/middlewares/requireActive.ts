import type { Request, Response, NextFunction } from "express";
import { db, usersTable } from "@workspace/db";
import { eq } from "drizzle-orm";

// Participant Registration §3 — gates write actions that require the user
// to be a full participant ("Ready to Fight"). Pending users (observers)
// can still vote and browse, so we let them through everything else. Must
// run AFTER requireClaimed so req.userId is guaranteed to map to a row.
export async function requireActive(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  const [row] = await db
    .select({ status: usersTable.participantStatus })
    .from(usersTable)
    .where(eq(usersTable.id, req.userId))
    .limit(1);
  if (!row) {
    res.status(401).json({ error: "Session expired.", code: "claim_required" });
    return;
  }
  if (row.status !== "active") {
    res.status(403).json({
      error:
        "You're observing for now. Toggle 'Ready to Fight' to start or join a battle.",
      code: "participant_pending",
    });
    return;
  }
  next();
}
