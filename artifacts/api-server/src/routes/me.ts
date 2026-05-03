import { Router, type IRouter } from "express";
import { db, challengesTable, sourceLinksTable, usersTable, submissionsTable, votesTable } from "@workspace/db";
import { eq, or, desc, sql, and, gte } from "drizzle-orm";
import { lifecycleDates, computePhase } from "../lib/lifecycle";
import { requireClaimed } from "../middlewares/requireClaimed";
import { UpdateMyProfileBody, SetReadyToFightBody } from "@workspace/api-zod";
import { moderateText } from "../lib/moderation";
import {
  isElite,
  getWeeklyArenasFounded,
  FREE_TIER_WEEKLY_ARENA_CAP,
} from "../lib/elite";

const router: IRouter = Router();

/**
 * PDF "FineFeud Architect" §1 — Battle Credits.
 * Free tier: 1 link-to-battle conversion per rolling 7d.
 * Elite (proArchitect / masterArchitect / eliteUntil>now): unlimited.
 *
 * Returns a UI-friendly snapshot the dashboard pill consumes. Unauth users
 * get a guest payload (1 free credit, 0 used) so the badge still renders.
 */
router.get("/me/credits", async (req, res): Promise<void> => {
  if (!req.userId) {
    res.json({
      isPro: false,
      limit: FREE_TIER_WEEKLY_ARENA_CAP,
      used: 0,
      remaining: FREE_TIER_WEEKLY_ARENA_CAP,
      resetAt: null,
    });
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
  if (me && isElite(me)) {
    res.json({ isPro: true, limit: null, used: 0, remaining: null, resetAt: null });
    return;
  }
  const used = await getWeeklyArenasFounded(req.userId);
  const limit = FREE_TIER_WEEKLY_ARENA_CAP;
  const remaining = Math.max(0, limit - used);
  // Approximate reset: 7 days after the user's oldest founded arena in the
  // current window. Cheap query — same table the cap check already hits.
  const [oldest] = await db
    .select({ createdAt: challengesTable.createdAt })
    .from(challengesTable)
    .where(
      sql`${challengesTable.founderId} = ${req.userId}
        AND ${challengesTable.createdAt} >= NOW() - INTERVAL '7 days'`,
    )
    .orderBy(challengesTable.createdAt)
    .limit(1);
  const resetAt = oldest
    ? new Date(new Date(oldest.createdAt).getTime() + 7 * 24 * 60 * 60 * 1000)
    : null;
  res.json({ isPro: false, limit, used, remaining, resetAt });
});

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
        eq(challengesTable.judgeBId, userId),
      ),
    )
    .orderBy(desc(challengesTable.createdAt));

  const battles = rows.map((r) => {
    const c = r.challenges;
    const role: "founder" | "partner" | "judge" | "judge_b" =
      c.founderId === userId
        ? "founder"
        : c.partnerId === userId
          ? "partner"
          : c.judgeId === userId
            ? "judge"
            : "judge_b";
    const isFounder = role === "founder";
    const isPartner = role === "partner";
    const phase = computePhase(c.startAt, c.endAt, c.status, c.triRoleCompleteAt);
    const { prepEndAt, voteEndAt } = lifecycleDates(c.startAt, c.endAt);

    // Compute the single primary action label per 2-Judge spec §2:
    // Founder recruits Partner + Judge A. Partner recruits Judge B.
    // Activation requires all four slots.
    let primaryLabel: string;
    let primaryHref: string;
    if (phase === "pending") {
      if (!c.partnerId && isFounder) {
        primaryLabel = "Assign Partner";
      } else if (!c.judgeId && isFounder) {
        primaryLabel = "Assign Your Judge";
      } else if (!c.judgeBId && isPartner) {
        primaryLabel = "Assign Your Judge";
      } else if (!c.judgeId || !c.judgeBId) {
        primaryLabel = "Awaiting Both Judges";
      } else if (!c.partnerId) {
        primaryLabel = "Awaiting Tri-Role";
      } else {
        primaryLabel = "Open arena";
      }
      primaryHref = `/challenges/${c.id}`;
    } else if (phase === "prep") {
      primaryLabel = role === "judge" || role === "judge_b" ? "Watch the cook" : "Submit your plate";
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
      judgeBFilled: !!c.judgeBId,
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
        eq(challengesTable.judgeBId, req.userId),
      ),
    );
  res.json({ count: Number(count) || 0 });
});

