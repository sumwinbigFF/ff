import { pgTable, text, serial, integer, timestamp, uniqueIndex } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";
import { challengesTable } from "./challenges";
import { usersTable } from "./users";

// PDF#4 §2 — "Expert Blurbs" are 7-word-max community wisdom snippets
// attached to each Arena. The body cap is enforced server-side via
// validateBlurb(); the column is plain text to keep migrations cheap.
// vote_count is denormalized for cheap feed reads — it's recomputed in
// the same transaction as every blurb_vote insert/delete so the cached
// number stays exact.
export const expertBlurbsTable = pgTable(
  "expert_blurbs",
  {
    id: serial("id").primaryKey(),
    challengeId: integer("challenge_id").notNull().references(() => challengesTable.id),
    authorUserId: text("author_user_id").notNull().references(() => usersTable.id),
    body: text("body").notNull(),
    voteCount: integer("vote_count").notNull().default(0),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => ({
    // One blurb per author per arena — no duplicate spam.
    uniqAuthorPerChallenge: uniqueIndex("expert_blurbs_chal_author_uq").on(
      t.challengeId,
      t.authorUserId,
    ),
  }),
);

export const insertExpertBlurbSchema = createInsertSchema(expertBlurbsTable).omit({
  id: true,
  voteCount: true,
  createdAt: true,
});
export type InsertExpertBlurb = z.infer<typeof insertExpertBlurbSchema>;
export type ExpertBlurb = typeof expertBlurbsTable.$inferSelect;

// Per-voter row so we can both upvote AND remove an upvote, and so the
// 5x Elite weight (PDF#4 §4) can be stamped at the moment the vote is
// cast (not retroactively if the voter loses Elite later).
export const expertBlurbVotesTable = pgTable(
  "expert_blurb_votes",
  {
    id: serial("id").primaryKey(),
    blurbId: integer("blurb_id").notNull().references(() => expertBlurbsTable.id),
    voterUserId: text("voter_user_id").notNull().references(() => usersTable.id),
    weight: integer("weight").notNull().default(1),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => ({
    uniqVoterPerBlurb: uniqueIndex("expert_blurb_votes_blurb_voter_uq").on(
      t.blurbId,
      t.voterUserId,
    ),
  }),
);

export type ExpertBlurbVote = typeof expertBlurbVotesTable.$inferSelect;
