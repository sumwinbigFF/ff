import { Router, type IRouter } from "express";
import { db, usersTable, challengesTable, vibePlansTable } from "@workspace/db";
import { eq, and, desc, sql } from "drizzle-orm";
import {
  UpsertVibePlanParams,
  UpsertVibePlanBody,
  UpsertVibePlanResponse,
  CompleteVibePlanParams,
  CompleteVibePlanResponse,
  ListMyVibePlansResponse,
} from "@workspace/api-zod";
import { isElite } from "../lib/elite";
import { canAccessChallenge, loadAccessibleChallenge } from "../lib/privateAccess";
import {
  geocode, fetchDailyForecast, buildVibeReport, type VibeReport,
} from "../lib/weather";

const router: IRouter = Router();

// PDF#5 §1 — only allow target_date today..today+30. Past dates make no
// vibe sense; far-future dates outrun Open-Meteo's 16-day window and just
// confuse the user with a "weather unavailable" report.
const MAX_HORIZON_DAYS = 30;

function isValidTargetDate(s: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const target = new Date(`${s}T00:00:00Z`).getTime();
  if (Number.isNaN(target)) return false;
  // Client computes "today" in the browser's local timezone; server runs
  // in UTC. To prevent users east-of-UTC (or west, depending on the hour)
  // from tripping on a same-day plan, we accept anything from "yesterday
  // UTC" through today+30. The 1-day floor covers every timezone offset.
  const today = new Date();
  const todayUtc = Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate());
  const floor = todayUtc - 86_400_000;
  const horizon = todayUtc + MAX_HORIZON_DAYS * 86_400_000;
  return target >= floor && target <= horizon;
}

async function shapePlan(
  planId: number,
  userId: string,
): Promise<typeof UpsertVibePlanResponse._type | null> {
  const [row] = await db
    .select({
      id: vibePlansTable.id,
      challengeId: vibePlansTable.challengeId,
      challengeTitle: challengesTable.title,
      targetDate: vibePlansTable.targetDate,
      locationLabel: vibePlansTable.locationLabel,
      report: vibePlansTable.weatherVibeReport,
      completedAt: vibePlansTable.completedAt,
      ticketAwarded: vibePlansTable.ticketAwarded,
      createdAt: vibePlansTable.createdAt,
      planUserId: vibePlansTable.userId,
    })
    .from(vibePlansTable)
    .innerJoin(challengesTable, eq(challengesTable.id, vibePlansTable.challengeId))
    .where(eq(vibePlansTable.id, planId))
    .limit(1);
  if (!row || row.planUserId !== userId) return null;
  return UpsertVibePlanResponse.parse({
    id: row.id,
    challengeId: row.challengeId,
    challengeTitle: row.challengeTitle,
    targetDate: row.targetDate,
    locationLabel: row.locationLabel,
    report: row.report as VibeReport,
    completedAt: row.completedAt,
    ticketAwarded: row.ticketAwarded,
    createdAt: row.createdAt,
  });
}

import { requireClaimed } from "../middlewares/requireClaimed";
router.post("/challenges/:id/vibe-plan", requireClaimed, async (req, res): Promise<void> => {
  const params = UpsertVibePlanParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }
  const body = UpsertVibePlanBody.safeParse(req.body);
  if (!body.success) {
    res.status(400).json({ error: body.error.message });
    return;
  }
  if (!isValidTargetDate(body.data.targetDate)) {
    res.status(400).json({ error: "Target date must be within the next 30 days." });
    return;
  }

  const c = await loadAccessibleChallenge(params.data.id);
  if (!c) {
    res.status(404).json({ error: "Challenge not found" });
    return;
  }
  if (!canAccessChallenge(req, res, c)) {
    res.status(403).json({ error: "This is a private feud — invite required." });
    return;
  }

  const [me] = await db
    .select({ proArchitect: usersTable.proArchitect, proUntil: usersTable.proUntil, eliteUntil: usersTable.eliteUntil, masterArchitect: usersTable.masterArchitect })
    .from(usersTable)
    .where(eq(usersTable.id, req.userId))
    .limit(1);
  const elite = isElite(me ?? null);

  // Geocode → forecast → report. All three fail open: we still record the
  // plan with a "weather unavailable" placeholder so the user can come
  // back later, mark cooked, and (if Elite) still earn their Ticket.
  const geo = await geocode(body.data.locationLabel);
  const lat = geo?.lat ?? 0;
  const lon = geo?.lon ?? 0;
  const forecast = geo ? await fetchDailyForecast(lat, lon, body.data.targetDate) : null;
  const report = buildVibeReport(forecast, elite);

  const [row] = await db
    .insert(vibePlansTable)
    .values({
      userId: req.userId,
      challengeId: params.data.id,
      targetDate: body.data.targetDate,
      locationLabel: geo?.label ?? body.data.locationLabel,
      lat,
      lon,
      weatherVibeReport: report,
    })
    .onConflictDoUpdate({
      target: [vibePlansTable.userId, vibePlansTable.challengeId],
      // Re-planning lets a user shift the day or location, and resets
      // completedAt so they can mark cooked again on the new date — but
      // ticket_awarded is **never** reset. Tickets are once-per-(user,
      // challenge) lifetime; without this guard, a user could re-plan +
      // re-complete the same arena unlimited times to mint tickets.
      set: {
        targetDate: body.data.targetDate,
        locationLabel: geo?.label ?? body.data.locationLabel,
        lat,
        lon,
        weatherVibeReport: report,
        completedAt: null,
      },
    })
    .returning({ id: vibePlansTable.id });

  const shaped = await shapePlan(row.id, req.userId);
  if (!shaped) {
    res.status(500).json({ error: "Plan persisted but could not be re-read." });
    return;
  }
  res.json(shaped);
});

