import { Router, type IRouter } from "express";
import { desc, eq, and, inArray, lt } from "drizzle-orm";
import { db, postsTable } from "@workspace/db";
import {
  GetPostsQueryParams, GetPostsResponse, CreatePostBody, CreatePostResponse,
  GetPostParams, GetPostResponse, DeletePostParams,
} from "@workspace/api-zod";
import { requireAuth, optionalAuth } from "../lib/session";
import { buildPostResponse } from "./feed";

const router: IRouter = Router();

router.get("/posts", optionalAuth, async (req, res): Promise<void> => {
  const params = GetPostsQueryParams.safeParse(req.query);
  const limit = params.success ? (params.data.limit ?? 12) : 12;
  const cursor = params.success ? (params.data.cursor ?? null) : null;
  const creatorId = params.success ? (params.data.creatorId ?? null) : null;
  const type = params.success ? (params.data.type ?? null) : null;
  const userId = (req as any).user?.id ?? null;

  const conditions = [];
  if (cursor) conditions.push(lt(postsTable.id, cursor));
  if (creatorId) conditions.push(eq(postsTable.creatorId, creatorId));
  if (type) conditions.push(eq(postsTable.type, type));

  const { and: drizzleAnd } = await import("drizzle-orm");
  const whereClause = conditions.length > 0 ? drizzleAnd(...conditions) : undefined;

  const posts = await db
    .select()
    .from(postsTable)
    .where(whereClause)
    .orderBy(desc(postsTable.createdAt))
    .limit(limit + 1);

  const hasMore = posts.length > limit;
  const slice = hasMore ? posts.slice(0, limit) : posts;
  const nextCursor = hasMore ? slice[slice.length - 1].id : null;
  const enriched = await buildPostResponse(slice, userId);

  res.json(GetPostsResponse.parse({ items: enriched, nextCursor }));
});

router.post("/posts", requireAuth, async (req, res): Promise<void> => {
  const parsed = CreatePostBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const user = (req as any).user;
  const [post] = await db.insert(postsTable).values({
    creatorId: user.id,
    type: parsed.data.type,
    title: parsed.data.title,
    caption: parsed.data.caption ?? null,
    mediaUrl: parsed.data.mediaUrl ?? null,
    thumbnailUrl: parsed.data.thumbnailUrl ?? null,
    city: parsed.data.city ?? null,
    cuisineTag: parsed.data.cuisineTag ?? null,
    dietaryTag: parsed.data.dietaryTag ?? null,
    difficulty: parsed.data.difficulty ?? null,
    prepTime: parsed.data.prepTime ?? null,
    challengeId: parsed.data.challengeId ?? null,
  }).returning();

  const [enriched] = await buildPostResponse([post], user.id);
  res.status(201).json(CreatePostResponse.parse(enriched));
});

router.get("/posts/:id", optionalAuth, async (req, res): Promise<void> => {
  const params = GetPostParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: "Invalid id" });
    return;
  }
  const userId = (req as any).user?.id ?? null;
  const [post] = await db.select().from(postsTable).where(eq(postsTable.id, params.data.id));
  if (!post) {
    res.status(404).json({ error: "Post not found" });
    return;
  }
  const [enriched] = await buildPostResponse([post], userId);
  res.json(GetPostResponse.parse(enriched));
});

router.delete("/posts/:id", requireAuth, async (req, res): Promise<void> => {
  const params = DeletePostParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: "Invalid id" });
    return;
  }
  const user = (req as any).user;
  const [post] = await db.select().from(postsTable).where(eq(postsTable.id, params.data.id));
  if (!post) {
    res.status(404).json({ error: "Post not found" });
    return;
  }
  if (post.creatorId !== user.id) {
    res.status(403).json({ error: "Forbidden" });
    return;
  }
  await db.delete(postsTable).where(eq(postsTable.id, params.data.id));
  res.sendStatus(204);
});

export default router;
