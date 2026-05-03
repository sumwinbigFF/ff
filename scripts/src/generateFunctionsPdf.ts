import PDFDocument from "pdfkit";
import { createWriteStream, mkdirSync } from "node:fs";
import { dirname, resolve } from "node:path";

type Section = { heading: string; body: Array<string | Bullet | Table> };
type Bullet = { bullets: string[] };
type Table = { table: { headers: string[]; rows: string[][] } };

const OUT = resolve("exports/finefeud-functions.pdf");
mkdirSync(dirname(OUT), { recursive: true });

const doc = new PDFDocument({
  size: "LETTER",
  margins: { top: 56, bottom: 56, left: 56, right: 56 },
  info: {
    Title: "FineFeud — Complete Function & Feature Map",
    Author: "FineFeud (artifact: platepair)",
    Subject: "App audit for external review",
  },
});
doc.pipe(createWriteStream(OUT));

const COLORS = { ink: "#101418", muted: "#5b6470", accent: "#b3531a", rule: "#dfe2e6", chip: "#f3f1ec" };

function H1(t: string) {
  if (doc.y > 56) doc.addPage();
  doc.fillColor(COLORS.ink).font("Helvetica-Bold").fontSize(20).text(t, { paragraphGap: 4 });
  doc.moveTo(doc.page.margins.left, doc.y).lineTo(doc.page.width - doc.page.margins.right, doc.y)
    .strokeColor(COLORS.accent).lineWidth(1.5).stroke();
  doc.moveDown(0.6);
}
function H2(t: string) {
  ensureSpace(60);
  doc.fillColor(COLORS.ink).font("Helvetica-Bold").fontSize(13).text(t);
  doc.moveDown(0.25);
}
function H3(t: string) {
  ensureSpace(40);
  doc.fillColor(COLORS.accent).font("Helvetica-Bold").fontSize(10.5).text(t);
  doc.moveDown(0.15);
}
function P(t: string) {
  doc.fillColor(COLORS.ink).font("Helvetica").fontSize(10).text(t, { paragraphGap: 4, lineGap: 1 });
}
function Mono(t: string) {
  doc.fillColor(COLORS.muted).font("Courier").fontSize(9).text(t, { paragraphGap: 4 });
  doc.fillColor(COLORS.ink);
}
function Bul(items: string[]) {
  doc.fillColor(COLORS.ink).font("Helvetica").fontSize(10);
  for (const it of items) {
    ensureSpace(20);
    doc.text(`• ${it}`, { indent: 8, paragraphGap: 2, lineGap: 1 });
  }
  doc.moveDown(0.3);
}
function ensureSpace(h: number) {
  if (doc.y + h > doc.page.height - doc.page.margins.bottom) doc.addPage();
}
function Table(headers: string[], rows: string[][]) {
  const left = doc.page.margins.left;
  const right = doc.page.width - doc.page.margins.right;
  const width = right - left;
  const colWidths = computeColWidths(headers, rows, width);
  doc.font("Helvetica-Bold").fontSize(9).fillColor(COLORS.ink);
  drawRow(headers, colWidths, left, true);
  doc.font("Helvetica").fontSize(9).fillColor(COLORS.ink);
  for (const r of rows) drawRow(r, colWidths, left, false);
  doc.moveDown(0.5);
}
function computeColWidths(headers: string[], rows: string[][], total: number): number[] {
  const n = headers.length;
  const weights = headers.map((_, i) => {
    const max = Math.max(headers[i].length, ...rows.map(r => (r[i] ?? "").length));
    return Math.max(8, Math.min(max, 60));
  });
  const sum = weights.reduce((a, b) => a + b, 0);
  return weights.map(w => (w / sum) * total);
}
function drawRow(cells: string[], widths: number[], left: number, header: boolean) {
  const heights = cells.map((c, i) => doc.heightOfString(c, { width: widths[i] - 8 }));
  const h = Math.max(...heights) + 6;
  ensureSpace(h + 4);
  const y = doc.y;
  if (header) {
    doc.rect(left, y - 2, widths.reduce((a, b) => a + b, 0), h).fill(COLORS.chip);
    doc.fillColor(COLORS.ink);
  }
  let x = left;
  for (let i = 0; i < cells.length; i++) {
    doc.text(cells[i] ?? "", x + 4, y, { width: widths[i] - 8 });
    x += widths[i];
  }
  doc.y = y + h;
  doc.moveTo(left, doc.y - 1).lineTo(left + widths.reduce((a, b) => a + b, 0), doc.y - 1)
    .strokeColor(COLORS.rule).lineWidth(0.5).stroke();
}

