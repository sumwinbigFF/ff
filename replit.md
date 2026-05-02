# Overview

FineFeud is a pnpm workspace monorepo using TypeScript, focused on developing a food-only platform. It transforms shared food-hack links (from platforms like TikTok, Instagram, YouTube) into week-long community cook-offs. Users submit links, and the system automatically generates a 7-day battle. Participants submit plate photos, the community votes, and winners are revealed, contributing to leaderboards. The project aims to create an engaging, interactive platform for food enthusiasts to compete and share culinary creations, fostering a vibrant community around food hacks.

# User Preferences

I prefer concise and clear explanations.
I value an iterative development approach, with frequent, small, and well-tested changes.
Please ask for confirmation before making any significant architectural or design changes.
I prefer detailed explanations for complex logic or design decisions.

# System Architecture

The project is structured as a pnpm monorepo using Node.js 24 and TypeScript 5.9.

**Monorepo Tools & Tech Stack:**
- **Monorepo tool**: pnpm workspaces
- **Node.js**: 24
- **TypeScript**: 5.9
- **API Framework**: Express 5
- **Database**: PostgreSQL with Drizzle ORM
- **Validation**: Zod (`zod/v4`) with `drizzle-zod`
- **API Codegen**: Orval (from OpenAPI spec)
- **Build Tool**: esbuild (CJS bundle)

**FineFeud Application Architecture:**
- **Frontend**: React, Vite, wouter for routing, TanStack Query, and shadcn/ui. Lives in `artifacts/platepair/` — the directory slug is the legacy name and is kept for stability (renaming would force a workflow + lockfile + artifact-id rewrite for zero user-visible benefit). The product brand everywhere user-facing is **FineFeud**.
- **Backend**: Express 5 API, served at `/api` from `artifacts/api-server`.
- **Authentication**: Anonymous sessions using an `ff_uid` cookie; users are auto-created on first request.
- **Database Schema**: Key tables include `users`, `user_badges`, `source_links`, `challenges`, `submissions`, `votes`, `arena_surveys`, `referrals`, and `offers`.
- **API Contract**: Defined by `lib/api-spec/openapi.yaml`, generating React Query hooks (`@workspace/api-client-react`) and Zod schemas (`@workspace/api-zod`) via Orval.

**Core Features & Logic:**
- **Challenge Creation**: Posting to `/api/source-links` creates a source link and a 144-hour challenge.
- **Challenge Lifecycle**: Challenges automatically close when `end_at <= NOW()`. Submissions award 5 points, and each vote adds 1 point to the author.
- **Leaderboards**: Top 3 submissions per challenge and daily winners are available via specific API endpoints.
- **Badges**: Badges like `FIRST_PLATE`, `BUDGET_KING` are re-evaluated after each submission.

**PDF#4 — Arena, Voting & Conversion Engine:**
- **Categories**: 6 universal taxonomy values (`plant_based`, `high_protein`, `budget_fix`, `time_saver`, `global_fusion`, `dessert_lab`) attached to every `source_link`. Default `global_fusion`. Surfaced as a chip strip on `/feed` and the paste-link form on `/`.
- **Buzz Feed**: `/feed?sort=trending` orders by Entry Velocity = (submissions in last 6h ÷ 6). `?category=` filters by taxonomy. Each card surfaces a flame badge ≥3 subs/hr and the top-voted "Community Wisdom" 1-liner if any.
- **Expert Blurbs** (`expert_blurbs` + `expert_blurb_votes`): per-arena 7-word "Community Wisdom" hot-takes. UNIQUE(challenge_id, author_user_id) — one blurb per user per arena. Voted up by anyone with arena access; vote count is denormalised onto `expert_blurbs.vote_count` via an atomic `UPDATE … SET vote_count = (SELECT SUM(weight) …)` to avoid read-then-write races. Renders on `pages/challenge.tsx` once `livePhase ≥ prep`.
- **FineFeud Elite tier** (uses existing `users.proArchitect` / `proUntil` flags, exposed as `isElite`):
  - **5× voting power** — `votes.weight` and `expert_blurb_votes.weight` are stamped (1 free, 5 Elite) at vote time. All ranking/leaderboard/cover-image queries `SUM(weight)`.
  - **Free-tier weekly cap** — `FREE_TIER_WEEKLY_ARENA_CAP=1`. Non-Elite founders trying to start a 2nd arena within 7 days get HTTP 402 with an upgrade prompt.
  - **Top-100 leaderboard** — `/api/users/leaderboard` returns `limit=3` for non-Elite, `limit=100` for Elite. The lock is server-enforced — non-Elite calls cannot read ranks 4-100. The frontend `LockedTease` component is a UX hint, not the security boundary.
