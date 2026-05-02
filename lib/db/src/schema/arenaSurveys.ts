import { pgTable, serial, integer, text, timestamp, uniqueIndex } from "drizzle-orm/pg-core";
import { challengesTable } from "./challenges";
import { usersTable } from "./users";

// PDF#2 spec §5: "The 'Results' page must display a 'Claim Final Points'
// button that opens a simple 3-question survey." One row per (challenge, user)
// — uniqueness gives us idempotent +50 awards: re-submitting the same survey
// is a no-op via `onConflictDoNothing`.
export const arenaSurveysTable = pgTable(
  "arena_surveys",
  {
    id: serial("id").primaryKey(),
    challengeId: integer("challenge_id").notNull().references(() => challengesTable.id),
    userId: text("user_id").notNull().references(() => usersTable.id),
    q1: text("q1"),
    q2: text("q2"),
    q3: text("q3"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => ({
    uniqPerUser: uniqueIndex("arena_surveys_challenge_user_uniq").on(t.challengeId, t.userId),
  }),
);

export type ArenaSurvey = typeof arenaSurveysTable.$inferSelect;
