import { Router, type IRouter } from "express";
import {
  db,
  expertBlurbsTable,
  expertBlurbVotesTable,
  usersTable,
  challengesTable,
} from "@workspace/db";
import { eq, and, desc, sql, inArray } from "drizzle-orm";
import {
  ListBlurbsParams,
  ListBlurbsResponse,
  CreateBlurbParams,
  CreateBlurbBody,
  VoteBlurbParams,
  VoteBlurbResponse,
  UnvoteBlurbParams,
} from "@workspace/api-zod";

// Create / Unvote responses share the same Blurb schema as Vote — the
// codegen only emits VoteBlurbResponse for it, so we reuse that name.
const BlurbResponse = VoteBlurbResponse;
import { canAccessChallenge, loadAccessibleChallenge } from "../lib/privateAccess";
import { moderateText } from "../lib/moderation";
import { isElite, voteWeightFor } from "../lib/elite";

const router: IRouter = Router();

// PDF#4 §2 — 7-word community wisdom cap. Counted on whitespace splits so
// "low-carb omelette" counts as 1 (hyphens don't split). Trim then split.
function wordCount(s: string): number {
  return s.trim().split(/\s+/).filter(Boolean).length;
}

const MAX_WORDS = 7;

async function loadBlurbWithChallenge(blurbId: number) {
  const [row] = await db
    .select({
      blurb: expertBlurbsTable,
      challenge: challengesTable,
    })
    .from(expertBlurbsTable)
    .innerJoin(challengesTable, eq(challengesTable.id, expertBlurbsTable.challengeId))
    .where(eq(expertBlurbsTable.id, blurbId))
    .limit(1);
  return row ?? null;
}

async function fetchBlurbsForResponse(
  challengeId: number,
  requesterUserId: string,
): Promise<typeof ListBlurbsResponse._type> {
  const blurbs = await db
    .select({
      id: expertBlurbsTable.id,
      challengeId: expertBlurbsTable.challengeId,
      authorUserId: expertBlurbsTable.authorUserId,
      authorDisplayName: usersTable.displayName,
      body: expertBlurbsTable.body,
      voteCount: expertBlurbsTable.voteCount,
      createdAt: expertBlurbsTable.createdAt,
    })
    .from(expertBlurbsTable)
    .innerJoin(usersTable, eq(usersTable.id, expertBlurbsTable.authorUserId))
    .where(eq(expertBlurbsTable.challengeId, challengeId))
    // Tie-break by createdAt asc so the earliest blurb wins ties
    // (rewards being first to a good observation).
    .orderBy(desc(expertBlurbsTable.voteCount), expertBlurbsTable.createdAt);

  // One round-trip for "did *I* vote" so we can render the toggle state.
  const ids = blurbs.map((b) => b.id);
  const myVotes = ids.length
    ? await db
        .select({ blurbId: expertBlurbVotesTable.blurbId, weight: expertBlurbVotesTable.weight })
        .from(expertBlurbVotesTable)
        .where(and(
          inArray(expertBlurbVotesTable.blurbId, ids),
          eq(expertBlurbVotesTable.voterUserId, requesterUserId),
        ))
    : [];
  const weightByBlurb = new Map<number, number>();
  for (const v of myVotes) weightByBlurb.set(v.blurbId, v.weight);

  return ListBlurbsResponse.parse({
    items: blurbs.map((b) => {
      const w = weightByBlurb.get(b.id) ?? 0;
      return {
        id: b.id,
        challengeId: b.challengeId,
        authorUserId: b.authorUserId,
        authorDisplayName: b.authorDisplayName,
        body: b.body,
        voteCount: b.voteCount,
        hasVoted: w > 0,
        myWeight: w,
        createdAt: b.createdAt,
      };
    }),
  });
}

async function buildSingleBlurbResponse(blurbId: number, requesterUserId: string) {
  const [b] = await db
    .select({
      id: expertBlurbsTable.id,
      challengeId: expertBlurbsTable.challengeId,
      authorUserId: expertBlurbsTable.authorUserId,
      authorDisplayName: usersTable.displayName,
      body: expertBlurbsTable.body,
      voteCount: expertBlurbsTable.voteCount,
      createdAt: expertBlurbsTable.createdAt,
    })
    .from(expertBlurbsTable)
    .innerJoin(usersTable, eq(usersTable.id, expertBlurbsTable.authorUserId))
    .where(eq(expertBlurbsTable.id, blurbId))
    .limit(1);
  if (!b) return null;
  const [mine] = await db
    .select({ weight: expertBlurbVotesTable.weight })
    .from(expertBlurbVotesTable)
    .where(and(
      eq(expertBlurbVotesTable.blurbId, blurbId),
      eq(expertBlurbVotesTable.voterUserId, requesterUserId),
    ))
    .limit(1);
  const w = mine?.weight ?? 0;
  return {
    id: b.id,
    challengeId: b.challengeId,
    authorUserId: b.authorUserId,
    authorDisplayName: b.authorDisplayName,
    body: b.body,
    voteCount: b.voteCount,
    hasVoted: w > 0,
    myWeight: w,
    createdAt: b.createdAt,
  };
}

router.get("/challenges/:id/blurbs", async (req, res): Promise<void> => {
  const params = ListBlurbsParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }
  const c = await loadAccessibleChallenge(params.data.id);
  if (!c) {
    res.status(404).json({ error: "Challenge not found" });
    return;
  }
  if (!canAccessChallenge(req, res, c)) {
    res.status(403).json({ error: "This is a private feud — invite required." });
    return;
  }
  const data = await fetchBlurbsForResponse(params.data.id, req.userId);
  res.json(data);
});

