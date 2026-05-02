import { Router, type IRouter } from "express";
import { db, challengesTable } from "@workspace/db";
import { eq } from "drizzle-orm";
import { AcceptInviteResponse } from "@workspace/api-zod";
import { setInviteCookie } from "../lib/privateAccess";

const router: IRouter = Router();

router.post("/invites/:token/accept", async (req, res): Promise<void> => {
  const token = req.params.token;
  if (!token || typeof token !== "string" || token.length > 200) {
    res.status(400).json({ error: "Invalid invite token" });
    return;
  }
  const [row] = await db
    .select({ id: challengesTable.id })
    .from(challengesTable)
    .where(eq(challengesTable.inviteToken, token))
    .limit(1);
  if (!row) {
    res.status(404).json({ error: "Invite not found or expired" });
    return;
  }
  setInviteCookie(res, row.id, token);
  res.json(AcceptInviteResponse.parse({ challengeId: row.id }));
});

export default router;
