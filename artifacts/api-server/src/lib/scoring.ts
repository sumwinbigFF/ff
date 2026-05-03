/**
 * FineFeud "Scoring & Submission Engine" (PDF §2)
 *
 *   Base Participation .... 50 pts (any valid submission)
 *   Expert Blurb Bonus .... 25 pts (≤ 7 words, non-empty)
 *   Creation Process Bonus  25 pts (hands + 3 process cuts AND final result)
 *   ─────────────────────  ─────
 *   Total .................100 pts max per entry
 *
 * Score is computed once at submission time and stored on the row so
 * the leaderboard / user point math never has to re-derive it. We also
 * mirror the value into `pointsEarned` so legacy readers (e.g. older
 * leaderboard sorts) keep working.
 */

export const SCORE_BASE = 50;
export const SCORE_BLURB_BONUS = 25;
export const SCORE_PROCESS_BONUS = 25;
export const SCORE_MAX = SCORE_BASE + SCORE_BLURB_BONUS + SCORE_PROCESS_BONUS;
export const BLURB_WORD_LIMIT = 7;

export function countWords(s: string): number {
  return s.trim().split(/\s+/).filter(Boolean).length;
}

/**
 * Returns true iff the supplied string is a non-empty Expert Blurb of
 * at most BLURB_WORD_LIMIT words. `null` / empty strings return false
 * (no bonus, but also no validation error — the field is optional).
 */
export function isValidBlurb(blurb: string | null | undefined): boolean {
  if (!blurb) return false;
  const n = countWords(blurb);
  return n >= 1 && n <= BLURB_WORD_LIMIT;
}

export interface ScoreInputs {
  hasProcessCuts: boolean;
  hasFinalResult: boolean;
  expertBlurb: string | null | undefined;
}

export function computeSubmissionScore(inputs: ScoreInputs): number {
  let score = SCORE_BASE;
  if (isValidBlurb(inputs.expertBlurb)) score += SCORE_BLURB_BONUS;
  if (inputs.hasProcessCuts && inputs.hasFinalResult) score += SCORE_PROCESS_BONUS;
  return score;
}
