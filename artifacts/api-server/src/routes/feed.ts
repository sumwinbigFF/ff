import { Router, type IRouter } from "express";
import { desc, eq, ilike, or, sql, and, inArray, lt } from "drizzle-orm";
import {
  db, postsTable, usersTable, battlesTable, votesTable, savesTable, challengesTable,
} from "@workspace/db";
import {
  GetFeedQueryParams, GetFeedResponse, GetExploreQueryParams, GetExploreResponse,
  GetExploreShelvesResponse, GetTrendingResponse, TrackEventBody,
} from "@workspace/api-zod";
import { feedEventsTable } from "@workspace/db";
import { optionalAuth } from "../lib/session";

const router: IRouter = Router();

async function buildPostResponse(posts: any[], userId: number | null) {
  if (!posts.length) return [];

  const postIds = posts.map((p) => p.id);

  // Save counts
  const saveCounts = await db
    .select({ postId: savesTable.postId, count: sql<number>`count(*)::int` })
    .from(savesTable)
    .where(inArray(savesTable.postId, postIds))
    .groupBy(savesTable.postId);
  const saveCountMap = new Map(saveCounts.map((s) => [s.postId, s.count]));

  // Comment counts
  const { commentsTable } = await import("@workspace/db");
  const commentCounts = await db
    .select({ postId: commentsTable.postId, count: sql<number>`count(*)::int` })
    .from(commentsTable)
    .where(inArray(commentsTable.postId, postIds))
    .groupBy(commentsTable.postId);
  const commentCountMap = new Map(commentCounts.map((c) => [c.postId, c.count]));

  // User saves
  let userSaveSet = new Set<number>();
  if (userId) {
    const userSaves = await db
      .select({ postId: savesTable.postId })
      .from(savesTable)
      .where(and(eq(savesTable.userId, userId), inArray(savesTable.postId, postIds)));
    userSaveSet = new Set(userSaves.map((s) => s.postId));
  }

  // Creators
  const creatorIds = [...new Set(posts.map((p) => p.creatorId))];
  const creators = await db.select().from(usersTable).where(inArray(usersTable.id, creatorIds));
  const creatorMap = new Map(creators.map((c) => [c.id, c]));

  return posts.map((p) => {
    const creator = creatorMap.get(p.creatorId);
    return {
      id: p.id,
      creatorId: p.creatorId,
      creatorUsername: creator?.username ?? "unknown",
      creatorAvatarUrl: creator?.avatarUrl ?? null,
      type: p.type,
      title: p.title,
      caption: p.caption ?? null,
      mediaUrl: p.mediaUrl ?? null,
      thumbnailUrl: p.thumbnailUrl ?? null,
      city: p.city ?? null,
      cuisineTag: p.cuisineTag ?? null,
      dietaryTag: p.dietaryTag ?? null,
      difficulty: p.difficulty ?? null,
      prepTime: p.prepTime ?? null,
      savesCount: saveCountMap.get(p.id) ?? 0,
      commentsCount: commentCountMap.get(p.id) ?? 0,
      isSaved: userSaveSet.has(p.id),
      createdAt: p.createdAt.toISOString(),
    };
  });
}

function getPrimaryAction(type: string): string {
  if (type === "battle") return "vote";
  if (type === "recipe") return "save";
  if (type === "challenge_entry") return "vote";
  if (type === "roundup") return "save";
  return "share";
}

router.get("/feed", optionalAuth, async (req, res): Promise<void> => {
  const params = GetFeedQueryParams.safeParse(req.query);
  const limit = params.success ? (params.data.limit ?? 10) : 10;
  const cursor = params.success ? (params.data.cursor ?? null) : null;
  const userId = (req as any).user?.id ?? null;

  const whereClause = cursor ? lt(postsTable.id, cursor) : undefined;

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

  // Get battles for battle posts
  const battlePostIds = enriched.filter((p) => p.type === "battle").map((p) => p.id);
  let battleMap = new Map<number, any>();
  if (battlePostIds.length > 0) {
    const battles = await db.select().from(battlesTable).where(inArray(battlesTable.postId, battlePostIds));
    for (const b of battles) {
      const aVotes = await db.select({ count: sql<number>`count(*)::int` }).from(votesTable).where(and(eq(votesTable.battleId, b.id), eq(votesTable.selectedSide, "a")));
      const bVotes = await db.select({ count: sql<number>`count(*)::int` }).from(votesTable).where(and(eq(votesTable.battleId, b.id), eq(votesTable.selectedSide, "b")));
      const aCount = aVotes[0]?.count ?? 0;
      const bCount = bVotes[0]?.count ?? 0;

      let userVote = null;
      if (userId) {
        const [uv] = await db.select().from(votesTable).where(and(eq(votesTable.battleId, b.id), eq(votesTable.userId, userId)));
        userVote = uv?.selectedSide ?? null;
      }

      const post = enriched.find((p) => p.id === b.postId);
      battleMap.set(b.postId, {
        id: b.id,
        postId: b.postId,
        post: post ?? null,
        sideALabel: b.sideALabel,
        sideBLabel: b.sideBLabel,
        sideAMediaUrl: b.sideAMediaUrl,
        sideBMediaUrl: b.sideBMediaUrl,
        battleType: b.battleType,
        votingEndsAt: b.votingEndsAt?.toISOString() ?? null,
        revealMode: b.revealMode,
        winnerSide: b.winnerSide ?? null,
        status: b.status,
        sideAVotes: aCount,
        sideBVotes: bCount,
        totalVotes: aCount + bCount,
        userVote,
      });
    }
  }

  const items = enriched.map((p) => ({
    post: p,
    battle: battleMap.get(p.id) ?? undefined,
    primaryAction: getPrimaryAction(p.type),
  }));

  res.json(GetFeedResponse.parse({ items, nextCursor }));
});

