# Workspace

## Overview

pnpm workspace monorepo using TypeScript. Each package manages its own dependencies.

## Stack

- **Monorepo tool**: pnpm workspaces
- **Node.js version**: 24
- **Package manager**: pnpm
- **TypeScript version**: 5.9
- **API framework**: Express 5
- **Database**: PostgreSQL + Drizzle ORM
- **Validation**: Zod (`zod/v4`), `drizzle-zod`
- **API codegen**: Orval (from OpenAPI spec)
- **Build**: esbuild (CJS bundle)

## Key Commands

- `pnpm run typecheck` — full typecheck across all packages
- `pnpm run build` — typecheck + build all packages
- `pnpm --filter @workspace/api-spec run codegen` — regenerate API hooks and Zod schemas from OpenAPI spec
- `pnpm --filter @workspace/db run push` — push DB schema changes (dev only)
- `pnpm --filter @workspace/api-server run dev` — run API server locally
- `pnpm exec tsx artifacts/api-server/src/scripts/seed.ts` — reset and reseed the FineFeud database

See the `pnpm-workspace` skill for workspace structure, TypeScript setup, and package details.

## Product: FineFeud

**FineFeud** (artifact: `artifacts/platepair`, slug `platepair`, served at `/`) is a food-only platform that turns shared food-hack links (TikTok / Instagram / YouTube) into week-long community cook-offs. Users paste a link → system auto-generates a 7-day battle → cooks submit plate photos in the prep phase → community 1-tap votes in the voting phase → outcome phase reveals the winner → leaderboards.

### Architecture

- **Frontend**: React + Vite + wouter routing + TanStack Query + shadcn/ui (`artifacts/platepair`)
- **Backend**: Express 5 API at `/api` (`artifacts/api-server`)
- **Auth**: Anonymous session via `ff_uid` cookie; user auto-created on first request (see `artifacts/api-server/src/middlewares/session.ts`). Generated display name like `SizzlingSkillet42`.
- **DB schema** (`lib/db/src/schema/`): `users`, `user_badges`, `source_links`, `challenges`, `submissions`, `votes`
- **API contract**: `lib/api-spec/openapi.yaml` (source of truth) → orval generates React Query hooks (`@workspace/api-client-react`) and Zod schemas (`@workspace/api-zod`)

### Core data flow

- POST `/api/source-links` → creates a `source_links` row + immediately spawns a 144-hour (6-day) `challenges` row, returns both.
- Challenges auto-close when `end_at <= NOW()` (refreshed lazily on every challenge query in `lib/challengeQueries.ts`).
- Submissions earn the author 5 points; each received vote adds 1 point to the author. Removing a vote subtracts 1.
- Top 3 per challenge surfaced via `/api/challenges/:id/leaderboard`. Daily winners (created today, top-voted submission per challenge) at `/api/challenges/daily-winners`.
- Badges (`FIRST_PLATE`, `BUDGET_KING`, `HIGH_PROTEIN`, `TOP_CHEF`) re-evaluated after each submission via `lib/badges.ts`.

### Battle lifecycle (Prep → Voting → Outcome)

Each battle proceeds through three phases derived **in code** from `startAt` / `endAt`. There is no DB phase column — `artifacts/api-server/src/lib/lifecycle.ts` exports `PREP_HOURS=60`, `VOTE_HOURS=60`, `OUTCOME_HOURS=24`, plus `lifecycleDates(start, end)` and `computePhase(start, end, status)`. The split is **proportional** (PREP/TOTAL, VOTE/TOTAL ratios) so legacy 48h challenges still partition cleanly.