- **AI Moderation** (`lib/moderation.ts`): regex prefilter + `gpt-5-nano` via the Replit AI integrations proxy. Applied to `POST /source-links` (prompt+title), `POST /challenges/:id/blurbs`, and best-effort to display name changes. Falls open on outage so a downed proxy never hard-blocks users.
- **i18n** (`lib/i18n.tsx`): English/Spanish dictionaries covering nav, category labels, and key prompts. Persisted to `localStorage.ff_locale`. Globe button popover in the navbar toggles locale; `<I18nProvider>` wraps the app inside `QueryClientProvider`.

**Battle Lifecycle (Pending → Prep → Voting → Outcome):**
- Phases are derived programmatically from `triRoleCompleteAt`, `startAt`, and `endAt`. Submissions are only accepted during 'prep', and votes during 'voting'.
- Frontend uses `useLivePhase()` hook for real-time UI updates every 30 seconds.
- UI Components like `<PhaseTimeline>`, `<NextActionsCard>`, and `<PhasePill>` dynamically update based on the current phase.

**Tri-Role Viral Loop (Founder + Partner + Judge):**
- Challenges require three filled roles before their 144-hour lifecycle begins. Roles are filled via role-tagged invite links.
- `triRoleCompleteAt` in the `challenges` table determines phase derivation. Upon completion, `startAt` and `endAt` are reset.
- Visibility rules ensure pending arenas are only visible to participants.
- `POST /api/invites/:token/accept` handles role acceptance, preventing concurrent slot-claim races.
- Frontend displays `<TeamView>` with share URLs for empty slots and `pages/invite.tsx` handles invite parsing.

**Gamification (Guest-to-Architect loop):**
- **Point sources**:
    - +10 for Founder posting a link.
    - +50 to Founder when Tri-Role completes, also flipping `proArchitect=true`.
    - +5 per submission; +1 per vote received by author, +2 to voter.
    - +100 + `winCount++` to top-voted submission author when arena closes.
    - +50 Architect Bonus for Tri-Role participant submitting post-Arena survey.
- **Winner payout**: Handled by a single-statement CTE ensuring concurrency-safe payouts.
- **Battle Pulse**: `<TeamView>` includes an animated 3-segment progress bar for role claiming.
- **Pre-written invite messages**: Displayed for empty slots in `<TeamView>`.
- **Post-Arena Survey**: Rendered for founder/partner/judge during outcome/closed phases, awarding +50 points.
- **Architect Streak / 2nd-Arena CTA**: Home page features CTAs based on `foundedClosedCount` to encourage new arena creation.

**Recursive Referral Tree & Tiered Rewards:**
- `referrals` table tracks referrer and referred users.
- `users` table gains `pro_until`, `pro_credits_cents`, `master_architect`, `referral_count`.
- `recordReferral()` grants tiered rewards: Tier 1 (+30 days pro), Tier 2 (+5 USD credits), Tier 3 (`master_architect = true`).
- Attribution paths: `arena_invite` (when an invite slot fills) and `feed_share` (when a new source link is created with an `ff_ref` cookie).
- `ff_ref` cookie captures `?ref=<architectId>` for referral tracking.

**Architect Dashboard (`/architect`):**
- Displays tier progress, per-referee performance (`ReferralImpact`), and the Hosted Menu (`OfferSlab`).
- `components/referral-impact.tsx` visualizes tier progress and offers "Smart Reward" one-tap sharing.
- `components/offer-slab.tsx` allows architects to manage offers (publicly readable, editable by `master_architect`).

**Offer Slab CMS:**
- `offers` table stores offer details (title, description, price, kind, active).
- Routes for `GET /architects/:userId/offers`, `POST /offers`, `PATCH /offers/:id`, `DELETE /offers/:id` are available, with write paths requiring `master_architect` status and ownership.

**Feed Page (`/feed`):**
- Displays the freshest 30 public, non-pending arenas.
- Each card shows thumbnail, platform, phase, founder, live counters, and CTAs: "Watch Arena / Vote now", "Battle this hack" (pre-fills home input), and external source link.
- Clicking "Watch Arena / Vote now" passes `?ref=<myUserId>` for referral tracking.

