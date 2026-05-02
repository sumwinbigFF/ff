import { Router, type IRouter } from "express";
import { db, sourceLinksTable, challengesTable } from "@workspace/db";
import { eq, desc } from "drizzle-orm";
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

const router: IRouter = Router();

router.get("/source-links", async (_req, res): Promise<void> => {
  const rows = await db.select().from(sourceLinksTable).orderBy(desc(sourceLinksTable.createdAt));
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

  const [sourceLink] = await db
    .insert(sourceLinksTable)
    .values({
      url,
      platform,
      title: parsed.data.title?.trim() || title,
      category: "food",
      thumbnailUrl,
    })
    .returning();

  const startAt = new Date();
  const endAt = new Date(startAt.getTime() + TOTAL_MS);

  const [challenge] = await db
    .insert(challengesTable)
    .values({
      sourceLinkId: sourceLink.id,
      title,
      prompt: generateChallengePrompt(),
      startAt,
      endAt,
      status: "active",
    })
    .returning();

  const { prepEndAt, voteEndAt } = lifecycleDates(challenge.startAt, challenge.endAt);
  const phase = computePhase(challenge.startAt, challenge.endAt, challenge.status);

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
  res.json(GetSourceLinkResponse.parse(row));
});

export default router;
