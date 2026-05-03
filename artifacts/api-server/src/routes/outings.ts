import { Router, type IRouter } from "express";
import { CreateOutingBody } from "@workspace/api-zod";
import {
  db,
  outingsTable,
  outingAttendeesTable,
  usersTable,
} from "@workspace/db";
import { eq, sql, and, inArray, gte } from "drizzle-orm";
import { isElite } from "../lib/elite";
import { requireClaimed } from "../middlewares/requireClaimed";

const router: IRouter = Router();

// Outings & Community spec §2 — list upcoming + recently-started outings.
// Past events fall off the list after 7 days so the page stays fresh.
router.get("/outings", async (req, res): Promise<void> => {
  const sevenDaysAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
  const rows = await db
    .select({
      o: outingsTable,
      hostName: usersTable.displayName,
      attendeeCount: sql<number>`(
        SELECT COUNT(*)::int FROM ${outingAttendeesTable}
        WHERE ${outingAttendeesTable.outingId} = ${outingsTable.id}
      )`,
    })
    .from(outingsTable)
    .innerJoin(usersTable, eq(usersTable.id, outingsTable.hostUserId))
    .where(and(
      eq(outingsTable.visibility, "public"),
      gte(outingsTable.startsAt, sevenDaysAgo),
    ))
    .orderBy(outingsTable.startsAt)
    .limit(50);

  // Bulk-fetch caller's RSVPs once instead of N queries.
  const myRsvps = req.userId
    ? await db
        .select({ outingId: outingAttendeesTable.outingId })
        .from(outingAttendeesTable)
        .where(and(
          eq(outingAttendeesTable.userId, req.userId),
          inArray(outingAttendeesTable.outingId, rows.map((r) => r.o.id)),
        ))
    : [];
  const attendingSet = new Set(myRsvps.map((r) => r.outingId));

  res.json({
    items: rows.map((r) => ({
      id: r.o.id,
      title: r.o.title,
      description: r.o.description,
      kind: r.o.kind,
      location: r.o.location,
      startsAt: r.o.startsAt,
      endsAt: r.o.endsAt,
      hostUserId: r.o.hostUserId,
      hostDisplayName: r.hostName,
      linkedChallengeId: r.o.linkedChallengeId,
      coverImage: r.o.coverImage,
      visibility: r.o.visibility,
      capacity: r.o.capacity,
      status: r.o.status,
      attendeeCount: Number(r.attendeeCount) || 0,
      isAttending: attendingSet.has(r.o.id),
      createdAt: r.o.createdAt,
    })),
  });
});

router.get("/outings/:id", async (req, res): Promise<void> => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id)) {
    res.status(400).json({ error: "Invalid outing id" });
    return;
  }
  const [row] = await db
    .select({
      o: outingsTable,
      hostName: usersTable.displayName,
    })
    .from(outingsTable)
    .innerJoin(usersTable, eq(usersTable.id, outingsTable.hostUserId))
    .where(eq(outingsTable.id, id))
    .limit(1);
  if (!row) {
    res.status(404).json({ error: "Outing not found" });
    return;
  }

  // Private outings (MVP) are visible only to the host until an invitation
  // system lands. Hide existence with 404 instead of 403 to avoid leaking
  // that the id exists.
  if (row.o.visibility === "private" && row.o.hostUserId !== req.userId) {
    res.status(404).json({ error: "Outing not found" });
    return;
  }

  const attendees = await db
    .select({
      userId: outingAttendeesTable.userId,
      joinedAt: outingAttendeesTable.joinedAt,
      displayName: usersTable.displayName,
    })
    .from(outingAttendeesTable)
    .innerJoin(usersTable, eq(usersTable.id, outingAttendeesTable.userId))
    .where(eq(outingAttendeesTable.outingId, id))
    .orderBy(outingAttendeesTable.joinedAt);

  const isAttending = !!req.userId && attendees.some((a) => a.userId === req.userId);

  res.json({
    id: row.o.id,
    title: row.o.title,
    description: row.o.description,
    kind: row.o.kind,
    location: row.o.location,
    startsAt: row.o.startsAt,
    endsAt: row.o.endsAt,
    hostUserId: row.o.hostUserId,
    hostDisplayName: row.hostName,
    linkedChallengeId: row.o.linkedChallengeId,
    coverImage: row.o.coverImage,
    visibility: row.o.visibility,
    capacity: row.o.capacity,
    status: row.o.status,
    attendeeCount: attendees.length,
    isAttending,
    createdAt: row.o.createdAt,
    attendees: attendees.map((a) => ({
      userId: a.userId,
      displayName: a.displayName,
      joinedAt: a.joinedAt,
    })),
  });
});