// ============ COVER ============
doc.fillColor(COLORS.ink).font("Helvetica-Bold").fontSize(28).text("FineFeud", { align: "left" });
doc.fillColor(COLORS.accent).font("Helvetica-Bold").fontSize(14).text("Complete Function & Feature Map", { align: "left" });
doc.moveDown(0.4);
doc.fillColor(COLORS.muted).font("Helvetica").fontSize(10)
  .text("Audit document for external review (Perplexity).", { align: "left" });
doc.text(`Generated: ${new Date().toISOString().slice(0, 10)}`, { align: "left" });
doc.moveDown(1);

P("This document enumerates every page, component, API endpoint, database table, middleware, and background mechanic shipped in the FineFeud app (Replit artifact `platepair`, plus the Express artifact `api-server` and shared lib `@workspace/db`). It is intended as a reviewable surface map: each function or feature is listed once, with its purpose, where it is reached from in the UI, and any auth/payment gating that applies.");
doc.moveDown(0.5);
H3("Tech stack");
Bul([
  "Frontend: React 18 + Vite, wouter routing, TanStack Query, Radix UI, Tailwind, Clerk for auth UI.",
  "Backend: Express 5 (TS), Clerk middleware, Drizzle ORM on Postgres, Pino logging, Stripe SDK (lazy-init).",
  "Monorepo: pnpm workspaces; OpenAPI-first contract under `lib/api-spec` with generated React Query hooks and Zod schemas.",
  "Hosting: Replit; reverse proxy routes `/api/*` to api-server and `/*` to the platepair web bundle.",
]);

// ============ ROUTES ============
H1("1. User-facing Pages (Frontend Routes)");
P("All routes are mounted in `artifacts/platepair/src/App.tsx`. Every route below is reachable from the top navbar, in-page CTAs, or share/invite links — no orphan pages.");
Table(
  ["Path", "Component", "Reached from", "Auth"],
  [
    ["/", "Home", "Logo / direct", "Public; CTAs claim-gate"],
    ["/feed", "FeedPage", "Navbar → Feed", "Public; vote/blurb claim-gate"],
    ["/leaderboard", "Leaderboard", "Navbar → Leaderboard", "Public"],
    ["/winners", "Winners", "Navbar → Winners", "Public; full list Elite-only (server-enforced)"],
    ["/planner", "PlannerPage", "Navbar → Planner", "Public; Vibe+ tiles unlock for Bagel/Eclair"],
    ["/architect", "ArchitectDashboard", "Navbar (when Pro/referrals); Home tiles", "Public; tools require claim"],
    ["/challenges/:id", "ChallengeDetail", "Home tiles, Feed cards, Winners list", "Public; submit/vote/blurb/plan claim-gated"],
    ["/invite/:token", "InviteAccept", "Share / invite links", "Claim required to redeem"],
    ["/sign-in/* /sign-up/* /sso-callback", "Clerk pages", "ClaimGateProvider modal & navbar", "Clerk OAuth"],
    ["*", "NotFound", "fallback", "Public"],
  ],
);

