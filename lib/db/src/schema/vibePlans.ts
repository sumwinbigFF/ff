import {
  pgTable, text, serial, integer, timestamp, doublePrecision, jsonb, uniqueIndex,
} from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";
import { challengesTable } from "./challenges";
import { usersTable } from "./users";

// PDF#5 §1/§3 — "Vibe-Check" scheduler. Captures the user's intent to
// actually cook a saved hack on a specific day, plus a snapshot of the
// weather-vibe advice we showed them at plan time. We store the report
// so the planner page can re-render the same advice without re-pinging
// Open-Meteo for every list view.
export const vibePlansTable = pgTable(
  "vibe_plans",
  {
    id: serial("id").primaryKey(),
    userId: text("user_id").notNull().references(() => usersTable.id),
    challengeId: integer("challenge_id").notNull().references(() => challengesTable.id),
    // Stored as a date-only string (YYYY-MM-DD) — the vibe is daily, not
    // hourly, and timezone math gets messier the moment we promote it to
    // a full timestamp. Open-Meteo also returns daily aggregates.
    targetDate: text("target_date").notNull(),
    locationLabel: text("location_label").notNull(),
    lat: doublePrecision("lat").notNull(),
    lon: doublePrecision("lon").notNull(),
    // VibeReport JSON — see lib/weather.ts for the shape.
    weatherVibeReport: jsonb("weather_vibe_report").notNull(),
    completedAt: timestamp("completed_at", { withTimezone: true }),
    // Set when an Elite user marks a plan complete and earns a Ticket;
    // prevents double-awarding the same plan on repeat clicks.
    ticketAwarded: integer("ticket_awarded").notNull().default(0),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => ({
    // One plan per user per arena — re-planning replaces (handled in route).
    uniqUserPerChallenge: uniqueIndex("vibe_plans_user_chal_uq").on(
      t.userId,
      t.challengeId,
    ),
  }),
);

export const insertVibePlanSchema = createInsertSchema(vibePlansTable).omit({
  id: true,
  createdAt: true,
  completedAt: true,
  ticketAwarded: true,
});
export type InsertVibePlan = z.infer<typeof insertVibePlanSchema>;
export type VibePlan = typeof vibePlansTable.$inferSelect;
