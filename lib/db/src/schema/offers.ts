import { pgTable, serial, text, integer, boolean, timestamp, index } from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";
import { usersTable } from "./users";

// PDF#3 §4: The "Offer Slab" — a CMS module Master Architects use to
// monetize their leaderboard (digital products, paid sessions). Stored
// per-user; rendered on every Arena they founded. Price is stored as a
// free-form label (e.g. "$25", "Free", "$10/mo") so we don't need full
// payment-processor scaffolding to ship the surface.
export const offersTable = pgTable(
  "offers",
  {
    id: serial("id").primaryKey(),
    userId: text("user_id").notNull().references(() => usersTable.id),
    title: text("title").notNull(),
    description: text("description").notNull().default(""),
    priceLabel: text("price_label").notNull().default(""),
    actionUrl: text("action_url").notNull(),
    kind: text("kind").notNull().default("digital"),
    active: boolean("active").notNull().default(true),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date()),
  },
  (t) => ({
    userActiveIdx: index("offers_user_active_idx").on(t.userId, t.active, sql`created_at DESC`),
  }),
);

export type Offer = typeof offersTable.$inferSelect;
