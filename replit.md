# Overview

This is a pnpm workspace monorepo using TypeScript, focused on developing **FineFeud**, a food-only platform. FineFeud transforms shared food-hack links (from platforms like TikTok, Instagram, YouTube) into week-long community cook-offs. Users submit links, and the system automatically generates a 7-day battle. Participants submit plate photos during the prep phase, the community votes in the voting phase, and winners are revealed in the outcome phase, contributing to leaderboards.

The project aims to create an engaging, interactive platform for food enthusiasts to compete and share their culinary creations.

# User Preferences

I prefer concise and clear explanations.
I value an iterative development approach, with frequent, small, and well-tested changes.
Please ask for confirmation before making any significant architectural or design changes.
I prefer detailed explanations for complex logic or design decisions.

# System Architecture

The project is structured as a pnpm monorepo.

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
- **Authentication**: Anonymous sessions using an `ff_uid` cookie. Users are auto-created on their first request with generated display names like `SizzlingSkillet42`.
- **Database Schema**: Key tables include `users`, `user_badges`, `source_links`, `challenges`, `submissions`, `votes`, and `arena_surveys` (post-Arena survey rows, unique on `(challenge_id, user_id)`), defined in `lib/db/src/schema/`.
- **API Contract**: Defined by `lib/api-spec/openapi.yaml`, which serves as the single source of truth. Orval generates React Query hooks (`@workspace/api-client-react`) and Zod schemas (`@workspace/api-zod`) from this specification.

**Core Features & Logic:**
- **Challenge Creation**: Posting to `/api/source-links` creates a `source_links` row and a 144-hour `challenges` row.
- **Challenge Lifecycle**: Challenges automatically close when `end_at <= NOW()`. Submissions award 5 points, and each vote adds 1 point to the author.
- **Leaderboards**: Top 3 submissions per challenge are available via `/api/challenges/:id/leaderboard`. Daily winners are at `/api/challenges/daily-winners`.
- **Badges**: Badges like `FIRST_PLATE`, `BUDGET_KING`, `HIGH_PROTEIN`, `TOP_CHEF` are re-evaluated after each submission.

**Battle Lifecycle (Pending → Prep → Voting → Outcome):**
- Phases are derived programmatically from `triRoleCompleteAt`, `startAt`, and `endAt` in `artifacts/api-server/src/lib/lifecycle.ts`. There is no `phase` column in the database.
- **Server Gating**: Submissions are only accepted during the 'prep' phase, and votes only during the 'voting' phase.
- **Client-Side Live Phase**: A `useLivePhase()` hook in `challenge.tsx` dynamically updates the phase every 30 seconds for real-time UI updates.
- **UI Components**:
    - `<PhaseTimeline>`: A 3-segment progress bar illustrating the challenge phases.
    - `<NextActionsCard>`: Renders 3 action tiles, dynamically changing based on the current phase.
    - **Outcome Winner Banner**: Displays the winner and vote count at the top of `challenge.tsx` during outcome/closed phases.
    - **Home `<PhasePill>`**: Color-coded pill indicating the phase on `<ArenaCard>`.

**Tri-Role Viral Loop (Founder + Partner + Judge):**
- Challenges require three filled roles before their 144-hour lifecycle begins. Roles are filled via role-tagged invite links (`/invite/<token>?role=partner|judge`).
- **DB fields**: `founderId`, `partnerId`, `judgeId`, `triRoleCompleteAt` in `challenges` table. `users.proArchitect` flag for founders of completed Tri-Role feuds.
- **Phase Derivation**: `computePhase` returns 'pending' if `triRoleCompleteAt IS NULL`. Upon Tri-Role completion, `startAt` and `endAt` are reset to begin the 144-hour clock.
- **Role Flags**: `ChallengeWithStats` and `ChallengeDetail` objects include `triRole` with `isFounder`, `isPartner`, `isJudge` flags.
- **Visibility & Access** (`lib/privateAccess.ts`): Founder/Partner/Judge always pass. Invite-cookie or `?inviteToken=` query holders pass. Otherwise, only public arenas past the Tri-Role gate (`triRoleCompleteAt IS NOT NULL`) are visible — pending arenas are participant-only on direct GET too, even when `visibility='public'`, so non-participants cannot discover them via ID enumeration. List queries in `lib/challengeQueries.ts` apply the same filter.
- **Auto-close safety** (`lib/challengeQueries.ts → refreshChallengeStatuses`): skips rows where `triRoleCompleteAt IS NULL` so pending arenas with placeholder timestamps are never auto-closed. When `routes/invites.ts` completes the Tri-Role, it resets `status='active'` alongside fresh `startAt`/`endAt`/`triRoleCompleteAt` to defend against pre-fix closed-while-pending rows.
- **Invite Endpoint**: `POST /api/invites/:token/accept` body `{ role?: 'partner'|'judge' }` runs in a transaction with `SELECT ... FOR UPDATE` on the challenge row to prevent concurrent slot-claim races. Returns `{ challengeId, role, slotFilled, triRoleNowComplete }`. The `inviteToken` is only returned in API payloads when the requester is the founder.
- **Frontend Surfacing**: `<TeamView>` displays role slots, showing share URLs for empty slots to the founder only. `pages/challenge.tsx` hides duel/plates/leaderboard sections during the 'pending' phase. `pages/invite.tsx` parses `?role=` and POSTs it. `<Navbar>` displays a "Pro Architect" pill for qualified users. `<PhaseBadge>` and `<PhaseTimeline>` both have explicit `pending` rendering ("Awaiting Tri-Role").

