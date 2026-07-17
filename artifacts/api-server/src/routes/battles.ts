import { Router, type IRouter } from "express";
import { desc, eq, and, sql, lt } from "drizzle-orm";
import { db, battlesTable, votesTable, postsTable, usersTable } from "@workspace/db";
import {
  GetBattlesQueryParams, GetBattlesResponse, CreateBattleBody, CreateBattleResponse,
  GetBattleParams, GetBattleResponse, VoteBattleParams, VoteBattleBody, VoteBattleResponse,
  GetBattleLeaderboardResponse,
} from "@workspace/api-zod";
import { requireAuth, optionalAuth } from "../lib/session";
import { buildPostResponse } from "./feed";

const router: IRouter = Router();

async function getBattleDetail(battleId: number, userId: number | null) {
  const [battle] = await db.select().from(battlesTable).where(eq(battlesTable.id, battleId));
  if (!battle) return null;

  const [aVotesRes] = await db.select({ count: sql<number>`count(*)::int` }).from(votesTable).where(and(eq(votesTable.battleId, battle.id), eq(votesTable.selectedSide, "a")));
  const [bVotesRes] = await db.select({ count: sql<number>`count(*)::int` }).from(votesTable).where(and(eq(votesTable.battleId, battle.id), eq(votesTable.selectedSide, "b")));
  const aCount = aVotesRes?.count ?? 0;
  const bCount = bVotesRes?.count ?? 0;

  let userVote: string | null = null;
  if (userId) {
    const [uv] = await db.select().from(votesTable).where(and(eq(votesTable.battleId, battle.id), eq(votesTable.userId, userId)));
    userVote = uv?.selectedSide ?? null;
  }

  const [post] = await db.select().from(postsTable).where(eq(postsTable.id, battle.postId));
  const [enrichedPost] = post ? await buildPostResponse([post], userId) : [null];

  return {
    id: battle.id,
    postId: battle.postId,
    post: enrichedPost,
    sideALabel: battle.sideALabel,
    sideBLabel: battle.sideBLabel,
    sideAMediaUrl: battle.sideAMediaUrl ?? null,
    sideBMediaUrl: battle.sideBMediaUrl ?? null,
    battleType: battle.battleType,
    votingEndsAt: battle.votingEndsAt?.toISOString() ?? null,
    revealMode: battle.revealMode,
    winnerSide: battle.winnerSide ?? null,
    status: battle.status,
    sideAVotes: aCount,
    sideBVotes: bCount,
    totalVotes: aCount + bCount,
    userVote,
  };
}

router.get("/battles/leaderboard", async (_req, res): Promise<void> => {
  // Group wins by creator
  const winnerBattles = await db
    .select({ creatorId: postsTable.creatorId, wins: sql<number>`count(*)::int` })
    .from(battlesTable)
    .innerJoin(postsTable, eq(battlesTable.postId, postsTable.id))
    .where(sql`${battlesTable.winnerSide} is not null`)
    .groupBy(postsTable.creatorId)
    .orderBy(sql`count(*) desc`)
    .limit(10);

  const entries = await Promise.all(winnerBattles.map(async (w, i) => {
    const [user] = await db.select().from(usersTable).where(eq(usersTable.id, w.creatorId));
    return {
      userId: w.creatorId,
      username: user?.username ?? "unknown",
      avatarUrl: user?.avatarUrl ?? null,
      battleWins: w.wins,
      rank: i + 1,
    };
  }));

  res.json(GetBattleLeaderboardResponse.parse(entries));
});

router.get("/battles", optionalAuth, async (req, res): Promise<void> => {
  const params = GetBattlesQueryParams.safeParse(req.query);
  const limit = params.success ? (params.data.limit ?? 12) : 12;
  const cursor = params.success ? (params.data.cursor ?? null) : null;
  const status = params.success ? (params.data.status ?? null) : null;
  const userId = (req as any).user?.id ?? null;

  const conditions = [];
  if (cursor) conditions.push(lt(battlesTable.id, cursor));
  if (status) conditions.push(eq(battlesTable.status, status));

  const { and: drizzleAnd } = await import("drizzle-orm");
  const whereClause = conditions.length > 0 ? drizzleAnd(...conditions) : undefined;

  const battles = await db.select().from(battlesTable).where(whereClause).orderBy(desc(battlesTable.createdAt)).limit(limit + 1);
  const hasMore = battles.length > limit;
  const slice = hasMore ? battles.slice(0, limit) : battles;
  const nextCursor = hasMore ? slice[slice.length - 1].id : null;

  const items = await Promise.all(slice.map((b) => getBattleDetail(b.id, userId)));
  res.json(GetBattlesResponse.parse({ items: items.filter(Boolean), nextCursor }));
});

router.post("/battles", requireAuth, async (req, res): Promise<void> => {
  const parsed = CreateBattleBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const durationHours = parsed.data.votingDurationHours ?? 24;
  const votingEndsAt = new Date(Date.now() + durationHours * 60 * 60 * 1000);

  const [battle] = await db.insert(battlesTable).values({
    postId: parsed.data.postId,
    sideALabel: parsed.data.sideALabel,
    sideBLabel: parsed.data.sideBLabel,
    sideAMediaUrl: parsed.data.sideAMediaUrl ?? null,
    sideBMediaUrl: parsed.data.sideBMediaUrl ?? null,
    battleType: parsed.data.battleType,
    votingEndsAt,
    revealMode: parsed.data.revealMode,
    status: "active",
  }).returning();

  const userId = (req as any).user?.id ?? null;
  const detail = await getBattleDetail(battle.id, userId);
  res.status(201).json(CreateBattleResponse.parse(detail));
});

router.get("/battles/:id", optionalAuth, async (req, res): Promise<void> => {
  const params = GetBattleParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: "Invalid id" });
    return;
  }
  const userId = (req as any).user?.id ?? null;
  const detail = await getBattleDetail(params.data.id, userId);
  if (!detail) {
    res.status(404).json({ error: "Battle not found" });
    return;
  }
  res.json(GetBattleResponse.parse(detail));
});

router.post("/battles/:id/vote", requireAuth, async (req, res): Promise<void> => {
  const params = VoteBattleParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: "Invalid id" });
    return;
  }
  const body = VoteBattleBody.safeParse(req.body);
  if (!body.success) {
    res.status(400).json({ error: body.error.message });
    return;
  }

  const user = (req as any).user;
  const battleId = params.data.id;

  const [existing] = await db.select().from(votesTable).where(and(eq(votesTable.battleId, battleId), eq(votesTable.userId, user.id)));
  if (existing) {
    res.status(409).json({ error: "Already voted" });
    return;
  }

  await db.insert(votesTable).values({
    battleId,
    userId: user.id,
    selectedSide: body.data.side,
  });

  const detail = await getBattleDetail(battleId, user.id);
  res.json(VoteBattleResponse.parse(detail));
});

export default router;
