import { pgTable, serial, integer, text, timestamp } from "drizzle-orm/pg-core";
import { submissionsTable } from "./submissions";
import { usersTable } from "./users";

export const votesTable = pgTable("votes", {
  id: serial("id").primaryKey(),
  submissionId: integer("submission_id").notNull().references(() => submissionsTable.id),
  userId: text("user_id").notNull().references(() => usersTable.id),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export type Vote = typeof votesTable.$inferSelect;