router.get("/explore", optionalAuth, async (req, res): Promise<void> => {
  const params = GetExploreQueryParams.safeParse(req.query);
  const limit = params.success ? (params.data.limit ?? 12) : 12;
  const cursor = params.success ? (params.data.cursor ?? null) : null;
  const q = params.success ? (params.data.q ?? null) : null;
  const tag = params.success ? (params.data.tag ?? null) : null;
  const type = params.success ? (params.data.type ?? null) : null;
  const userId = (req as any).user?.id ?? null;

  const conditions = [];
  if (cursor) conditions.push(lt(postsTable.id, cursor));
  if (type) conditions.push(eq(postsTable.type, type));
  if (tag) conditions.push(or(eq(postsTable.cuisineTag, tag), eq(postsTable.dietaryTag, tag), eq(postsTable.city, tag)));
  if (q) conditions.push(or(ilike(postsTable.title, `%${q}%`), ilike(postsTable.caption, `%${q}%`)));

  const whereClause = conditions.length > 0 ? and(...conditions) : undefined;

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
  const items = enriched.map((p) => ({ post: p, primaryAction: getPrimaryAction(p.type) }));

  res.json(GetExploreResponse.parse({ items, nextCursor }));
});

router.get("/explore/shelves", optionalAuth, async (req, res): Promise<void> => {
  const userId = (req as any).user?.id ?? null;

  const [trendingPosts, battlePosts, recipePosts, dishPosts] = await Promise.all([
    db.select().from(postsTable).orderBy(desc(postsTable.createdAt)).limit(6),
    db.select().from(postsTable).where(eq(postsTable.type, "battle")).orderBy(desc(postsTable.createdAt)).limit(6),
    db.select().from(postsTable).where(eq(postsTable.type, "recipe")).orderBy(desc(postsTable.createdAt)).limit(6),
    db.select().from(postsTable).where(eq(postsTable.type, "dish")).orderBy(desc(postsTable.createdAt)).limit(6),
  ]);

  const allPosts = [...new Map([...trendingPosts, ...battlePosts, ...recipePosts, ...dishPosts].map((p) => [p.id, p])).values()];
  const enriched = await buildPostResponse(allPosts, userId);
  const enrichedMap = new Map(enriched.map((p) => [p.id, p]));

  const shelves = [
    {
      id: "trending",
      title: "Trending Now",
      type: "mixed",
      items: trendingPosts.map((p) => enrichedMap.get(p.id)!).filter(Boolean),
    },
    {
      id: "battles",
      title: "Hot Battles",
      type: "battle",
      items: battlePosts.map((p) => enrichedMap.get(p.id)!).filter(Boolean),
    },
    {
      id: "recipes",
      title: "Save-Worthy Recipes",
      type: "recipe",
      items: recipePosts.map((p) => enrichedMap.get(p.id)!).filter(Boolean),
    },
    {
      id: "dishes",
      title: "Dishes Worth Trying",
      type: "dish",
      items: dishPosts.map((p) => enrichedMap.get(p.id)!).filter(Boolean),
    },
  ];

  res.json(GetExploreShelvesResponse.parse({ shelves }));
});

router.get("/trending", async (_req, res): Promise<void> => {
  const posts = await db.select().from(postsTable).orderBy(desc(postsTable.createdAt)).limit(6);
  const enriched = await buildPostResponse(posts, null);

  const tagCounts: Record<string, number> = {};
  for (const p of posts) {
    if (p.cuisineTag) tagCounts[p.cuisineTag] = (tagCounts[p.cuisineTag] ?? 0) + 1;
    if (p.dietaryTag) tagCounts[p.dietaryTag] = (tagCounts[p.dietaryTag] ?? 0) + 1;
  }

  // Add static trending tags if not enough
  const staticTags = ["High protein", "Cheap meals", "Date night", "Air fryer", "BBQ", "Desserts", "Toronto", "Meal prep", "1v1 Battle", "Fine dining", "Street food"];
  for (const t of staticTags) {
    if (!tagCounts[t]) tagCounts[t] = Math.floor(Math.random() * 500) + 50;
  }

  const tags = Object.entries(tagCounts)
    .map(([tag, postCount]) => ({ tag, postCount }))
    .sort((a, b) => b.postCount - a.postCount)
    .slice(0, 11);

  res.json(GetTrendingResponse.parse({ tags, posts: enriched }));
});

router.post("/events", async (req, res): Promise<void> => {
  const parsed = TrackEventBody.safeParse(req.body);
  if (!parsed.success) {
    res.sendStatus(204);
    return;
  }
  const userId = (req as any).user?.id ?? null;
  await db.insert(feedEventsTable).values({
    userId,
    postId: parsed.data.postId,
    eventType: parsed.data.eventType,
    watchSeconds: parsed.data.watchSeconds ?? null,
  }).catch(() => {}); // silent fail for tracking
  res.sendStatus(204);
});

export { buildPostResponse };
export default router;