/**
 * Dashboard UX spec §1 — activity headline row. Counts the caller's
 * engagement signals so the dashboard can lead with momentum ("3 battles
 * this week, 12 plates, 47 votes") instead of a referral funnel.
 * Returns zeros for guests so the row still renders skeletonless.
 */
router.get("/me/activity", async (req, res): Promise<void> => {
  if (!req.userId) {
    res.json({
      battlesThisWeek: 0,
      platesPosted: 0,
      votesCast: 0,
      winCount: 0,
      currentStreak: 0,
    });
    return;
  }
  const sevenDaysAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
  const [
    [{ battlesThisWeek }],
    [{ platesPosted }],
    [{ votesCast }],
    [me],
  ] = await Promise.all([
    db
      .select({ battlesThisWeek: sql<number>`count(distinct ${challengesTable.id})::int` })
      .from(challengesTable)
      .where(and(
        gte(challengesTable.createdAt, sevenDaysAgo),
        or(
          eq(challengesTable.founderId, req.userId),
          eq(challengesTable.partnerId, req.userId),
          eq(challengesTable.judgeId, req.userId),
          eq(challengesTable.judgeBId, req.userId),
        ),
      )),
    db
      .select({ platesPosted: sql<number>`count(*)::int` })
      .from(submissionsTable)
      .where(eq(submissionsTable.userId, req.userId)),
    db
      .select({ votesCast: sql<number>`count(*)::int` })
      .from(votesTable)
      .where(eq(votesTable.userId, req.userId)),
    db
      .select({ winCount: usersTable.winCount, streakDays: usersTable.streakDays })
      .from(usersTable)
      .where(eq(usersTable.id, req.userId))
      .limit(1),
  ]);
  res.json({
    battlesThisWeek: Number(battlesThisWeek) || 0,
    platesPosted: Number(platesPosted) || 0,
    votesCast: Number(votesCast) || 0,
    winCount: me?.winCount ?? 0,
    currentStreak: me?.streakDays ?? 0,
  });
});

/**
 * Participant Registration §1 — minimalist profile editor. Lets a claimed
 * user set their displayName, bio, and food interests in one PATCH. All
 * fields are optional so the onboarding modal can submit a partial payload
 * (e.g. just bio + interests) without clobbering displayName.
 */
router.patch("/me/profile", requireClaimed, async (req, res): Promise<void> => {
  const parsed = UpdateMyProfileBody.safeParse(req.body ?? {});
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }
  const updates: Record<string, unknown> = {};
  if (parsed.data.displayName !== undefined) {
    const name = parsed.data.displayName.trim();
    if (name.length < 2) {
      res.status(400).json({ error: "Display name must be at least 2 characters." });
      return;
    }
    const mod = await moderateText(name, "displayName");
    if (!mod.ok) {
      res.status(400).json({ error: `Name blocked by moderation: ${mod.reason}` });
      return;
    }
    updates.displayName = name;
  }
  if (parsed.data.bio !== undefined) {
    const bio = parsed.data.bio.trim();
    if (bio.length > 0) {
      const mod = await moderateText(bio, "blurb");
      if (!mod.ok) {
        res.status(400).json({ error: `Bio blocked by moderation: ${mod.reason}` });
        return;
      }
    }
    updates.bio = bio;
  }
  if (parsed.data.foodInterests !== undefined) {
    const tags = Array.from(
      new Set(
        parsed.data.foodInterests
          .map((t) => t.trim())
          .filter((t) => t.length > 0 && t.length <= 40),
      ),
    ).slice(0, 12);
    updates.foodInterests = tags;
  }
  if (Object.keys(updates).length > 0) {
    await db.update(usersTable).set(updates).where(eq(usersTable.id, req.userId));
  }
  // Return the full User payload (same shape as GET /users/me) so the
  // generated client type stays accurate and React-Query caches stay
  // coherent without a follow-up refetch.
  const { buildMePayload } = await import("./users");
  const payload = await buildMePayload(req.userId);
  if (!payload) {
    res.status(404).json({ error: "User not found" });
    return;
  }
  res.json(payload);
});

/**
 * Participant Registration §3 — flips the caller between observer (pending)
 * and full participant (active). Active is required to found or join an
 * Arena; pending users can still vote and browse.
 */
router.post("/me/ready-to-fight", requireClaimed, async (req, res): Promise<void> => {
  const parsed = SetReadyToFightBody.safeParse(req.body ?? {});
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }
  const next = parsed.data.ready ? "active" : "pending";
  await db
    .update(usersTable)
    .set({ participantStatus: next })
    .where(eq(usersTable.id, req.userId));
  res.json({ participantStatus: next });
});

export default router;