// Hosting outings is a Pro perk — keeps the calendar curated and gives
// Pro/Elite a tangible "host community events" benefit.
router.post("/outings", requireClaimed, async (req, res): Promise<void> => {
  const parsed = CreateOutingBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid outing payload" });
    return;
  }
  const [me] = await db
    .select({
      proArchitect: usersTable.proArchitect,
      proUntil: usersTable.proUntil,
      eliteUntil: usersTable.eliteUntil,
      masterArchitect: usersTable.masterArchitect,
    })
    .from(usersTable)
    .where(eq(usersTable.id, req.userId))
    .limit(1);
  if (!me || !isElite(me)) {
    res.status(402).json({
      error: "Hosting outings is a Pro perk. Upgrade to schedule cooking events.",
      upgradePrompt: "elite",
    });
    return;
  }

  const startsAt = new Date(parsed.data.startsAt);
  if (Number.isNaN(startsAt.getTime())) {
    res.status(400).json({ error: "Invalid startsAt" });
    return;
  }
  const endsAt = parsed.data.endsAt ? new Date(parsed.data.endsAt) : null;

  const [created] = await db
    .insert(outingsTable)
    .values({
      title: parsed.data.title,
      description: parsed.data.description ?? "",
      kind: parsed.data.kind,
      location: parsed.data.location ?? null,
      startsAt,
      endsAt,
      hostUserId: req.userId,
      linkedChallengeId: parsed.data.linkedChallengeId ?? null,
      capacity: parsed.data.capacity ?? null,
      visibility: parsed.data.visibility ?? "public",
    })
    .returning();

  // Auto-RSVP the host so the attendee count starts at 1 and the host
  // shows up in the attendee list immediately.
  await db
    .insert(outingAttendeesTable)
    .values({ outingId: created.id, userId: req.userId })
    .onConflictDoNothing();

  res.status(201).json({
    id: created.id,
    title: created.title,
    description: created.description,
    kind: created.kind,
    location: created.location,
    startsAt: created.startsAt,
    endsAt: created.endsAt,
    hostUserId: created.hostUserId,
    hostDisplayName: (await db
      .select({ name: usersTable.displayName })
      .from(usersTable)
      .where(eq(usersTable.id, created.hostUserId))
      .limit(1))[0]?.name ?? "",
    linkedChallengeId: created.linkedChallengeId,
    coverImage: created.coverImage,
    visibility: created.visibility,
    capacity: created.capacity,
    status: created.status,
    attendeeCount: 1,
    isAttending: true,
    createdAt: created.createdAt,
  });
});

router.post("/outings/:id/join", requireClaimed, async (req, res): Promise<void> => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id)) {
    res.status(400).json({ error: "Invalid outing id" });
    return;
  }
  const [outing] = await db
    .select({
      id: outingsTable.id,
      capacity: outingsTable.capacity,
      visibility: outingsTable.visibility,
      hostUserId: outingsTable.hostUserId,
    })
    .from(outingsTable)
    .where(eq(outingsTable.id, id))
    .limit(1);
  if (!outing) {
    res.status(404).json({ error: "Outing not found" });
    return;
  }
  // Private outings: only the host can RSVP until invites land. Mirror
  // the GET 404 behavior to avoid leaking existence.
  if (outing.visibility === "private" && outing.hostUserId !== req.userId) {
    res.status(404).json({ error: "Outing not found" });
    return;
  }
  if (outing.capacity != null) {
    const [{ count }] = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(outingAttendeesTable)
      .where(eq(outingAttendeesTable.outingId, id));
    if (Number(count) >= outing.capacity) {
      res.status(409).json({ error: "Outing is full." });
      return;
    }
  }
  await db
    .insert(outingAttendeesTable)
    .values({ outingId: id, userId: req.userId })
    .onConflictDoNothing();
  const [{ count }] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(outingAttendeesTable)
    .where(eq(outingAttendeesTable.outingId, id));
  res.json({ outingId: id, isAttending: true, attendeeCount: Number(count) || 0 });
});

router.post("/outings/:id/leave", requireClaimed, async (req, res): Promise<void> => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id)) {
    res.status(400).json({ error: "Invalid outing id" });
    return;
  }
  await db
    .delete(outingAttendeesTable)
    .where(and(
      eq(outingAttendeesTable.outingId, id),
      eq(outingAttendeesTable.userId, req.userId),
    ));
  const [{ count }] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(outingAttendeesTable)
    .where(eq(outingAttendeesTable.outingId, id));
  res.json({ outingId: id, isAttending: false, attendeeCount: Number(count) || 0 });
});

export default router;