**Brand & UI System (HelloFresh-inspired):**
- **Palette**: Primary deep recipe-card green, accent burnt-orange, warm cream background. Dark mode supported.
- **Typography**: Fraunces serif for display/headings, Outfit sans for body.
- **Arena Card**: 4:3 cover with platform/sponsor pills, countdown, title, and CTA.
- **Arena Page**: Duel section shows top-2 submissions, with a "More plates" grid below.
- **Pantry Bar**: Fixed bottom bar for sponsored content, appearing conditionally.

# External Dependencies

- **pnpm**: Monorepo management and package manager.
- **Node.js**: Runtime environment.
- **TypeScript**: Programming language.
- **Express 5**: Backend API framework.
- **PostgreSQL**: Database system.
- **Drizzle ORM**: Object-Relational Mapper.
- **Zod**: Schema validation library.
- **Orval**: API client and schema generator.
- **esbuild**: Bundler.
- **React**: Frontend UI library.
- **Vite**: Frontend build tool.
- **wouter**: Frontend routing library.
- **TanStack Query**: Data fetching and caching library.
- **shadcn/ui**: UI component library.
- **Pino-http**: HTTP logger.
## PDF#5 — Vibe-Check Scheduler

Bridges "I saw this hack" → "I'm cooking it today". One-button surface
on every Arena, one `/planner` dashboard, no clunk.

- **Schema**: `vibe_plans` (UNIQUE user_id+challenge_id; stores
  target_date, location, geocoded lat/lon, captured `weather_vibe_report`
  jsonb, `completed_at`, `ticket_awarded` guard). `users.fine_feud_tickets`
  monotonic counter.
- **Weather**: `lib/weather.ts` uses Open-Meteo (keyless) — geocoding +
  daily forecast → `VibeReport { summary, vibeOneLiner, bucket,
  eliteAdvice?, alternativeDateAdvice? }`. Fails open: weather outage
  still saves the plan with a placeholder report.
- **API**:
  - `POST /challenges/:id/vibe-plan` — upsert. Re-planning resets
    `completed_at` but **never** `ticket_awarded` (prevents ticket
    farming via re-plan + re-complete loops).
  - `GET /me/vibe-plans` — list + `fineFeudTickets`.
  - `POST /vibe-plans/:id/complete` — mark cooked. Elite users earn
    +1 ticket on the first completion only (transactional, guarded by
    the ticket_awarded counter).
- **Date validation** uses a 1-day floor under UTC midnight to absorb
  client/server timezone offset, so users behind UTC can still schedule
  for their local "today".
- **Frontend**:
  - `PlanCookButton` popover on every challenge page (above
    Community Wisdom). Date + city → server geocodes + builds report,
    rendered inline. Non-Elite see the locked Vibe+ tease.
  - `/planner` page — Cheers-style "Hey {firstName}" greeting,
    persistent ticket counter, list of planned cooks with vibe report
    and "Mark cooked" CTA.
  - Navbar `/planner` link (calendar icon).
  - Architect dashboard surfaces visual-only **Bagel ($5)** and
    **Eclair ($10)** upsell tiles for non-Elite users — actual Stripe
    wiring is deferred (CTAs marked "Coming soon").
- i18n: planner/vibe/elite strings in EN + ES.

## Ongoing-Cost Feature Strategy (Trial-Then-Tier)

When a feature requires an ongoing per-call cost (e.g. Facebook Graph
API for auto-thumbnails, OpenAI moderation overage, premium weather
tiers), default it to the **cheapest or zero-cost form** in the free
preview surface — never burn margin on every visitor.

If post-launch metrics show the paid form is **high-converting** (i.e.
exposure to it materially lifts free→Elite upgrade rate or session
depth), graduate it as follows:

1. **Place the paid form behind FineFeud Elite.** This is the default
   home for any feature whose marginal cost is non-zero.
2. **Give every first-time user 7 days of free access** to the paid
   form — long enough to feel the difference, short enough that the
   per-user cost stays bounded. Track entitlement on `users` (e.g.
   `trial_started_at` / `trial_feature_keys`).
3. **After the trial expires**, the free tier drops back to the
   cheapest or no-cost form (placeholder thumbnail, basic vibe report,
   etc.) — the user keeps the full app, just the premium garnish goes.
4. **Only proceed to keep the paid path** if the trial cohort's
   conversion-to-Elite rate clears the unit-economics bar (rule of
   thumb: payback on trial cost within 60 days). If not, retire the
   paid form and stay on the free fallback.

Concrete first candidate: Facebook Graph API auto-thumbnails for FB
Reels Arenas. Today FB cards show the placeholder; if A/B testing
shows real thumbnails lift founder→participant pickup, run the
trial-then-tier playbook above.
