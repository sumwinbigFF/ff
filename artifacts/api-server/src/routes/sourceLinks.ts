import { Router, type IRouter } from "express";
import { randomBytes } from "crypto";
import { db, sourceLinksTable, challengesTable, usersTable } from "@workspace/db";
import { and, eq, desc, sql } from "drizzle-orm";
import {
  CreateSourceLinkBody,
  GetSourceLinkParams,
  GetSourceLinkResponse,
  ListSourceLinksResponse,
} from "@workspace/api-zod";
import {
  detectPlatform,
  generateChallengeTitle,
  generateChallengePrompt,
  generateThumbnail,
} from "../lib/linkParser";
import { TOTAL_MS, lifecycleDates, computePhase } from "../lib/lifecycle";
import { setInviteCookie, canAccessChallenge } from "../lib/privateAccess";
import { buildTriRole, fetchDisplayNames } from "../lib/challengeQueries";
import { getReferralCookie } from "../middlewares/session";
import { recordReferral } from "../lib/referrals";
import { moderateText } from "../lib/moderation";
import {
  isElite,
  getWeeklyArenasFounded,
  FREE_TIER_WEEKLY_ARENA_CAP,
} from "../lib/elite";

// PDF#4 §3 — six universal categories. Anything outside this list defaults
// to global_fusion (the catch-all bucket) so a malformed client payload
// never blocks an Arena from being founded.
const VALID_CATEGORIES = new Set([
  "plant_based",
  "high_protein",
  "budget_fix",
  "time_saver",
  "global_fusion",
  "dessert_lab",
]);
function normalizeCategory(input: string | undefined | null): string {
  if (input && VALID_CATEGORIES.has(input)) return input;
  return "global_fusion";
}

const router: IRouter = Router();

// Smart-link deduplication (PDF "Smart Link-Routing" addendum).
// Called by the frontend before attempting creation so we can route the user
// into an existing battle (Case A / B) rather than surface a generic error.
// No auth required — result is the same whether signed-in or guest.
router.get("/source-links/lookup", async (req, res): Promise<void> => {
  const url = typeof req.query.url === "string" ? req.query.url.trim() : null;
  if (!url) {
    res.status(400).json({ error: "url query param required" });
    return;
  }
  const requesterUserId = req.userId ?? null;
  // Find the most-recent challenge whose source link matches the URL.
  // Prefer public arenas; private ones are only surfaced to the founder.
  const [row] = await db
    .select({ challengeId: challengesTable.id })
    .from(sourceLinksTable)
    .innerJoin(challengesTable, eq(challengesTable.sourceLinkId, sourceLinksTable.id))
    .where(
      and(
        eq(sourceLinksTable.url, url),
        sql`(
          ${challengesTable.visibility} = 'public'
          OR ${challengesTable.founderId} = ${requesterUserId}
          OR ${challengesTable.partnerId} = ${requesterUserId}
          OR ${challengesTable.judgeId} = ${requesterUserId}
          OR ${challengesTable.judgeBId} = ${requesterUserId}
        )`,
      ),
    )
    .orderBy(desc(challengesTable.createdAt))
    .limit(1);

  if (!row) {
    res.json({ found: false });
    return;
  }

  // Re-use the full challenge detail path so the client gets phase + triRole.
  const [ch] = await db
    .select()
    .from(challengesTable)
    .where(eq(challengesTable.id, row.challengeId))
    .limit(1);
  if (!ch) {
    res.json({ found: false });
    return;
  }
  const nameById = await fetchDisplayNames([ch.founderId, ch.partnerId, ch.judgeId, ch.judgeBId]);
  const triRole = buildTriRole(ch, requesterUserId, nameById);
  const { prepEndAt, voteEndAt } = lifecycleDates(ch.startAt, ch.endAt);
  const phase = computePhase(ch.startAt, ch.endAt, ch.status, ch.triRoleCompleteAt);
  const [sl] = await db.select().from(sourceLinksTable).where(eq(sourceLinksTable.id, ch.sourceLinkId)).limit(1);

  res.json({
    found: true,
    challenge: {
      id: ch.id,
      sourceLinkId: ch.sourceLinkId,
      title: ch.title,
      prompt: ch.prompt,
      startAt: ch.startAt,
      prepEndAt,
      voteEndAt,
      endAt: ch.endAt,
      phase,
      status: ch.status,
      visibility: ch.visibility,
      inviteToken: ch.inviteToken,
      triRole,
      sponsorName: ch.sponsorName,
      sponsorUrl: ch.sponsorUrl,
      maxSubmissionsPerUser: ch.maxSubmissionsPerUser,
      coverImage: null,
      submissionCount: 0,
      voteCount: 0,
      category: sl?.category ?? "global_fusion",
      entryVelocity: 0,
      topBlurbBody: null,
      topBlurbVotes: 0,
      battleStyle: ch.battleStyle,
      sourceLink: sl ?? null,
      createdAt: ch.createdAt,
    },
  });
});