- `phase: 'prep' | 'voting' | 'outcome' | 'closed'` is appended on both list and detail responses (`ChallengeWithStats` and `ChallengeDetail` in `lib/api-spec/openapi.yaml`), along with `prepEndAt` / `voteEndAt` ISO timestamps. The detail route serializer in `routes/challenges.ts` and the list serializer in `lib/challengeQueries.ts` must both call `lifecycleDates()` + `computePhase()` — keep them in sync.
- **Server gates**: `routes/submissions.ts` rejects new submissions when `phase !== 'prep'`; `routes/votes.ts` rejects votes when `phase !== 'voting'`. Both return 403 with a phase-aware message.
- **Client live phase**: `challenge.tsx` lifts a `useLivePhase()` hook **above all early returns** (it accepts `undefined`) and re-derives the phase every 30s from absolute timestamps so a user sitting on the page across a phase boundary sees correct gating without a refetch. `canVote = livePhase === 'voting'` is threaded into `<DuelSide>` and `<PlateCard>`.
- **`<PhaseTimeline>`** (`components/phase-timeline.tsx`): 3-segment progress bar with active-segment fill, labels, and "Voting opens / Voting closes / Arena closes" countdown.
- **`<NextActionsCard>`** (`components/next-actions-card.tsx`): renders **exactly 3 tiles** (cognitive guard from PDF spec). Tiles 2-3 are always **Share & Recruit** (copy-link) and **Get Ingredients** (sponsor link if present, else `https://www.instacart.com/store/s?k=${title}`). Tile 1 is phase-shifted: prep → "Cook & Compete" (opens submit dialog), voting → "Vote in The Duel" (smooth-scrolls to duel), outcome/closed → "See the winner". `SubmitDialog` is controlled (`open` / `onOpenChange`) so the card can drive it.
- **Outcome winner banner**: amber strip at the top of `challenge.tsx` when `livePhase === 'outcome' || 'closed'` showing the current `leaderboard[0]` username + vote count.
- **Home `<PhasePill>`**: replaces the old generic countdown chip on `<ArenaCard>` and is color-coded per phase (green prep, orange voting, amber outcome).


### Pages

- `/` — Home: hero with paste-link form (`useCreateSourceLink`), "Make it a private feud" toggle, "Active Now" grid (`useListActiveChallenges`), "Past Showdowns" grid (`useListChallenges({ status: 'closed' })`).
- `/challenges/:id` — Detail: outcome winner banner (when applicable), source link, `<PhaseTimeline>` + cooks/votes stats + `<NextActionsCard>` sidebar, Duel section (top-2), more-plates grid, Top Chef list. Submissions are gated to prep phase, votes gated to voting phase (server-enforced + UI-disabled). For private feuds: PRIVATE pill in the header chip row, plus a creator-only invite-link banner.
- `/invite/:token` — Invite acceptance page: POSTs to `/api/invites/:token/accept` (sets the `ff_invite_<id>` cookie), then redirects to `/challenges/:id`. Guarded with `firedRef` against StrictMode double-mount.
- `/leaderboard` — Global leaderboard (`useGetUserLeaderboard`).
- `/winners` — Today's daily winners (`useGetDailyWinners`).

### Private Feuds (invite-only arenas)

Architect's Ecosystem PDF "validation among friends" loop. A creator pastes a link with **Make it a private feud** toggled → server generates a 12-byte `inviteToken` (base64url) → sets the creator's invite cookie → redirects to the challenge page where an inline banner exposes the share URL `${origin}${BASE_URL}invite/${inviteToken}`.

