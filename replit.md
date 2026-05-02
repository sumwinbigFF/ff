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
- **Frontend**: React, Vite, wouter for routing, TanStack Query, and shadcn/ui. Located in `artifacts/platepair`.
- **Backend**: Express 5 API, served at `/api` from `artifacts/api-server`.
- **Authentication**: Anonymous sessions using an `ff_uid` cookie; users are auto-created on first request.
- **Database Schema**: Key tables include `users`, `user_badges`, `source_links`, `challenges`, `submissions`, `votes`, `arena_surveys`, `referrals`, and `offers`.
- **API Contract**: Defined by `lib/api-spec/openapi.yaml`, generating React Query hooks (`@workspace/api-client-react`) and Zod schemas (`@workspace/api-zod`) via Orval.

**Core Features & Logic:**
- **Challenge Creation**: Posting to `/api/source-links` creates a source link and a 144-hour challenge.
- **Challenge Lifecycle**: Challenges automatically close when `end_at <= NOW()`. Submissions award 5 points, and each vote adds 1 point to the author.
- **Leaderboards**: Top 3 submissions per challenge and daily winners are available via specific API endpoints.
- **Badges**: Badges like `FIRST_PLATE`, `BUDGET_KING` are re-evaluated after each submission.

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