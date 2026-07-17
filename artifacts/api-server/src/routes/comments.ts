import { Router, type IRouter } from "express";
import { desc, eq } from "drizzle-orm";
import { db, commentsTable, usersTable } from "@workspace/db";
import {
  ListCommentsParams, ListCommentsResponse, CreateCommentParams, CreateCommentBody, CreateCommentResponse,
} from "@workspace/api-zod";
import { requireAuth } from "../lib/session";

const router: IRouter = Router();

router.get("/posts/:id/comments", async (req, res): Promise<void> => {
  const params = ListCommentsParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: "Invalid id" });
    return;
  }

  const comments = await db
    .select()
    .from(commentsTable)
    .where(eq(commentsTable.postId, params.data.id))
    .orderBy(desc(commentsTable.createdAt))
    .limit(50);

  const userIds = [...new Set(comments.map((c) => c.userId))];
  let userMap = new Map<number, any>();
  if (userIds.length > 0) {
    const { inArray } = await import("drizzle-orm");
    const users = await db.select().from(usersTable).where(inArray(usersTable.id, userIds));
    userMap = new Map(users.map((u) => [u.id, u]));
  }

  const result = comments.map((c) => {
    const user = userMap.get(c.userId);
    return {
      id: c.id,
      postId: c.postId,
      userId: c.userId,
      username: user?.username ?? "unknown",
      avatarUrl: user?.avatarUrl ?? null,
      body: c.body,
      parentId: c.parentId ?? null,
      createdAt: c.createdAt.toISOString(),
    };
  });

  res.json(ListCommentsResponse.parse(result));
});

router.post("/posts/:id/comments", requireAuth, async (req, res): Promise<void> => {
  const params = CreateCommentParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: "Invalid id" });
    return;
  }
  const body = CreateCommentBody.safeParse(req.body);
  if (!body.success) {
    res.status(400).json({ error: body.error.message });
    return;
  }

  const user = (req as any).user;
  const [comment] = await db.insert(commentsTable).values({
    postId: params.data.id,
    userId: user.id,
    body: body.data.body,
    parentId: body.data.parentId ?? null,
    status: "active",
  }).returning();

  res.status(201).json(CreateCommentResponse.parse({
    id: comment.id,
    postId: comment.postId,
    userId: comment.userId,
    username: user.username,
    avatarUrl: user.avatarUrl ?? null,
    body: comment.body,
    parentId: comment.parentId ?? null,
    createdAt: comment.createdAt.toISOString(),
  }));
});

export default router;
