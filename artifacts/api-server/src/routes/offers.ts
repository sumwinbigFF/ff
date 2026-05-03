import { Router, type IRouter } from "express";
import { db, offersTable, usersTable } from "@workspace/db";
import { and, eq, desc } from "drizzle-orm";
import {
  CreateOfferBody,
  UpdateOfferBody,
  UpdateOfferParams,
  DeleteOfferParams,
  ListOffersParams,
  ListOffersResponse,
} from "@workspace/api-zod";

const router: IRouter = Router();

// PDF#3 §4 — The "Offer Slab". A simple CMS-style module Master Architects
// use to monetize their leaderboard wins. Reads are public so any visitor
// to an Arena can see the founder's offers. Writes are gated by
// masterArchitect=true on the requester.

router.get("/architects/:userId/offers", async (req, res): Promise<void> => {
  const params = ListOffersParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }
  const rows = await db
    .select()
    .from(offersTable)
    .where(and(
      eq(offersTable.userId, params.data.userId),
      eq(offersTable.active, true),
    ))
    .orderBy(desc(offersTable.createdAt));
  res.json(ListOffersResponse.parse(rows));
});

import { requireClaimed } from "../middlewares/requireClaimed";
router.post("/offers", requireClaimed, async (req, res): Promise<void> => {
  const body = CreateOfferBody.safeParse(req.body);
  if (!body.success) {
    res.status(400).json({ error: body.error.message });
    return;
  }
  const [me] = await db
    .select({ masterArchitect: usersTable.masterArchitect })
    .from(usersTable)
    .where(eq(usersTable.id, req.userId))
    .limit(1);
  if (!me?.masterArchitect) {
    res.status(403).json({
      error: "Hosted Menu unlocks at Master Architect tier (5 referrals).",
    });
    return;
  }
  const [created] = await db
    .insert(offersTable)
    .values({
      userId: req.userId,
      title: body.data.title,
      description: body.data.description ?? "",
      priceLabel: body.data.priceLabel ?? "",
      actionUrl: body.data.actionUrl,
      kind: body.data.kind ?? "digital",
      active: true,
    })
    .returning();
  res.status(201).json(created);
});

router.patch("/offers/:id", async (req, res): Promise<void> => {
  const params = UpdateOfferParams.safeParse({ id: Number(req.params.id) });
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }
  const body = UpdateOfferBody.safeParse(req.body ?? {});
  if (!body.success) {
    res.status(400).json({ error: body.error.message });
    return;
  }
  // PDF#3 §4 — Hosted Menu writes (POST/PATCH/DELETE) all require Master
  // Architect tier in addition to ownership, so revoking master tier
  // immediately freezes the menu (existing rows stay readable, no further
  // edits/deletes). Ownership is checked second to keep IDOR errors
  // distinguishable from authz errors.
  const [me] = await db
    .select({ masterArchitect: usersTable.masterArchitect })
    .from(usersTable)
    .where(eq(usersTable.id, req.userId))
    .limit(1);
  if (!me?.masterArchitect) {
    res.status(403).json({
      error: "Hosted Menu edits require Master Architect tier (5 referrals).",
    });
    return;
  }
  const [existing] = await db
    .select()
    .from(offersTable)
    .where(eq(offersTable.id, params.data.id))
    .limit(1);
  if (!existing) {
    res.status(404).json({ error: "Offer not found" });
    return;
  }
  if (existing.userId !== req.userId) {
    res.status(403).json({ error: "Not your offer" });
    return;
  }
  const [updated] = await db
    .update(offersTable)
    .set({
      ...(body.data.title !== undefined && { title: body.data.title }),
      ...(body.data.description !== undefined && { description: body.data.description }),
      ...(body.data.priceLabel !== undefined && { priceLabel: body.data.priceLabel }),
      ...(body.data.actionUrl !== undefined && { actionUrl: body.data.actionUrl }),
      ...(body.data.kind !== undefined && { kind: body.data.kind }),
      ...(body.data.active !== undefined && { active: body.data.active }),
    })
    .where(eq(offersTable.id, params.data.id))
    .returning();
  res.json(updated);
});

router.delete("/offers/:id", requireClaimed, async (req, res): Promise<void> => {
  const params = DeleteOfferParams.safeParse({ id: Number(req.params.id) });
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }
  const [me] = await db
    .select({ masterArchitect: usersTable.masterArchitect })
    .from(usersTable)
    .where(eq(usersTable.id, req.userId))
    .limit(1);
  if (!me?.masterArchitect) {
    res.status(403).json({
      error: "Hosted Menu edits require Master Architect tier (5 referrals).",
    });
    return;
  }
  const [existing] = await db
    .select()
    .from(offersTable)
    .where(eq(offersTable.id, params.data.id))
    .limit(1);
  if (!existing) {
    res.status(404).json({ error: "Offer not found" });
    return;
  }
  if (existing.userId !== req.userId) {
    res.status(403).json({ error: "Not your offer" });
    return;
  }
  await db.delete(offersTable).where(eq(offersTable.id, params.data.id));
  res.status(204).send();
});

export default router;
