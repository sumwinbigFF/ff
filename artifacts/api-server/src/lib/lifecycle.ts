/**
 * FineFeud Battle Lifecycle (per spec PDF):
 *   Pending        — Tri-Role not yet complete; clock not running
 *   Prep & Cooking — 60h
 *   Voting         — 60h
 *   Outcome        — 24h
 *   Total          — 144h (~6 days) once the Tri-Role activates
 *
 * Phases are derived from a challenge's `startAt` and `endAt`. To stay
 * resilient against legacy or custom-duration challenges, the prep/vote
 * boundaries are computed as PROPORTIONS of the actual duration so any
 * challenge naturally splits into prep / voting / outcome.
 *
 * `triRoleCompleteAt` short-circuits the derivation: while it's NULL the
 * Arena is `pending` regardless of stored start/end timestamps. The accept-
 * invite handler resets `startAt`/`endAt` the moment the third role joins
 * so the standard prep/voting/outcome math works thereafter.
 */

export const PREP_HOURS = 60;
export const VOTE_HOURS = 60;
export const OUTCOME_HOURS = 24;
export const TOTAL_HOURS = PREP_HOURS + VOTE_HOURS + OUTCOME_HOURS;
export const TOTAL_MS = TOTAL_HOURS * 60 * 60 * 1000;

const PREP_RATIO = PREP_HOURS / TOTAL_HOURS;
const VOTE_RATIO = (PREP_HOURS + VOTE_HOURS) / TOTAL_HOURS;

export type Phase = "pending" | "prep" | "voting" | "outcome" | "closed";

export function lifecycleDates(startAt: Date, endAt: Date): { prepEndAt: Date; voteEndAt: Date } {
  const total = endAt.getTime() - startAt.getTime();
  return {
    prepEndAt: new Date(startAt.getTime() + total * PREP_RATIO),
    voteEndAt: new Date(startAt.getTime() + total * VOTE_RATIO),
  };
}

export function computePhase(
  startAt: Date,
  endAt: Date,
  status: string,
  triRoleCompleteAt: Date | null,
  now: Date = new Date(),
): Phase {
  if (triRoleCompleteAt == null) return "pending";
  if (status === "closed") return "closed";
  const t = now.getTime();
  if (t >= endAt.getTime()) return "closed";
  const { prepEndAt, voteEndAt } = lifecycleDates(startAt, endAt);
  if (t < prepEndAt.getTime()) return "prep";
  if (t < voteEndAt.getTime()) return "voting";
  return "outcome";
}