// ============ COMPONENTS ============
H1("2. Frontend Components");
H3("Layout / chrome");
Bul([
  "navbar.tsx — top bar with Feed, Leaderboard, Winners, Planner, Architect (conditional), locale switch, user chip / sign-in.",
  "ClaimGateProvider (claim-gate.tsx) — wraps every page; intercepts privileged actions, opens Clerk sign-in modal, runs `/api/users/claim`, then replays the action only on successful claim.",
]);
H3("Arena (challenge page) widgets");
Bul([
  "arena-header.tsx — challenge title, sponsor chip, countdown.",
  "phase-timeline.tsx — Prep → Vote → Results progress strip computed from `lifecycleDates(start,end)`.",
  "countdown.tsx — live countdown to next phase boundary.",
  "arena-convert-widget.tsx — anonymous-visitor conversion CTA (claim + Bagel upsell).",
  "expert-blurbs.tsx — 7-word community wisdom snippets, with upvote/unvote (Elite 5x weight).",
  "team-view.tsx — Founder / Partner / Judge tri-role panel.",
  "category-strip.tsx — universal taxonomy chip row.",
  "plan-cook-button.tsx — schedules a Vibe Plan; claim-gated; Vibe+ feature.",
  "offer-slab.tsx — Master Architect monetization module (renders on arenas they founded).",
  "survey-card.tsx — post-close 3-question survey awarding +50 points (idempotent).",
]);
H3("Architect dashboard widgets");
Bul([
  "next-actions-card.tsx — checklist of recommended next steps.",
  "referral-impact.tsx — funnel of referred users and tier progress.",
  "BagelEclairTiles (inline in architect.tsx) — $5 Bagel / $10 Eclair Stripe checkout buttons; hidden once `isElite=true`.",
  "locked-tease.tsx — gated preview shown to non-Elite users on Winners / Leaderboard.",
]);
H3("Shared/UI");
Bul([
  "components/ui/* — Radix-based primitives (button, dialog, toast, etc.).",
  "lib/i18n.tsx — locale provider, `t(key)` translator.",
  "lib/utils.ts — `cn()` className merge.",
  "hooks/use-mobile.tsx, hooks/use-toast.ts.",
]);

// ============ API ============
H1("3. API Endpoints (Express)");
P("Mounted under `/api` from `artifacts/api-server/src/routes/index.ts`. `requireClaimed` rejects requests whose `ff_uid` cookie isn't bound to a Clerk identity (codes: `claim_required`, `claim_pending`, `claim_mismatch`). The Stripe webhook bypasses session middleware and uses raw-body HMAC verification.");

H2("Auth / identity");
Table(["Method Path", "Auth", "Purpose"], [
  ["POST /api/users/claim", "Clerk session", "Bind the anonymous `ff_uid` row to the signed-in Clerk user; idempotent."],
  ["GET /api/users/me", "Cookie", "Returns current profile incl. points, isElite, isVibePlus, eliteUntil, proUntil, fineFeudTickets."],
  ["GET /api/users/leaderboard", "Public", "Top users by points (Elite full list; free truncated)."],
]);

H2("Challenges & arenas");
Table(["Method Path", "Auth", "Purpose"], [
  ["GET /api/challenges", "Public", "List arenas."],
  ["GET /api/challenges/active", "Public", "Active arenas only."],
  ["GET /api/challenges/daily-winners", "Public", "Daily winner list; full list Elite-only (response signals `isElite`, `freeLimit`)."],
  ["GET /api/challenges/:id", "Public", "Single arena detail incl. phase, sponsor, source link."],
  ["GET /api/challenges/:id/leaderboard", "Public", "Per-arena standings."],
]);

H2("Submissions, votes, blurbs");
Table(["Method Path", "Auth", "Purpose"], [
  ["GET /api/challenges/:id/submissions", "Public", "List submissions for an arena."],
  ["POST /api/challenges/:id/submissions", "requireClaimed", "Submit a plate; updates streak; awards badges."],
  ["POST /api/submissions/:id/vote", "requireClaimed", "Cast vote; weight=5 if voter is Elite, else 1; unique per (submission,user)."],
  ["GET /api/challenges/:id/blurbs", "Public", "List 7-word expert blurbs."],
  ["POST /api/challenges/:id/blurbs", "requireClaimed", "Create a blurb; one per author per arena; moderated."],
  ["POST /api/blurbs/:id/vote", "requireClaimed", "Upvote a blurb; Elite 5x weight stamped at vote time."],
  ["DELETE /api/blurbs/:id/vote", "requireClaimed", "Remove your blurb upvote."],
]);

