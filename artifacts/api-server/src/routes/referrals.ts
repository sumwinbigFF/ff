import { Router, type IRouter } from "express";
import { db, referralsTable, usersTable, challengesTable } from "@workspace/db";
import { eq, desc, sql } from "drizzle-orm";
import { GetMyReferralsResponse } from "@workspace/api-zod";
import { nextTierGap } from "../lib/referrals";

const router: IRouter = Router();

// PDF#3 §3 — "Architect Dashboard" data. Returns the requester's referral
// tree as a flat list (each row joined to the referee's display name +
// per-referee performance) plus aggregate tier state. The frontend draws
// the impact graph and the tier-progress bar directly from this payload.
router.get("/referrals/me", async (req, res): Promise<void> => {
  const items = await db
    .select({
      id: referralsTable.id,
      arenaId: referralsTable.arenaId,
      source: referralsTable.source,
      status: referralsTable.status,
      createdAt: referralsTable.createdAt,
      referredUserId: referralsTable.referredUserId,
      referredDisplayName: usersTable.displayName,
      refereePoints: usersTable.points,
      refereeSubmissionCount: usersTable.submissionCount,
      refereeWinCount: usersTable.winCount,
      arenaTitle: challengesTable.title,
    })
    .from(referralsTable)
    .leftJoin(usersTable, eq(usersTable.id, referralsTable.referredUserId))
    .leftJoin(challengesTable, eq(challengesTable.id, referralsTable.arenaId))
    .where(eq(referralsTable.referrerUserId, req.userId))
    .orderBy(desc(referralsTable.createdAt));

  const [me] = await db
    .select({
      referralCount: usersTable.referralCount,
      proUntil: usersTable.proUntil, eliteUntil: usersTable.eliteUntil,
      proCreditsCents: usersTable.proCreditsCents,
      masterArchitect: usersTable.masterArchitect,
    })
    .from(usersTable)
    .where(eq(usersTable.id, req.userId))
    .limit(1);

  // Defensive: if the user row was deleted mid-request, return zeros rather
  // than 500.
  const converted = me?.referralCount ?? items.length;
  const tierState = nextTierGap(converted);

  res.json(
    GetMyReferralsResponse.parse({
      items: items.map((r) => ({
        id: r.id,
        arenaId: r.arenaId,
        arenaTitle: r.arenaTitle,
        source: r.source,
        status: r.status,
        createdAt: r.createdAt,
        referredUserId: r.referredUserId,
        referredDisplayName: r.referredDisplayName ?? "(deleted)",
        refereePoints: r.refereePoints ?? 0,
        refereeSubmissionCount: r.refereeSubmissionCount ?? 0,
        refereeWinCount: r.refereeWinCount ?? 0,
      })),
      totals: {
        converted,
        nextTier: tierState.nextTier,
        nextTierRemaining: tierState.remaining,
        proUntil: me?.proUntil ?? null,
        proCreditsCents: me?.proCreditsCents ?? 0,
        masterArchitect: me?.masterArchitect ?? false,
      },
    }),
  );
});

// Run the same lightweight count for any architect — used by the
// frontend's smart-CTA on the Arena page (peek at the founder's tier
// without exposing their full referral list).
router.get("/architects/:userId/summary", async (req, res): Promise<void> => {
  const id = String(req.params.userId);
  const [u] = await db
    .select({
      displayName: usersTable.displayName,
      referralCount: usersTable.referralCount,
      masterArchitect: usersTable.masterArchitect,
      proArchitect: usersTable.proArchitect,
    })
    .from(usersTable)
    .where(eq(usersTable.id, id))
    .limit(1);
  if (!u) {
    res.status(404).json({ error: "Architect not found" });
    return;
  }
  const [{ active }] = await db
    .select({ active: sql<number>`count(*)::int` })
    .from(challengesTable)
    .where(eq(challengesTable.founderId, id));
  res.json({
    userId: id,
    displayName: u.displayName,
    referralCount: u.referralCount,
    masterArchitect: u.masterArchitect,
    proArchitect: u.proArchitect,
    arenasFounded: Number(active) || 0,
  });
});

export default router;