**Gamification (PDF spec §1 + §2 — Guest-to-Architect loop):**
- **Point sources** (additive, all atomic with their triggering action):
  - **+10** when a Founder posts a link (`routes/sourceLinks.ts` POST). Wrapped in a transaction with the source-link insert + challenge insert.
  - **+50** to the Founder when the Tri-Role completes (`routes/invites.ts`). Lives inside the existing `FOR UPDATE` transaction; only fires on the NULL→NOW transition of `triRoleCompleteAt`. Same UPDATE also flips `proArchitect=true`.
  - **+5** per submission. **+1** per vote received by the author **and +2 to the voter** for participating (`routes/votes.ts`, both updates inside the existing tx as the vote insert; un-vote refunds both with `GREATEST(0, …)` clamps).
  - **+100** + `winCount++` to the author of the top-voted submission when an arena closes (`lib/challengeQueries.ts → refreshChallengeStatuses`).
  - **+50** Architect Bonus when a Tri-Role participant submits the post-Arena 3-question survey (`routes/surveys.ts`). One row per `(challenge, user)` via unique index on `arena_surveys`; insert uses `onConflictDoNothing` so re-submitting is a no-op. The +50 only fires when the insert returns a new id.
- **Winner payout** (`winner_payout_at timestamptz` column on `challenges`): single-statement CTE using `FOR UPDATE SKIP LOCKED` to claim payable rows, then `GROUP BY winner_user_id` so a user winning N arenas in one batch gets +N×100 / +N wins in a single grouped UPDATE. Empty-arena rows still get `winner_payout_at` stamped so they aren't re-scanned. Verified concurrency-safe under 10 parallel refreshes (exactly one payout per arena).
- **Battle Pulse** (`<TeamView>`): 3-segment progress bar above the slot grid that animates to filled state as roles are claimed. Replaces the prior plain "Team N/3" pill.
- **Pre-written invite messages** (`<TeamView>`): each empty slot displays a role-specific message ("🔥 Pull up — I just opened a FineFeud Arena…" / "⚖️ I need an unbiased judge…") that is what gets copied to the clipboard or handed to `navigator.share`, not just the bare URL.
- **Post-Arena Survey** (`<SurveyCard>` in `pages/challenge.tsx`): rendered only when `phase ∈ {outcome, closed}` AND requester is founder/partner/judge. Three questions (whose plate would you cook / 1-5 rating / what dish next). `POST /challenges/:id/survey` locks the challenge with `FOR UPDATE` inside the tx, re-checks phase + participant server-side, and awards the +50 atomically with the survey insert. Submitted state is fetched via `GET /challenges/:id/survey` and renders a calm "+50 banked" receipt instead of the form.
- **Architect Streak / 2nd-Arena CTA** (`pages/home.tsx`): `/users/me` returns a server-computed `foundedClosedCount` (count of closed challenges where `founder_id = req.userId`). The home hero shows a "Start Your 2nd Arena" tile when `foundedClosedCount ≥ 1` and switches to a FineFeud Pro upsell variant when `≥ 2`. The CTA refocuses the paste-link input.

**Brand & UI System (HelloFresh-inspired):**
- **Palette**: Primary deep recipe-card green (`HSL 145 64% 28%`), accent burnt-orange (`HSL 22 92% 44%`), warm cream background (`HSL 36 33% 97%`). Dark mode is supported.
- **Typography**: Fraunces serif for display/headings, Outfit sans for body. Custom utility classes for styling.
- **Arena Card**: 4:3 cover with platform/sponsor pills, countdown, title, and CTA.
- **Arena Page**: Duel section shows top-2 submissions, with a "More plates" grid below.
- **Pantry Bar**: Fixed bottom bar for sponsored content, appearing conditionally.

**Codegen Specifics**: `lib/api-spec/orval.config.ts` configures Orval to avoid duplicate identifier conflicts by omitting the `schemas` key and setting `indexFiles: false` for the Zod target. The `lib/api-spec/package.json` script then rewrites `lib/api-zod/src/index.ts` to export generated API types.

# External Dependencies

- **pnpm**: Monorepo management and package manager.
- **Node.js**: Runtime environment.
- **TypeScript**: Programming language.
- **Express 5**: Backend API framework.
- **PostgreSQL**: Database system.
- **Drizzle ORM**: Object-Relational Mapper for PostgreSQL.
- **Zod**: Schema validation library.
- **Orval**: API client and schema generator from OpenAPI specifications.
- **esbuild**: Bundler for CJS output.
- **React**: Frontend UI library.
- **Vite**: Frontend build tool.
- **wouter**: Frontend routing library.
- **TanStack Query**: Data fetching and caching library for React.
- **shadcn/ui**: UI component library.
- **Pino-http**: HTTP logger (used for request serialization).