H2("Vibe Plans (PDF#5 §1/§3 — schedule & complete)");
Table(["Method Path", "Auth", "Purpose"], [
  ["POST /api/challenges/:id/vibe-plan", "requireClaimed", "Create/replace plan for an arena; snapshots Open-Meteo VibeReport."],
  ["GET /api/me/vibe-plans", "Cookie", "List the user's plans for the planner page."],
  ["POST /api/vibe-plans/:id/complete", "requireClaimed", "Mark cooked; Elite users earn one FineFeud Ticket (idempotent via `ticket_awarded`)."],
]);

H2("Source links, offers, invites, surveys, referrals, feed, events");
Table(["Method Path", "Auth", "Purpose"], [
  ["GET /api/source-links", "Public", "Browse parsed recipe links."],
  ["POST /api/source-links", "requireClaimed", "Submit a link; auto-detects platform, scrapes title/thumb, classifies category."],
  ["GET /api/source-links/:id", "Public", "Single link."],
  ["GET /api/architects/:userId/offers", "Public", "Read an architect's Offer Slab."],
  ["POST /api/offers", "requireClaimed (Master)", "Create an Offer Slab entry."],
  ["PATCH /api/offers/:id", "Owner", "Toggle/edit an offer."],
  ["DELETE /api/offers/:id", "requireClaimed (Owner)", "Remove an offer."],
  ["POST /api/invites/:token/accept", "requireClaimed", "Redeem an arena invite; records referral and may award referrer tier reward."],
  ["GET /api/challenges/:id/survey", "Cookie", "Has the current user submitted the post-arena survey?"],
  ["POST /api/challenges/:id/survey", "requireClaimed", "Submit 3 answers; +50 points (idempotent on (challenge,user))."],
  ["GET /api/referrals/me", "Cookie", "Your referral funnel + tier progress."],
  ["GET /api/architects/:userId/summary", "Public", "Public architect profile summary."],
  ["GET /api/feed", "Public", "Cross-arena feed for the Feed page."],
  ["POST /api/events/pantry-click", "Cookie", "Records a sponsor pantry-click; idempotent per (user,arena), bumps clickCount."],
  ["GET /api/healthz", "Public", "Liveness."],
]);

H2("Stripe (PDF#6 monetization)");
Table(["Method Path", "Auth", "Purpose"], [
  ["POST /api/checkout/elite-pack", "requireClaimed", "Creates a Checkout Session for `pack ∈ {bagel, eclair}`. Bagel = $5 / 30d Vibe+ (proUntil). Eclair = $10 / 30d full Elite (eliteUntil). Returns 503 when `STRIPE_SECRET_KEY` unset."],
  ["POST /api/stripe/webhook", "Stripe HMAC", "Raw-body, signature-verified. Idempotent via `processed_stripe_events` insert-or-noop. Credits `proUntil` (Bagel) or `eliteUntil` (Eclair) for 30 days from event time."],
]);

// ============ MIDDLEWARES ============
H1("4. Server Middlewares");
Bul([
  "sessionMiddleware (`session.ts`) — issues / reads the `ff_uid` HttpOnly cookie. Self-heals stale claimed cookies by rotating to a fresh anonymous row when the cookie is claimed by a DIFFERENT Clerk user (account switch).",
  "requireClaimed (`requireClaimed.ts`) — loads the user row by `ff_uid`, ensures `clerk_user_id` matches the current Clerk session. Rejects with `claim_required` (no Clerk), `claim_pending` (Clerk present, row not yet claimed), or `claim_mismatch` (cookie belongs to another Clerk user).",
  "clerkProxyMiddleware (`clerkProxyMiddleware.ts`) — production-only proxy of the Clerk Frontend API to keep cookies first-party.",
  "stripeWebhookHandler — registered with `express.raw({type:'application/json'})` BEFORE body parsers so HMAC verification works.",
]);