- **DB** (`lib/db/src/schema/challenges.ts`): `visibility` (text, default `'public'`), `inviteToken` (text, nullable, **unique**), `creatorUserId` (text, nullable). Unique constraint is safe because `NULL`s don't collide.
- **Visibility filter** (`lib/challengeQueries.ts → getChallengesWithStats(filter, requesterUserId)`): `(visibility='public' OR (visibility='private' AND creator_user_id=$requesterUserId))`. The creator sees their own private feuds in their feed; everyone else sees only public.
- **Access gate** (`lib/privateAccess.ts → canAccessChallenge`): allows when (a) public, (b) requester is the creator, (c) `ff_invite_<id>` cookie matches, or (d) `?inviteToken=` query matches (sets the cookie as a side effect). Helper `loadAccessibleChallenge(id)` does the minimum-cost lookup. **Every challenge-derived read endpoint is gated**: GET `/api/challenges/:id`, GET `/api/challenges/:id/leaderboard`, GET/POST `/api/challenges/:id/submissions`, POST `/api/submissions/:id/vote`. Always gate **before** the phase gate. `/api/challenges/daily-winners` filters by `visibility='public'` directly. `/api/source-links` (list) filters via `EXISTS` to source links that have at least one accessible challenge; `/api/source-links/:id` (single) returns 404 unless the requester can access at least one of the source link's challenges. 403 with `"This is a private feud — invite required."` on miss.
- **`isCreator` flag**: ChallengeDetail (and the create-source-link response) include a server-computed `isCreator: boolean` field. The client **must not** compare user IDs itself — it can race with `useGetMe` and produce stale results. The Lock-banner on the arena page is gated by `challenge.isCreator === true`.
- **Invite endpoint** (`routes/invites.ts`): `POST /api/invites/:token/accept` looks up the challenge by `inviteToken`, sets `ff_invite_<id>` cookie (1-year, httpOnly, sameSite=lax), returns `{ challengeId }`. 404 on unknown token. The pino-http req serializer in `app.ts` redacts `/api/invites/:token` path segments to `[REDACTED]` so tokens never appear in logs.
- **Cookie naming** is per-challenge (`ff_invite_<id>`) so a user can hold many invites simultaneously.
- **Seed** (`artifacts/api-server/src/scripts/seed.ts`): one private challenge "Kitchen Crew Ramen Cook-Off" with stable token `demo-invite-private-feud-2026` (creator = first seeded user) for reproducible testing.

### Brand & UI system (HelloFresh-inspired recipe-card aesthetic)

- **Palette** (`artifacts/platepair/src/index.css`): primary deep recipe-card green `HSL 145 64% 28%`, accent burnt-orange `HSL 22 92% 44%` (reserved for the Pantry Bar / sponsor pill), warm cream background `HSL 36 33% 97%`. Dark mode mirrors with brighter green primary on a deep green-black bg. Do **not** reintroduce the previous orange-primary palette or the Flame motif.
- **Typography**: Fraunces serif for display/headings (`--app-font-display`), Outfit sans for body. `.font-eyebrow` utility = uppercase, tracking-widest, weight 700. `.recipe-shadow` / `.recipe-shadow-lg` = soft green-tinted shadows for elevated cards.
- **Arena Card** (`home.tsx → ArenaCard`): 4:3 cover, platform pill top-left, sponsor pill top-right, countdown bottom-left, title + prompt + cooks/votes metadata, explicit pill-shaped "Enter the Feud" CTA at the bottom.
- **Arena page** (`challenge.tsx`):
  - **Duel section** renders top-2 by `challenge.leaderboard` order (mapped back to submission objects) so it never disagrees with the Top Chef sidebar's tie-breaks. A/B badges + center "VS" + large h-12 vote buttons.
  - "More plates" grid below for the rest.
  - **Pantry Bar**: fixed bottom region rendered iff `challenge.sponsorUrl && challenge.sponsorName`. Uses `Button asChild` + anchor child (no nested interactives), `aria-label`, `role="region"`, and `paddingBottom: env(safe-area-inset-bottom)` for iOS. Page wrapper adds `pb-24` only when the bar is shown.

### Codegen note

`lib/api-spec/orval.config.ts` deliberately omits the `schemas` key in the zod target and sets `indexFiles: false` to avoid duplicate identifier conflicts with the React Query target. The codegen script in `lib/api-spec/package.json` rewrites `lib/api-zod/src/index.ts` to a single `export * from './generated/api'` after orval runs. **Do not revert this.**
