import { pgTable, text, integer, timestamp, uniqueIndex, serial } from "drizzle-orm/pg-core";
import { usersTable } from "./users";
import { challengesTable } from "./challenges";

// PDF#6 — Pantry/Get-Ingredients click is a conversion-to-revenue tracking
// point. We persist one row per (user, challenge) so the Get-Ingredients tile
// can be tapped repeatedly without inflating the funnel; the ON CONFLICT
// pathway turns the second tap into a no-op while still bumping the click
// counter so we know how engaged the user is on a given Arena.
export const pantryClicksTable = pgTable(
  "pantry_clicks",
  {
    id: serial("id").primaryKey(),
    userId: text("user_id").notNull().references(() => usersTable.id),
    challengeId: integer("challenge_id").notNull().references(() => challengesTable.id),
    sponsorName: text("sponsor_name"),
    clickCount: integer("click_count").notNull().default(1),
    firstClickAt: timestamp("first_click_at", { withTimezone: true }).notNull().defaultNow(),
    lastClickAt: timestamp("last_click_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => ({
    pantryClicksUserChallengeUq: uniqueIndex("pantry_clicks_user_challenge_uq")
      .on(t.userId, t.challengeId),
  }),
);

export type PantryClick = typeof pantryClicksTable.$inferSelect;
