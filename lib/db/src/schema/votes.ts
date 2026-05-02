import { pgTable, serial, integer, text, timestamp, uniqueIndex } from "drizzle-orm/pg-core";
import { submissionsTable } from "./submissions";
import { usersTable } from "./users";

export const votesTable = pgTable("votes", {
  id: serial("id").primaryKey(),
  submissionId: integer("submission_id").notNull().references(() => submissionsTable.id),
  userId: text("user_id").notNull().references(() => usersTable.id),
  // PDF#4 §4 — Elite voters carry 5x weight. Stamped at vote-cast time so
  // a voter who later loses Elite status doesn't retroactively lose
  // points already paid to the author of the plate they upvoted.
  weight: integer("weight").notNull().default(1),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => ({
  uniqueVote: uniqueIndex("votes_submission_user_unique").on(t.submissionId, t.userId),
}));

export type Vote = typeof votesTable.$inferSelect;