router.get("/source-links", async (req, res): Promise<void> => {
  // Only expose source links that have at least one challenge accessible to
  // the requester — same gate the challenge list uses (visibility +
  // Tri-Role pending). Without it, the title/URL of every private or
  // unactivated feud would leak.
  const requesterUserId = req.userId ?? null;
  const rows = await db
    .select()
    .from(sourceLinksTable)
    .where(
      sql`EXISTS (
        SELECT 1 FROM ${challengesTable}
        WHERE ${challengesTable.sourceLinkId} = ${sourceLinksTable.id}
          AND (
            ${challengesTable.visibility} = 'public'
            OR ${challengesTable.founderId} = ${requesterUserId}
            OR ${challengesTable.partnerId} = ${requesterUserId}
            OR ${challengesTable.judgeId} = ${requesterUserId}
            OR ${challengesTable.judgeBId} = ${requesterUserId}
          )
          AND (
            ${challengesTable.triRoleCompleteAt} IS NOT NULL
            OR ${challengesTable.founderId} = ${requesterUserId}
            OR ${challengesTable.partnerId} = ${requesterUserId}
            OR ${challengesTable.judgeId} = ${requesterUserId}
            OR ${challengesTable.judgeBId} = ${requesterUserId}
          )
      )`,
    )
    .orderBy(desc(sourceLinksTable.createdAt));
  res.json(ListSourceLinksResponse.parse(rows));
});

