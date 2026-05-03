import { pgTable, text, serial, integer, numeric, timestamp, boolean } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";
import { challengesTable } from "./challenges";
import { usersTable } from "./users";

export const submissionsTable = pgTable("submissions", {
  id: serial("id").primaryKey(),
  challengeId: integer("challenge_id").notNull().references(() => challengesTable.id),
  userId: text("user_id").notNull().references(() => usersTable.id),
  // Nullable: judges can submit a verdict (expertBlurb) without a plate photo.
  // Cooks (founder/partner) still always supply a mediaUrl client-side.
  mediaUrl: text("media_url"),
  caption: text("caption").notNull(),
  cost: numeric("cost", { precision: 10, scale: 2 }),
  ingredients: text("ingredients"),
  // PDF "Scoring & Submission Engine" §5 — auditable scoring inputs:
  //   has_process_cuts + has_final_result drive the 25pt Creation bonus,
  //   expert_blurb (≤7 words) drives the 25pt Engagement bonus.
  hasProcessCuts: boolean("has_process_cuts").notNull().default(false),
  hasFinalResult: boolean("has_final_result").notNull().default(false),
  expertBlurb: text("expert_blurb"),
  // Computed once on insert — base 50 + blurb 25 + process 25 = 100 max.
  // Mirrored to `pointsEarned` for back-compat with leaderboard math, and
  // also added to the user's running points balance.
  totalScore: integer("total_score").notNull().default(50),
  pointsEarned: integer("points_earned").notNull().default(5),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const insertSubmissionSchema = createInsertSchema(submissionsTable).omit({ id: true, createdAt: true });
export type InsertSubmission = z.infer<typeof insertSubmissionSchema>;
export type Submission = typeof submissionsTable.$inferSelect;
