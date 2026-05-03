import { pgTable, text, timestamp } from "drizzle-orm/pg-core";

// PDF#6 — Stripe webhook idempotency. Stripe retries deliveries; we MUST NOT
// credit the same checkout twice. The webhook does
//   INSERT INTO processed_stripe_events (event_id) VALUES (...) ON CONFLICT DO NOTHING RETURNING event_id
// and only credits when the insert affected a row.
export const processedStripeEventsTable = pgTable("processed_stripe_events", {
  eventId: text("event_id").primaryKey(),
  processedAt: timestamp("processed_at", { withTimezone: true }).notNull().defaultNow(),
});

export type ProcessedStripeEvent = typeof processedStripeEventsTable.$inferSelect;
