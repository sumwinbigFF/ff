import { pgTable, serial, text, integer, timestamp, uniqueIndex, index } from "drizzle-orm/pg-core";
import { challengesTable } from "./challenges";
import { usersTable } from "./users";

// Outings & Community spec §2 — cooking events (in-person or virtual).
// An outing optionally links to a challenge so the post-event recap can
// flow back into the next battle. Hosting is gated to Pro/Elite at the
// route layer (not the schema) so admin tooling can still seed events.
export const outingsTable = pgTable(
  "outings",
  {
    id: serial("id").primaryKey(),
    title: text("title").notNull(),
    description: text("description").notNull().default(""),
    kind: text("kind").notNull().default("virtual"),
    location: text("location"),
    startsAt: timestamp("starts_at", { withTimezone: true }).notNull(),
    endsAt: timestamp("ends_at", { withTimezone: true }),
    hostUserId: text("host_user_id").notNull().references(() => usersTable.id),
    linkedChallengeId: integer("linked_challenge_id").references(() => challengesTable.id),
    coverImage: text("cover_image"),
    visibility: text("visibility").notNull().default("public"),
    capacity: integer("capacity"),
    status: text("status").notNull().default("scheduled"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow().$onUpdate(() => new Date()),
  },
  (t) => ({
    upcomingIdx: index("outings_upcoming_idx").on(t.startsAt),
    hostIdx: index("outings_host_idx").on(t.hostUserId),
  }),
);

export type Outing = typeof outingsTable.$inferSelect;

export const outingAttendeesTable = pgTable(
  "outing_attendees",
  {
    id: serial("id").primaryKey(),
    outingId: integer("outing_id").notNull().references(() => outingsTable.id),
    userId: text("user_id").notNull().references(() => usersTable.id),
    joinedAt: timestamp("joined_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => ({
    uniqAttendee: uniqueIndex("outing_attendees_uq").on(t.outingId, t.userId),
    byOuting: index("outing_attendees_outing_idx").on(t.outingId),
  }),
);

export type OutingAttendee = typeof outingAttendeesTable.$inferSelect;
