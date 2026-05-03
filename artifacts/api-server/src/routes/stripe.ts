import { Router, type IRouter, type Request } from "express";
import express from "express";
import Stripe from "stripe";
import { db, usersTable } from "@workspace/db";
import { eq, sql } from "drizzle-orm";
import { logger } from "../lib/logger";

// PDF#6 — Bagel ($5 / +30d Vibe+) and Eclair ($10 / +30d Elite). Lazy
// init so the server still boots when STRIPE_SECRET_KEY isn't set yet —
// callers get a friendly 503 until the key lands.
let _stripe: Stripe | null = null;
function getStripe(): Stripe | null {
  if (_stripe) return _stripe;
  const key = process.env.STRIPE_SECRET_KEY;
  if (!key) return null;
  _stripe = new Stripe(key);
  return _stripe;
}

const PACK_PRICE_CENTS = { bagel: 500, eclair: 1000 } as const;
const PACK_LABEL = {
  bagel: "FineFeud Bagel — Vibe+ for 30 days",
  eclair: "FineFeud Eclair — Elite for 30 days",
} as const;
type Pack = keyof typeof PACK_PRICE_CENTS;

const router: IRouter = Router();

import { requireClaimed } from "../middlewares/requireClaimed";
router.post("/checkout/elite-pack", requireClaimed, async (req, res): Promise<void> => {
  const stripe = getStripe();
  if (!stripe) {
    res.status(503).json({
      error: "Stripe is not configured yet — Bagel/Eclair purchases are coming online soon.",
    });
    return;
  }
  const pack = req.body?.pack as Pack | undefined;
  if (pack !== "bagel" && pack !== "eclair") {
    res.status(400).json({ error: "pack must be 'bagel' or 'eclair'" });
    return;
  }
  // Prefer the platform-provided canonical domain over request headers
  // (which can be spoofed by a malicious caller). REPLIT_DOMAINS is a
  // comma-separated list maintained by Replit; the first entry is the
  // primary public domain.
  const replitDomain = (process.env.REPLIT_DOMAINS ?? "").split(",")[0]?.trim();
  const origin = replitDomain
    ? `https://${replitDomain}`
    : (req.headers["x-forwarded-proto"] ? `${req.headers["x-forwarded-proto"]}://` : "https://") +
      (req.headers["x-forwarded-host"] ?? req.headers.host ?? "localhost");
  const basePath = process.env.BASE_PATH ?? "";
  try {
    const session = await stripe.checkout.sessions.create({
      mode: "payment",
      payment_method_types: ["card"],
      line_items: [{
        price_data: {
          currency: "usd",
          unit_amount: PACK_PRICE_CENTS[pack],
          product_data: { name: PACK_LABEL[pack] },
        },
        quantity: 1,
      }],
      success_url: `${origin}${basePath}/architect?upgrade=success`,
      cancel_url: `${origin}${basePath}/architect?upgrade=cancel`,
      metadata: { ff_uid: req.userId, pack },
    });
    res.json({ url: session.url });
  } catch (err) {
    logger.error({ err }, "stripe checkout create failed");
    res.status(502).json({ error: "Stripe checkout could not be created." });
  }
});

// Webhook is mounted in app.ts BEFORE express.json so the raw body is
// available for signature verification. We export it as its own handler
// rather than via the /api router (which has json + session middleware).
export async function stripeWebhookHandler(req: Request, res: express.Response): Promise<void> {
  const stripe = getStripe();
  const secret = process.env.STRIPE_WEBHOOK_SECRET;
  if (!stripe || !secret) {
    res.status(503).send("stripe not configured");
    return;
  }
  const sig = req.headers["stripe-signature"];
  if (typeof sig !== "string") {
    res.status(400).send("missing signature");
    return;
  }
  let event: Stripe.Event;
  try {
    event = stripe.webhooks.constructEvent(req.body as Buffer, sig, secret);
  } catch (err) {
    logger.warn({ err }, "stripe webhook signature failed");
    res.status(400).send("invalid signature");
    return;
  }

  if (event.type === "checkout.session.completed") {
    const session = event.data.object;
    const ffUid = session.metadata?.ff_uid;
    const pack = session.metadata?.pack as Pack | undefined;
    if (ffUid && (pack === "bagel" || pack === "eclair")) {
      // Atomic idempotency — wrap the dedupe insert AND the entitlement
      // update in one transaction so we only mark an event "processed"
      // after the user row is updated. If the update throws, the tx
      // rolls back and Stripe's retry will succeed.
      try {
        const credited = await db.transaction(async (tx) => {
          const inserted = await tx.execute(
            sql`INSERT INTO processed_stripe_events (event_id) VALUES (${event.id}) ON CONFLICT DO NOTHING RETURNING event_id`,
          );
          const isFirstDelivery = (inserted.rowCount ?? 0) > 0;
          if (!isFirstDelivery) return false;

          const days = 30;
          if (pack === "bagel") {
            // Bagel — +30 days of Vibe+ (proUntil); does NOT confer full Elite.
            await tx
              .update(usersTable)
              .set({
                proUntil: sql`GREATEST(COALESCE(${usersTable.proUntil}, NOW()), NOW()) + INTERVAL '${sql.raw(String(days))} days'`,
              })
              .where(eq(usersTable.id, ffUid));
          } else {
            // Eclair — +30 days of full Elite (eliteUntil) AND +30d Vibe+.
            // We do NOT touch proArchitect — that's the permanent legacy
            // referral flag and would defeat the time-bound expiration.
            await tx
              .update(usersTable)
              .set({
                eliteUntil: sql`GREATEST(COALESCE(${usersTable.eliteUntil}, NOW()), NOW()) + INTERVAL '${sql.raw(String(days))} days'`,
                proUntil: sql`GREATEST(COALESCE(${usersTable.proUntil}, NOW()), NOW()) + INTERVAL '${sql.raw(String(days))} days'`,
              })
              .where(eq(usersTable.id, ffUid));
          }
          return true;
        });
        if (credited) {
          logger.info({ ffUid, pack, eventId: event.id }, "stripe pack credited");
        } else {
          logger.info({ eventId: event.id }, "stripe webhook duplicate ignored");
        }
      } catch (err) {
        logger.error({ err, eventId: event.id }, "stripe webhook tx failed — Stripe will retry");
        res.status(500).send("retry me");
        return;
      }
    }
  }

  res.json({ received: true });
}

export default router;