import { requireClaimed } from "../middlewares/requireClaimed";
import { requireActive } from "../middlewares/requireActive";
router.post("/source-links", requireClaimed, requireActive, async (req, res): Promise<void> => {
  const parsed = CreateSourceLinkBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const url = parsed.data.url.trim();
  const platform = detectPlatform(url);
  if (!platform) {
    res.status(400).json({ error: "Only TikTok, Instagram, YouTube, or Facebook links are supported." });
    return;
  }

  // PDF#4 §4 — free tier may found at most 1 Arena per rolling 7d. Elite
  // (proArchitect OR proUntil>now) is uncapped. Look up the founder's
  // current state ONCE and reuse the same `me` row for both the cap check
  // and the moderation kind/weight downstream.
  // Free vs Paid spec §4 — private (invite-only) arenas are a Pro/Elite
  // perk. Caught here before any DB writes so the toggle on the home form
  // returns a clean upsell instead of silently downgrading to public.
  let founderIsElite = false;
  if (req.userId) {
    const [me] = await db
      .select({
        proArchitect: usersTable.proArchitect,
        proUntil: usersTable.proUntil, eliteUntil: usersTable.eliteUntil,
        masterArchitect: usersTable.masterArchitect,
      })
      .from(usersTable)
      .where(eq(usersTable.id, req.userId))
      .limit(1);
    founderIsElite = !!me && isElite(me);
    if (me && !founderIsElite) {
      const weekly = await getWeeklyArenasFounded(req.userId);
      if (weekly >= FREE_TIER_WEEKLY_ARENA_CAP) {
        res.status(402).json({
          error:
            "You've already founded an Arena this week. Upgrade to FineFeud Elite for unlimited weekly battles.",
          upgradePrompt: "elite",
        });
        return;
      }
      if (parsed.data.visibility === "private") {
        res.status(402).json({
          error:
            "Private (invite-only) arenas are a Pro perk. Upgrade to host a private feud.",
          upgradePrompt: "elite",
        });
        return;
      }
    }
  }

  // PDF#4 §6 — moderation. Run on user-controlled fields ONLY (title +
  // generated prompt is system content). Title can be null — moderate the
  // raw provided string so we don't waste a call on the autogenerated one.
  if (parsed.data.title) {
    const mod = await moderateText(parsed.data.title, "title");
    if (!mod.ok) {
      res.status(400).json({ error: `Title blocked by moderation: ${mod.reason}` });
      return;
    }
  }

  const title = generateChallengeTitle(parsed.data.title, platform);
  const thumbnailUrl = generateThumbnail(platform, url);
  const category = normalizeCategory(parsed.data.category ?? null);

  // Placeholder lifecycle window — the clock doesn't actually start until
  // the Tri-Role completes (computePhase returns 'pending' until then). The
  // accept-invite handler resets these timestamps the moment the third role
  // joins so the standard prep/voting/outcome math kicks in.
  const startAt = new Date();
  const endAt = new Date(startAt.getTime() + TOTAL_MS);

  const visibility = parsed.data.visibility === "private" ? "private" : "public";
  // Battle Mode §2.1 — optional strategic identity. Whitelist explicitly
  // (Zod's enum already validated, but be defensive against null/undefined
  // both at the API edge and the DB write).
  const ALLOWED_STYLES = new Set(["speed", "budget", "taste", "innovation"]);
  const battleStyle =
    parsed.data.battleStyle && ALLOWED_STYLES.has(parsed.data.battleStyle)
      ? parsed.data.battleStyle
      : null;
  // Every Arena gets an invite token — Founders use it to build role-tagged
  // recruitment URLs (/invite/<token>?role=partner) regardless of visibility.
  const inviteToken = randomBytes(12).toString("base64url");

  // Wrap source-link insert + challenge insert + founder +10 award in one
  // transaction: a partial commit (e.g. user-update fails after challenge
  // exists) would leave domain state without the gamification reward.
  // PDF spec §1: "Points are awarded for every step: Link added (+10)…"
  const { sourceLink, challenge } = await db.transaction(async (tx) => {
    const [sl] = await tx
      .insert(sourceLinksTable)
      .values({
        url,
        platform,
        title: parsed.data.title?.trim() || title,
        category,
        thumbnailUrl,
      })
      .returning();
    const [ch] = await tx
      .insert(challengesTable)
      .values({
        sourceLinkId: sl.id,
        title,
        prompt: generateChallengePrompt(),
        startAt,
        endAt,
        status: "active",
        visibility,
        inviteToken,
        founderId: req.userId,
        // partnerId/judgeId stay NULL until invitees claim slots.
        triRoleCompleteAt: null,
        battleStyle,
      })
      .returning();
    if (req.userId) {
      await tx
        .update(usersTable)
        .set({ points: sql`${usersTable.points} + 10` })
        .where(eq(usersTable.id, req.userId));
    }

    // PDF#3 §1 — feed-share referral path. If a `ff_ref` cookie was pinned
    // from a prior `?ref=<architect>` visit, the architect that referred
    // this user gets credit the first time the user actually founds an
    // Arena. Validated against `users` so a stale/forged cookie can never
    // create a phantom referrer row (FK would also catch it, but failing
    // softly is better UX than a 500).
    const refArchitectId = getReferralCookie(req);
    if (refArchitectId && refArchitectId !== req.userId) {
      const [arch] = await tx
        .select({ id: usersTable.id })
        .from(usersTable)
        .where(eq(usersTable.id, refArchitectId))
        .limit(1);
      if (arch) {
        await recordReferral(tx, {
          referrerUserId: arch.id,
          referredUserId: req.userId,
          arenaId: ch.id,
          source: "feed_share",
        });
      }
    }

    return { sourceLink: sl, challenge: ch };
  });

  // Pre-seed the founder's invite cookie so they can navigate to their own
  // private feud without re-accepting the invite.
  if (visibility === "private") {
    setInviteCookie(res, challenge.id, inviteToken);
  }

  const { prepEndAt, voteEndAt } = lifecycleDates(challenge.startAt, challenge.endAt);
  const phase = computePhase(
    challenge.startAt,
    challenge.endAt,
    challenge.status,
    challenge.triRoleCompleteAt,
  );
  const nameById = await fetchDisplayNames([challenge.founderId, challenge.partnerId, challenge.judgeId, challenge.judgeBId]);
  const triRole = buildTriRole(challenge, req.userId, nameById);

  res.status(201).json({
    sourceLink: {
      id: sourceLink.id,
      url: sourceLink.url,
      platform: sourceLink.platform,
      title: sourceLink.title,
      category: sourceLink.category,
      thumbnailUrl: sourceLink.thumbnailUrl,
      createdAt: sourceLink.createdAt,
    },
    challenge: {
      id: challenge.id,
      sourceLinkId: challenge.sourceLinkId,
      title: challenge.title,
      prompt: challenge.prompt,
      startAt: challenge.startAt,
      endAt: challenge.endAt,
      prepEndAt,
      voteEndAt,
      phase,
      status: challenge.status,
      visibility: challenge.visibility,
      inviteToken: triRole.isFounder ? challenge.inviteToken : null,
      triRole,
      sponsorName: challenge.sponsorName,
      sponsorUrl: challenge.sponsorUrl,
      maxSubmissionsPerUser: challenge.maxSubmissionsPerUser,
      coverImage: sourceLink.thumbnailUrl ?? null,
      submissionCount: 0,
      voteCount: 0,
      category: sourceLink.category,
      battleStyle: challenge.battleStyle ?? null,
      entryVelocity: 0,
      topBlurbBody: null,
      topBlurbVotes: 0,
      sourceLink: {
        id: sourceLink.id,
        url: sourceLink.url,
        platform: sourceLink.platform,
        title: sourceLink.title,
        category: sourceLink.category,
        thumbnailUrl: sourceLink.thumbnailUrl,
        createdAt: sourceLink.createdAt,
      },
      createdAt: challenge.createdAt,
    },
  });
});