import { requireClaimed } from "../middlewares/requireClaimed";
router.post("/challenges/:id/blurbs", requireClaimed, async (req, res): Promise<void> => {
  const params = CreateBlurbParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }
  const body = CreateBlurbBody.safeParse(req.body);
  if (!body.success) {
    res.status(400).json({ error: body.error.message });
    return;
  }
  const text = body.data.body.trim();
  if (wordCount(text) > MAX_WORDS) {
    res.status(400).json({ error: `Blurbs are capped at ${MAX_WORDS} words.` });
    return;
  }
  const c = await loadAccessibleChallenge(params.data.id);
  if (!c) {
    res.status(404).json({ error: "Challenge not found" });
    return;
  }
  if (!canAccessChallenge(req, res, c)) {
    res.status(403).json({ error: "This is a private feud — invite required." });
    return;
  }

  const mod = await moderateText(text, "blurb");
  if (!mod.ok) {
    res.status(400).json({ error: `Blocked by moderation: ${mod.reason}` });
    return;
  }

  try {
    const [inserted] = await db
      .insert(expertBlurbsTable)
      .values({
        challengeId: params.data.id,
        authorUserId: req.userId,
        body: text,
      })
      .returning();
    const payload = await buildSingleBlurbResponse(inserted.id, req.userId);
    res.status(201).json(BlurbResponse.parse(payload));
  } catch (err) {
    // Unique index violation — author already blurbed this arena.
    res.status(400).json({ error: "You've already added a blurb to this arena." });
    return;
  }
});

async function recountBlurb(tx: Parameters<Parameters<typeof db.transaction>[0]>[0], blurbId: number) {
  // Atomic: recompute SUM(weight) and write it in a single UPDATE so two
  // concurrent vote/unvote transactions can't last-write a stale total.
  // The subquery is evaluated under the same row lock the UPDATE acquires
  // on expert_blurbs(id), so no read-then-write race window exists.
  await tx.execute(sql`
    UPDATE expert_blurbs
    SET vote_count = COALESCE((
      SELECT SUM(weight) FROM expert_blurb_votes
      WHERE blurb_id = ${blurbId}
    ), 0)::int
    WHERE id = ${blurbId}
  `);
}

router.post("/blurbs/:id/vote", requireClaimed, async (req, res): Promise<void> => {
  const params = VoteBlurbParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }
  const row = await loadBlurbWithChallenge(params.data.id);
  if (!row) {
    res.status(404).json({ error: "Blurb not found" });
    return;
  }
  if (!canAccessChallenge(req, res, {
    id: row.challenge.id,
    visibility: row.challenge.visibility,
    inviteToken: row.challenge.inviteToken,
    founderId: row.challenge.founderId,
    partnerId: row.challenge.partnerId,
    judgeId: row.challenge.judgeId,
    judgeBId: row.challenge.judgeBId,
    triRoleCompleteAt: row.challenge.triRoleCompleteAt,
  })) {
    res.status(403).json({ error: "This is a private feud — invite required." });
    return;
  }

  const [voter] = await db
    .select({ proArchitect: usersTable.proArchitect, proUntil: usersTable.proUntil, eliteUntil: usersTable.eliteUntil, masterArchitect: usersTable.masterArchitect })
    .from(usersTable)
    .where(eq(usersTable.id, req.userId))
    .limit(1);
  const weight = voteWeightFor(voter ?? null);

  await db.transaction(async (tx) => {
    await tx
      .insert(expertBlurbVotesTable)
      .values({ blurbId: params.data.id, voterUserId: req.userId, weight })
      .onConflictDoUpdate({
        target: [expertBlurbVotesTable.blurbId, expertBlurbVotesTable.voterUserId],
        // Re-stamp weight in case the voter's Elite status changed since
        // their last vote — we always reflect "current" weight on re-vote.
        set: { weight },
      });
    await recountBlurb(tx, params.data.id);
  });

  const payload = await buildSingleBlurbResponse(params.data.id, req.userId);
  res.json(BlurbResponse.parse(payload));
});

router.delete("/blurbs/:id/vote", requireClaimed, async (req, res): Promise<void> => {
  const params = UnvoteBlurbParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }
  const row = await loadBlurbWithChallenge(params.data.id);
  if (!row) {
    res.status(404).json({ error: "Blurb not found" });
    return;
  }
  // PDF#4 §2 — same private-feud gate as POST/GET, otherwise probing
  // blurb IDs would leak the body of private-arena blurbs via the
  // unvote response payload.
  if (!canAccessChallenge(req, res, {
    id: row.challenge.id,
    visibility: row.challenge.visibility,
    inviteToken: row.challenge.inviteToken,
    founderId: row.challenge.founderId,
    partnerId: row.challenge.partnerId,
    judgeId: row.challenge.judgeId,
    judgeBId: row.challenge.judgeBId,
    triRoleCompleteAt: row.challenge.triRoleCompleteAt,
  })) {
    res.status(403).json({ error: "This is a private feud — invite required." });
    return;
  }

  await db.transaction(async (tx) => {
    await tx
      .delete(expertBlurbVotesTable)
      .where(and(
        eq(expertBlurbVotesTable.blurbId, params.data.id),
        eq(expertBlurbVotesTable.voterUserId, req.userId),
      ));
    await recountBlurb(tx, params.data.id);
  });

  const payload = await buildSingleBlurbResponse(params.data.id, req.userId);
  res.json(BlurbResponse.parse(payload));
});

export default router;
