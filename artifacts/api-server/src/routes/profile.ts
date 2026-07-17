import { Router, type IRouter } from "express";
import { eq, sql } from "drizzle-orm";
import { db, usersTable, userPreferencesTable, postsTable, votesTable, battlesTable, savesTable } from "@workspace/db";
import {
  GetProfileResponse, UpdateProfileBody, UpdateProfileResponse,
  GetProfileStatsResponse, GetUserProfileParams, GetUserProfileResponse,
  GetPreferencesResponse, SavePreferencesBody, SavePreferencesResponse,
  GetActivityResponseItem, GetActivityResponse,
} from "@workspace/api-zod";
import { requireAuth, optionalAuth } from "../lib/session";
import { activityTable } from "@workspace/db";

const router: IRouter = Router();

function formatProfile(user: typeof usersTable.$inferSelect) {
  return {
    id: user.id,
    username: user.username,
    avatarUrl: user.avatarUrl ?? null,
    bio: user.bio ?? null,
    city: user.city ?? null,
    skillLevel: user.skillLevel ?? null,
    createdAt: user.createdAt.toISOString(),
  };
}

router.get("/profile", requireAuth, async (req, res): Promise<void> => {
  const user = (req as any).user;
  res.json(GetProfileResponse.parse(formatProfile(user)));
});

router.patch("/profile", requireAuth, async (req, res): Promise<void> => {
  const parsed = UpdateProfileBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }
  const user = (req as any).user;
  const [updated] = await db.update(usersTable).set({
    bio: parsed.data.bio ?? user.bio,
    city: parsed.data.city ?? user.city,
    skillLevel: parsed.data.skillLevel ?? user.skillLevel,
    avatarUrl: parsed.data.avatarUrl ?? user.avatarUrl,
  }).where(eq(usersTable.id, user.id)).returning();
  res.json(UpdateProfileResponse.parse(formatProfile(updated)));
});

router.get("/profile/stats", requireAuth, async (req, res): Promise<void> => {
  const user = (req as any).user;

  const [totalPostsRow] = await db.select({ count: sql<number>`count(*)::int` }).from(postsTable).where(eq(postsTable.creatorId, user.id));
  const [savesEarnedRow] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(savesTable)
    .innerJoin(postsTable, eq(savesTable.postId, postsTable.id))
    .where(eq(postsTable.creatorId, user.id));

  // Battle wins: battles where post creator is this user and there's a winner
  const userPosts = await db.select({ id: postsTable.id }).from(postsTable).where(eq(postsTable.creatorId, user.id));
  const userPostIds = userPosts.map((p) => p.id);
  let battleWins = 0;
  let challengeEntries = 0;
  let votesReceived = 0;

  if (userPostIds.length > 0) {
    const { inArray } = await import("drizzle-orm");
    const [winsRow] = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(battlesTable)
      .where(sql`${battlesTable.postId} = ANY(${userPostIds}::int[]) AND ${battlesTable.winnerSide} IS NOT NULL`);
    battleWins = winsRow?.count ?? 0;

    const [entriesRow] = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(postsTable)
      .where(sql`${postsTable.creatorId} = ${user.id} AND ${postsTable.challengeId} IS NOT NULL`);
    challengeEntries = entriesRow?.count ?? 0;

    const [votesRow] = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(votesTable)
      .innerJoin(battlesTable, eq(votesTable.battleId, battlesTable.id))
      .where(sql`${battlesTable.postId} = ANY(${userPostIds}::int[])`);
    votesReceived = votesRow?.count ?? 0;
  }

  res.json(GetProfileStatsResponse.parse({
    battleWins,
    savesEarned: savesEarnedRow?.count ?? 0,
    sharesEarned: 0,
    totalPosts: totalPostsRow?.count ?? 0,
    challengeEntries,
    votesReceived,
  }));
});

router.get("/users/:id/profile", async (req, res): Promise<void> => {
  const params = GetUserProfileParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: "Invalid id" });
    return;
  }
  const [user] = await db.select().from(usersTable).where(eq(usersTable.id, params.data.id));
  if (!user) {
    res.status(404).json({ error: "User not found" });
    return;
  }
  res.json(GetUserProfileResponse.parse(formatProfile(user)));
});

router.get("/preferences", requireAuth, async (req, res): Promise<void> => {
  const user = (req as any).user;
  const [prefs] = await db.select().from(userPreferencesTable).where(eq(userPreferencesTable.userId, user.id));
  res.json(GetPreferencesResponse.parse({
    cuisineTags: prefs?.cuisineTags ?? [],
    dietaryTags: prefs?.dietaryTags ?? [],
    interestTags: prefs?.interestTags ?? [],
    localTags: prefs?.localTags ?? [],
  }));
});

router.put("/preferences", requireAuth, async (req, res): Promise<void> => {
  const parsed = SavePreferencesBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }
  const user = (req as any).user;

  const [existing] = await db.select().from(userPreferencesTable).where(eq(userPreferencesTable.userId, user.id));
  let prefs;
  if (existing) {
    [prefs] = await db.update(userPreferencesTable).set({
      cuisineTags: parsed.data.cuisineTags,
      dietaryTags: parsed.data.dietaryTags,
      interestTags: parsed.data.interestTags,
      localTags: parsed.data.localTags,
    }).where(eq(userPreferencesTable.userId, user.id)).returning();
  } else {
    [prefs] = await db.insert(userPreferencesTable).values({
      userId: user.id,
      cuisineTags: parsed.data.cuisineTags,
      dietaryTags: parsed.data.dietaryTags,
      interestTags: parsed.data.interestTags,
      localTags: parsed.data.localTags,
    }).returning();
  }

  // Mark onboarding complete
  await db.update(usersTable).set({ onboardingComplete: true }).where(eq(usersTable.id, user.id));

  res.json(SavePreferencesResponse.parse({
    cuisineTags: prefs.cuisineTags,
    dietaryTags: prefs.dietaryTags,
    interestTags: prefs.interestTags,
    localTags: prefs.localTags,
  }));
});

router.get("/activity", requireAuth, async (req, res): Promise<void> => {
  const user = (req as any).user;
  const items = await db
    .select()
    .from(activityTable)
    .where(eq(activityTable.userId, user.id))
    .orderBy(sql`${activityTable.createdAt} desc`)
    .limit(30);

  // Fetch from_user info
  const fromUserIds = [...new Set(items.map((i) => i.fromUserId).filter((id): id is number => id !== null))];
  let fromUserMap = new Map<number, any>();
  if (fromUserIds.length > 0) {
    const { inArray } = await import("drizzle-orm");
    const users = await db.select().from(usersTable).where(inArray(usersTable.id, fromUserIds));
    fromUserMap = new Map(users.map((u) => [u.id, u]));
  }

  const result = items.map((item) => {
    const fromUser = item.fromUserId ? fromUserMap.get(item.fromUserId) : null;
    return {
      id: item.id,
      type: item.type,
      message: item.message,
      postId: item.postId ?? null,
      fromUserId: item.fromUserId ?? null,
      fromUsername: fromUser?.username ?? null,
      fromAvatarUrl: fromUser?.avatarUrl ?? null,
      read: item.read,
      createdAt: item.createdAt.toISOString(),
    };
  });

  res.json(GetActivityResponse.parse(result));
});

export default router;