router.get("/source-links/:id", async (req, res): Promise<void> => {
  const params = GetSourceLinkParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }
  const [row] = await db.select().from(sourceLinksTable).where(eq(sourceLinksTable.id, params.data.id));
  if (!row) {
    res.status(404).json({ error: "Source link not found" });
    return;
  }
  // Fetch every challenge that owns this source link, then ensure the requester
  // can access at least one of them. If the source link only powers private
  // or pending feuds the requester is not part of, we 404 (don't leak existence).
  const linkedChallenges = await db
    .select({
      id: challengesTable.id,
      visibility: challengesTable.visibility,
      inviteToken: challengesTable.inviteToken,
      founderId: challengesTable.founderId,
      partnerId: challengesTable.partnerId,
      judgeId: challengesTable.judgeId,
      judgeBId: challengesTable.judgeBId,
      triRoleCompleteAt: challengesTable.triRoleCompleteAt,
    })
    .from(challengesTable)
    .where(eq(challengesTable.sourceLinkId, row.id));
  const accessible = linkedChallenges.length === 0
    ? true // orphan source link — no challenge means nothing to gate
    : linkedChallenges.some((c) => {
        // Pending (non-activated) feuds are only visible to their participants;
        // canAccessChallenge already encodes the participant + visibility check.
        if (!canAccessChallenge(req, res, c)) return false;
        if (c.triRoleCompleteAt != null) return true;
        // Activated check failed → only participants can see source links of
        // pending feuds.
        return (
          !!req.userId &&
          (c.founderId === req.userId || c.partnerId === req.userId || c.judgeId === req.userId || c.judgeBId === req.userId)
        );
      });
  if (!accessible) {
    res.status(404).json({ error: "Source link not found" });
    return;
  }
  res.json(GetSourceLinkResponse.parse(row));
});

export default router;
