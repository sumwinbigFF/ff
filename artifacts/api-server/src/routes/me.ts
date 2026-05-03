import { Router, type IRouter } from "express";
import { db, challengesTable, sourceLinksTable } from "@workspace/db";
import { eq, or, desc, sql } from "drizzle-orm";
import { lifecycleDates, computePhase } from "../lib/lifecycle";
import { requireClaimed } from "../middlewares/requireClaimed";

const router: IRouter = Router();

/**
 * PDF spec §2 (Tri-Role Dashboard) — personalized list of every Arena the
 * caller participates in. Drives the "My Battles" tab. We surface the role,
 * phase, and the single most-needed action so the dashboard can render a
 * one-tap primary tile per row (e.g. "Assign Judge", "Submit your plate").
 *
 * Gated by `requireClaimed` because the response embeds the founder-only
 * inviteToken — `sessionMiddleware` alone is just an `ff_uid` cookie and
 * could leak tokens to anyone holding a stale cookie. We need a proven
 * Clerk session bound to this user.
 */
router.get("/me/battles", requireClaimed, async (req, res): Promise<void> => {
  const userId = req.userId;

  const rows = await db
    .select()
    .from(challengesTable)
    .innerJoin(sourceLinksTable, eq(sourceLinksTable.id, challengesTable.sourceLinkId))
    .where(
      or(
        eq(challengesTable.founderId, userId),
        eq(challengesTable.partnerId, userId),
        eq(challengesTable.judgeId, userId),
      ),
    )
    .orderBy(desc(challengesTable.createdAt));

  const battles = rows.map((r) => {
    const c = r.challenges;
    const role: "founder" | "partner" | "judge" =
      c.founderId === userId ? "founder" : c.partnerId === userId ? "partner" : "judge";
    const isFounder = role === "founder";
    const phase = computePhase(c.startAt, c.endAt, c.status, c.triRoleCompleteAt);
    const { prepEndAt, voteEndAt } = lifecycleDates(c.startAt, c.endAt);

    // Compute the single primary action label per spec §2:
    // pending → name the missing slot; prep → cook; voting → vote; outcome/closed → view.
    let primaryLabel: string;
    let primaryHref: string;
    if (phase === "pending") {
      if (!c.partnerId && isFounder) {
        primaryLabel = "Assign Partner";
      } else if (!c.judgeId && isFounder) {
        primaryLabel = "Assign Judge";
      } else if (!c.partnerId || !c.judgeId) {
        primaryLabel = "Awaiting Tri-Role";
      } else {
        primaryLabel = "Open arena";
      }
      primaryHref = `/challenges/${c.id}`;
    } else if (phase === "prep") {
      primaryLabel = role === "judge" ? "Watch the cook" : "Submit your plate";
      primaryHref = `/challenges/${c.id}`;
    } else if (phase === "voting") {
      primaryLabel = "Vote in The Duel";
      primaryHref = `/challenges/${c.id}`;
    } else if (phase === "outcome") {
      primaryLabel = "See the verdict";
      primaryHref = `/challenges/${c.id}`;
    } else {
      primaryLabel = "View results";
      primaryHref = `/challenges/${c.id}`;
    }

    return {
      id: c.id,
      title: c.title,
      role,
      phase,
      visibility: c.visibility,
      coverImage: r.source_links.thumbnailUrl ?? null,
      sponsorName: c.sponsorName,
      // Founder-only token so the dashboard can surface the role-tagged share
      // link directly when an invite slot is open.
      inviteToken: isFounder ? c.inviteToken : null,
      partnerFilled: !!c.partnerId,
      judgeFilled: !!c.judgeId,
      startAt: c.startAt,
      prepEndAt,
      voteEndAt,
      endAt: c.endAt,
      primaryLabel,
      primaryHref,
    };
  });

  res.json({ battles });
});

router.get("/me/battles/count", requireClaimed, async (req, res): Promise<void> => {
  const [{ count }] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(challengesTable)
    .where(
      or(
        eq(challengesTable.founderId, req.userId),
        eq(challengesTable.partnerId, req.userId),
        eq(challengesTable.judgeId, req.userId),
      ),
    );
  res.json({ count: Number(count) || 0 });
});

export default router;