// ============ SERVER LIBS ============
H1("5. Server-side Libraries");
H3("lib/elite.ts");
Bul([
  "isVibePlus(user) — true while `proUntil` (Bagel) OR `eliteUntil` (Eclair) is in the future, OR masterArchitect.",
  "isElite(user) — true while `eliteUntil` is in the future OR masterArchitect (full Elite: vote weight 5, full Winners list).",
]);
H3("lib/referrals.ts — Tiered Architect Rewards (PDF#3 §2)");
Bul([
  "Tier 1 (≥1 referral) → 30d eliteUntil credit.",
  "Tier 2 (≥3 referrals) → +$5 proCreditsCents.",
  "Tier 3 (≥5 referrals) → masterArchitect=true (unlocks Offer Slab) + 30d eliteUntil.",
  "Race-safe: row-locks the referrer before reading count and granting reward; unique (referrer,referred) prevents double-pay.",
]);
H3("lib/badges.ts");
Bul([
  "BADGES catalog: Top Chef, Budget King, High-Protein Hack, First Plate.",
  "evaluateUserBadges(userId) called after each submission/win.",
  "updateStreak(userId) recomputes consecutive-day streak using `last_submit_date`.",
]);
H3("lib/lifecycle.ts");
Bul([
  "lifecycleDates(start,end) → derives prepEndAt and voteEndAt boundaries from arena start/end.",
  "computePhase(now,start,end) → 'prep' | 'vote' | 'results'.",
]);
H3("lib/weather.ts (Open-Meteo)");
Bul([
  "geocode(label) → {lat,lon,…}. fetchDailyForecast(lat,lon,date) → DailyForecast.",
  "bucketFor(code) → clear|cloudy|rain|snow|storm|fog. buildVibeReport(...) → snapshot stored on each VibePlan.",
]);
H3("lib/moderation.ts");
Bul(["moderateText(kind, text) — gate for blurb/title/displayName/prompt; returns {ok}|{ok:false,reason}."]);
H3("lib/linkParser.ts, lib/challengeQueries.ts, lib/privateAccess.ts, lib/logger.ts");
Bul([
  "linkParser — detects platform (TikTok / IG / YouTube / web), pulls title + thumbnail, classifies into the 6-value category taxonomy.",
  "challengeQueries — shared composable Drizzle queries used by /challenges and /feed.",
  "privateAccess — verifies invite-token visibility for non-public arenas.",
  "logger — Pino singleton; route handlers use `req.log` (no `console.log`).",
]);

// ============ DB ============
H1("6. Database Schema (`@workspace/db`, Postgres via Drizzle)");
Table(["Table", "Purpose / key columns"], [
  ["users", "id (text, ff_uid), displayName, points, submissionCount, winCount, streakDays, proUntil, eliteUntil, proCreditsCents, masterArchitect, referralCount, fineFeudTickets, clerkUserId (unique), claimedAt."],
  ["user_badges", "Earned badges per user (badgeId, badgeName, earnedAt)."],
  ["challenges", "Arena rows: sourceLinkId, title, prompt, startAt, endAt, status, visibility, inviteToken, founderId/partnerId/judgeId, sponsorName/sponsorUrl."],
  ["source_links", "Parsed external recipe link: url, platform, title, category (universal taxonomy), thumbnailUrl."],
  ["submissions", "Plate submission: challengeId, userId, mediaUrl, caption, cost, ingredients, pointsEarned."],
  ["votes", "Submission vote: unique (submissionId,userId); weight=5 for Elite voters at cast time."],
  ["expert_blurbs", "7-word community wisdom; unique (challengeId, authorUserId); denormalized voteCount."],
  ["expert_blurb_votes", "Per-voter blurb upvote with stamped weight."],
  ["vibe_plans", "Scheduled cook: userId, challengeId, targetDate, lat/lon, jsonb weatherVibeReport, completedAt, ticketAwarded."],
  ["arena_surveys", "Post-arena 3-question survey; unique (challengeId,userId); idempotent +50 points."],
  ["offers", "Master-Architect Offer Slab: title/description/priceLabel/actionUrl/kind/active."],
  ["referrals", "Recursive referral pairs: unique (referrer,referred); source='arena_invite'|'feed_share'."],
  ["pantry_clicks", "Sponsor pantry funnel: unique (user,challenge); clickCount, firstClickAt, lastClickAt."],
  ["processed_stripe_events", "Idempotency log keyed by Stripe event id; ON CONFLICT DO NOTHING."],
]);

