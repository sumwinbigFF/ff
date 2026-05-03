import type { PgTransaction } from "drizzle-orm/pg-core";
import { sql, eq } from "drizzle-orm";
import { referralsTable, usersTable } from "@workspace/db";

// PDF#3 §2 — Tiered Architect Rewards. Each tier crosses exactly once per
// integer threshold; we detect the crossing via the new referral count
// returned by the unique-index INSERT and flip the corresponding user
// reward fields atomically inside the same transaction. Because the
// (referrer_user_id, referred_user_id) pair is unique, the count can only
// move strictly upward by 1, so a tier can never be paid twice.
export const TIER_THRESHOLDS = {
  PRO_MONTH: 1,
  CREDIT_5: 3,
  MASTER_ARCHITECT: 5,
} as const;

const ONE_MONTH_MS = 30 * 24 * 60 * 60 * 1000;
const SIXTY_DAYS_MS = 60 * 24 * 60 * 60 * 1000;

export type ReferralOutcome = {
  inserted: boolean;
  referralCount: number;
  rewards: {
    proGranted: boolean;     // Tier 1 hit on this insert
    creditGranted: boolean;  // Tier 2 hit on this insert
    masterUnlocked: boolean; // Tier 3 hit on this insert
  };
};

/**
 * Insert a referral row (idempotent on the (referrer, referred) pair) and,
 * if the insert actually occurred, recompute the referrer's tier and apply
 * any newly-crossed reward.
 *
 * Must be called inside a transaction so the referral, the count update,
 * and the reward grant commit together.
 */
export async function recordReferral(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  tx: PgTransaction<any, any, any>,
  args: {
    referrerUserId: string;
    referredUserId: string;
    arenaId?: number | null;
    source?: "arena_invite" | "feed_share";
  },
): Promise<ReferralOutcome> {
  // Self-referral guard — also enforced by the table CHECK, but failing
  // fast here keeps a confusing CHECK violation out of the logs.
  if (args.referrerUserId === args.referredUserId) {
    return {
      inserted: false,
      referralCount: 0,
      rewards: { proGranted: false, creditGranted: false, masterUnlocked: false },
    };
  }

  // Race-safe tier crossing — we must lock the referrer row BEFORE we read
  // count() and write any reward, otherwise two concurrent inserts can both
  // observe the same pre-insert count and either pay the same threshold
  // twice or skip a threshold entirely. `SELECT ... FOR UPDATE` serialises
  // every concurrent referral conversion against the same referrer.
  await tx.execute(
    sql`SELECT id FROM ${usersTable} WHERE id = ${args.referrerUserId} FOR UPDATE`,
  );

  const inserted = await tx
    .insert(referralsTable)
    .values({
      referrerUserId: args.referrerUserId,
      referredUserId: args.referredUserId,
      arenaId: args.arenaId ?? null,
      source: args.source ?? "arena_invite",
      status: "converted",
    })
    .onConflictDoNothing({
      target: [referralsTable.referrerUserId, referralsTable.referredUserId],
    })
    .returning({ id: referralsTable.id });

  if (inserted.length === 0) {
    // Already had a referral row — read the current count and return
    // without paying anything new.
    const [{ count }] = await tx
      .select({ count: sql<number>`count(*)::int` })
      .from(referralsTable)
      .where(eq(referralsTable.referrerUserId, args.referrerUserId));
    return {
      inserted: false,
      referralCount: Number(count) || 0,
      rewards: { proGranted: false, creditGranted: false, masterUnlocked: false },
    };
  }

  // Re-count rather than denormalized increment so an ALTER/manual delete
  // can't desync the cached number from reality.
  const [{ count }] = await tx
    .select({ count: sql<number>`count(*)::int` })
    .from(referralsTable)
    .where(eq(referralsTable.referrerUserId, args.referrerUserId));
  const referralCount = Number(count) || 0;

  // Build a single conditional UPDATE so we touch the referrer row exactly
  // once. Each tier crosses at the precise integer count.
  const proGranted = referralCount === TIER_THRESHOLDS.PRO_MONTH;
  const creditGranted = referralCount === TIER_THRESHOLDS.CREDIT_5;
  const masterUnlocked = referralCount === TIER_THRESHOLDS.MASTER_ARCHITECT;

  const updates: Record<string, unknown> = { referralCount };
  if (proGranted) {
    // PDF#6 — Tier 1 referral reward is an Elite window, not Vibe+. We
    // write eliteUntil (NOT proUntil) so isElite() picks it up; otherwise
    // referred users would lose Top-100 + 5x vote-weight when the new
    // entitlement model rolled out. Extend from the later of (now, current
    // elite_until) so users already mid-Elite don't lose tail-end days.
    updates.eliteUntil = sql`GREATEST(COALESCE(${usersTable.eliteUntil}, NOW()), NOW()) + INTERVAL '30 days'`;
  }
  if (creditGranted) {
    updates.proCreditsCents = sql`${usersTable.proCreditsCents} + 500`;
  }
  if (masterUnlocked) {
    updates.masterArchitect = true;
    // Hosted-Menu unlock comes with 60 bonus Elite days.
    updates.eliteUntil = sql`GREATEST(COALESCE(${usersTable.eliteUntil}, NOW()), NOW()) + INTERVAL '60 days'`;
  }

  await tx
    .update(usersTable)
    .set(updates)
    .where(eq(usersTable.id, args.referrerUserId));

  return {
    inserted: true,
    referralCount,
    rewards: { proGranted, creditGranted, masterUnlocked },
  };
}

/** What's the next tier the user is climbing toward, and how many away? */
export function nextTierGap(referralCount: number): {
  nextTier: "pro_month" | "credit_5" | "master_architect" | null;
  remaining: number;
} {
  if (referralCount < TIER_THRESHOLDS.PRO_MONTH) {
    return { nextTier: "pro_month", remaining: TIER_THRESHOLDS.PRO_MONTH - referralCount };
  }
  if (referralCount < TIER_THRESHOLDS.CREDIT_5) {
    return { nextTier: "credit_5", remaining: TIER_THRESHOLDS.CREDIT_5 - referralCount };
  }
  if (referralCount < TIER_THRESHOLDS.MASTER_ARCHITECT) {
    return {
      nextTier: "master_architect",
      remaining: TIER_THRESHOLDS.MASTER_ARCHITECT - referralCount,
    };
  }
  return { nextTier: null, remaining: 0 };
}

void ONE_MONTH_MS;
void SIXTY_DAYS_MS;
