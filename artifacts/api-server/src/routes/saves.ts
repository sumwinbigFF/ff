import { Router, type IRouter } from "express";
import { desc, eq, and } from "drizzle-orm";
import { db, savesTable, postsTable } from "@workspace/db";
import {
  GetSavesQueryParams, GetSavesResponse, CreateSaveBody, CreateSaveResponse, DeleteSaveParams,
} from "@workspace/api-zod";
import { requireAuth } from "../lib/session";
import { buildPostResponse } from "./feed";

const router: IRouter = Router();

router.get("/saves", requireAuth, async (req, res): Promise<void> => {
  const params = GetSavesQueryParams.safeParse(req.query);
  const collection = params.success ? (params.data.collection ?? null) : null;
  const user = (req as any).user;

  const conditions = [eq(savesTable.userId, user.id)];
  if (collection) conditions.push(eq(savesTable.collectionName, collection));

  const { and: drizzleAnd } = await import("drizzle-orm");
  const saves = await db
    .select()
    .from(savesTable)
    .where(drizzleAnd(...conditions))
    .orderBy(desc(savesTable.createdAt))
    .limit(50);

  if (!saves.length) {
    res.json(GetSavesResponse.parse([]));
    return;
  }

  const postIds = saves.map((s) => s.postId);
  const { inArray } = await import("drizzle-orm");
  const posts = await db.select().from(postsTable).where(inArray(postsTable.id, postIds));
  const enriched = await buildPostResponse(posts, user.id);
  const enrichedMap = new Map(enriched.map((p) => [p.id, p]));

  const result = saves.map((s) => ({
    id: s.id,
    postId: s.postId,
    post: enrichedMap.get(s.postId)!,
    collectionName: s.collectionName,
    createdAt: s.createdAt.toISOString(),
  })).filter((s) => s.post);

  res.json(GetSavesResponse.parse(result));
});

router.post("/saves", requireAuth, async (req, res): Promise<void> => {
  const parsed = CreateSaveBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }
  const user = (req as any).user;

  // Upsert: delete existing save for this post first
  await db.delete(savesTable).where(and(eq(savesTable.userId, user.id), eq(savesTable.postId, parsed.data.postId)));

  const [save] = await db.insert(savesTable).values({
    userId: user.id,
    postId: parsed.data.postId,
    collectionName: parsed.data.collectionName,
  }).returning();

  const [post] = await db.select().from(postsTable).where(eq(postsTable.id, save.postId));
  const [enriched] = await buildPostResponse([post], user.id);

  res.status(201).json(CreateSaveResponse.parse({
    id: save.id,
    postId: save.postId,
    post: enriched,
    collectionName: save.collectionName,
    createdAt: save.createdAt.toISOString(),
  }));
});

router.delete("/saves/:postId", requireAuth, async (req, res): Promise<void> => {
  const params = DeleteSaveParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: "Invalid postId" });
    return;
  }
  const user = (req as any).user;
  await db.delete(savesTable).where(and(eq(savesTable.userId, user.id), eq(savesTable.postId, params.data.postId)));
  res.sendStatus(204);
});

export default router;