// ============ ENTITLEMENTS ============
H1("7. Entitlements & Monetization Model");
H3("Two paid packs (Stripe Checkout, one-shot, 30-day grants)");
Bul([
  "Bagel — $5 → grants Vibe+ (30d via `proUntil`). Vibe+ surface = planner Vibe tiles, expert blurbs, blurb upvote.",
  "Eclair — $10 → grants full Elite (30d via `eliteUntil`). Elite = vote weight 5x, full Winners list, full Leaderboard, FineFeud Tickets on completed Vibe plans.",
  "masterArchitect (referral Tier 3) is permanent and counts as Elite for gating.",
]);
H3("Where gating is enforced");
Bul([
  "Server: `requireClaimed` on every privileged route; `/winners` returns truncated list when `!isElite`; vote weight stamped at cast.",
  "Client: ClaimGateProvider funnels Submit/Vote/Blurb/CompleteVibePlan/Survey/SourceLink/Offer/Invite/PlanCookButton through one modal.",
  "Webhook: Stripe → `processed_stripe_events` insert-or-noop → write `proUntil` or `eliteUntil` = now + 30d.",
]);

// ============ FLOWS ============
H1("8. Key User Flows");
H3("Anonymous visitor → Vote");
P("Visitor lands on /challenges/:id → clicks Vote → ClaimGateProvider intercepts → Clerk sign-in modal (in-place, preserving pendingRef) → on success, POST /api/users/claim binds `ff_uid` to Clerk user → original Vote action replays → POST /api/submissions/:id/vote.");
H3("Become Elite via Eclair");
P("Architect dashboard → Eclair tile → POST /api/checkout/elite-pack {pack:'eclair'} → Stripe Checkout → webhook fires → processed_stripe_events guards idempotency → users.eliteUntil = now+30d → /api/users/me returns isElite=true → Winners page shows full list, votes carry 5x weight.");
H3("Plan & Cook a Vibe");
P("Challenge page → PlanCookButton (claim-gated, Vibe+ only) → POST /api/challenges/:id/vibe-plan stores plan + weather snapshot → user later opens /planner → marks complete → POST /api/vibe-plans/:id/complete → if Elite, +1 FineFeud Ticket.");
H3("Referral & Tier rewards");
P("Architect shares invite → invitee opens /invite/:token → claims account → POST /api/invites/:token/accept → recordReferral inserts unique pair, locks referrer row, bumps referralCount, applies the single tier reward crossed by this insert (Tier 1/3 grants eliteUntil, Tier 2 grants $5 credit).");

// ============ OPERATIONAL ============
H1("9. Operational Notes");
Bul([
  "Required secrets for full Stripe flow: STRIPE_SECRET_KEY, STRIPE_WEBHOOK_SECRET (currently DEFERRED — Stripe routes return 503 until set; rest of app works).",
  "Existing secret: SESSION_SECRET (used by sessionMiddleware).",
  "Post-merge script: `scripts/post-merge.sh` runs `pnpm install`, drizzle `db push`, OpenAPI codegen, and full typecheck (timeout 240s).",
  "Logging: `req.log` in handlers; Pino singleton elsewhere; invite tokens are redacted in HTTP access logs.",
  "OpenAPI codegen: `pnpm --filter @workspace/api-spec run codegen` regenerates Zod + React Query hooks consumed by the frontend.",
  "Database migrations: Drizzle `push` (no migration files); schema lives in `lib/db/src/schema/*`.",
]);

// ============ NOT BUILT ============
H1("10. Known Gaps / Out of Scope (so reviewer doesn't flag them)");
Bul([
  "Stripe live keys not yet configured — checkout returns 503 until set; everything else (auth, gating, schema, webhook handler) is wired.",
  "Mobile hamburger menu intentionally removed (was a dead button); on small screens nav is reached via in-page CTAs (Home tiles, Feed cards, user chip).",
  "Weekly grand-prize draw consumes `fineFeudTickets` — counter is monotonic today; spend path is a future task.",
  "Offer Slab `priceLabel` is free-form text (no checkout) — by design for v1.",
  "ClaimGateProvider polish: claim flag now resets on sign-out (round 10 fix). No further changes expected.",
]);

doc.end();
console.log(`Wrote ${OUT}`);
