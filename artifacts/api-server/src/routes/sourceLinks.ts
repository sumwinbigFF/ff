import { Router, type IRouter } from "express";
import { randomBytes } from "crypto";
import { db, sourceLinksTable, challengesTable, usersTable } from "@workspace/db";
import { eq, desc, sql } from "drizzle-orm";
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

const router: IRouter = Router();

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
          )
          AND (
            ${challengesTable.triRoleCompleteAt} IS NOT NULL
            OR ${challengesTable.founderId} = ${requesterUserId}
            OR ${challengesTable.partnerId} = ${requesterUserId}
            OR ${challengesTable.judgeId} = ${requesterUserId}
          )
      )`,
    )
    .orderBy(desc(sourceLinksTable.createdAt));
  res.json(ListSourceLinksResponse.parse(rows));
});

router.post("/source-links", async (req, res): Promise<void> => {
  const parsed = CreateSourceLinkBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const url = parsed.data.url.trim();
  const platform = detectPlatform(url);
  if (!platform) {
    res.status(400).json({ error: "Only TikTok, Instagram, or YouTube links are supported." });
    return;
  }

  const title = generateChallengeTitle(parsed.data.title, platform);
  const thumbnailUrl = generateThumbnail(platform, url);

  // Placeholder lifecycle window — the clock doesn't actually start until
  // the Tri-Role completes (computePhase returns 'pending' until then). The
  // accept-invite handler resets these timestamps the moment the third role
  // joins so the standard prep/voting/outcome math kicks in.
  const startAt = new Date();
  const endAt = new Date(startAt.getTime() + TOTAL_MS);

  const visibility = parsed.data.visibility === "private" ? "private" : "public";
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
        category: "food",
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
  const nameById = await fetchDisplayNames([challenge.founderId, challenge.partnerId, challenge.judgeId]);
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
          (c.founderId === req.userId || c.partnerId === req.userId || c.judgeId === req.userId)
        );
      });
  if (!accessible) {
    res.status(404).json({ error: "Source link not found" });
    return;
  }
  res.json(GetSourceLinkResponse.parse(row));
});

export default router;