router.get("/me/vibe-plans", async (req, res): Promise<void> => {
  const rows = await db
    .select({
      id: vibePlansTable.id,
      challengeId: vibePlansTable.challengeId,
      challengeTitle: challengesTable.title,
      targetDate: vibePlansTable.targetDate,
      locationLabel: vibePlansTable.locationLabel,
      report: vibePlansTable.weatherVibeReport,
      completedAt: vibePlansTable.completedAt,
      ticketAwarded: vibePlansTable.ticketAwarded,
      createdAt: vibePlansTable.createdAt,
    })
    .from(vibePlansTable)
    .innerJoin(challengesTable, eq(challengesTable.id, vibePlansTable.challengeId))
    .where(eq(vibePlansTable.userId, req.userId))
    .orderBy(desc(vibePlansTable.createdAt));

  const [me] = await db
    .select({ fineFeudTickets: usersTable.fineFeudTickets })
    .from(usersTable)
    .where(eq(usersTable.id, req.userId))
    .limit(1);

  res.json(ListMyVibePlansResponse.parse({
    items: rows.map((r) => ({
      id: r.id,
      challengeId: r.challengeId,
      challengeTitle: r.challengeTitle,
      targetDate: r.targetDate,
      locationLabel: r.locationLabel,
      report: r.report as VibeReport,
      completedAt: r.completedAt,
      ticketAwarded: r.ticketAwarded,
      createdAt: r.createdAt,
    })),
    fineFeudTickets: me?.fineFeudTickets ?? 0,
  }));
});

router.post("/vibe-plans/:id/complete", requireClaimed, async (req, res): Promise<void> => {
  const params = CompleteVibePlanParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }
  const [plan] = await db
    .select()
    .from(vibePlansTable)
    .where(eq(vibePlansTable.id, params.data.id))
    .limit(1);
  if (!plan) {
    res.status(404).json({ error: "Plan not found" });
    return;
  }
  if (plan.userId !== req.userId) {
    res.status(403).json({ error: "Not your plan" });
    return;
  }

  const [me] = await db
    .select({ proArchitect: usersTable.proArchitect, proUntil: usersTable.proUntil, eliteUntil: usersTable.eliteUntil, masterArchitect: usersTable.masterArchitect })
    .from(usersTable)
    .where(eq(usersTable.id, req.userId))
    .limit(1);
  const elite = isElite(me ?? null);

  // PDF#5 §2 — Ticket award is once-per-plan and Elite-only. We use the
  // ticket_awarded counter both as the "did we already credit?" flag AND
  // the increment guard so a double-click can never grant 2 tickets.
  await db.transaction(async (tx) => {
    const [updated] = await tx
      .update(vibePlansTable)
      .set({
        completedAt: plan.completedAt ?? new Date(),
        ticketAwarded: elite && plan.ticketAwarded === 0 ? 1 : plan.ticketAwarded,
      })
      .where(and(
        eq(vibePlansTable.id, params.data.id),
        // Defensive: only credit when ticket_awarded is still 0.
        eq(vibePlansTable.ticketAwarded, plan.ticketAwarded),
      ))
      .returning({ ticketAwarded: vibePlansTable.ticketAwarded });

    if (elite && plan.ticketAwarded === 0 && updated?.ticketAwarded === 1) {
      await tx
        .update(usersTable)
        .set({ fineFeudTickets: sql`${usersTable.fineFeudTickets} + 1` })
        .where(eq(usersTable.id, req.userId));
    }
  });

  const shaped = await shapePlan(params.data.id, req.userId);
  if (!shaped) {
    res.status(500).json({ error: "Plan completed but could not be re-read." });
    return;
  }
  res.json(CompleteVibePlanResponse.parse(shaped));
});

export default router;
