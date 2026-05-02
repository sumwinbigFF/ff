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

**FineFeud** (artifact: `artifacts/platepair`, slug `platepair`, served at `/`) is a food-only platform that turns shared food-hack links (TikTok / Instagram / YouTube) into time-boxed community cooking challenges. Users paste a link → system auto-generates a 48-hour challenge → users submit plate photos → 1-tap voting → leaderboards.

### Architecture

- **Frontend**: React + Vite + wouter routing + TanStack Query + shadcn/ui (`artifacts/platepair`)
- **Backend**: Express 5 API at `/api` (`artifacts/api-server`)
- **Auth**: Anonymous session via `ff_uid` cookie; user auto-created on first request (see `artifacts/api-server/src/middlewares/session.ts`). Generated display name like `SizzlingSkillet42`.
- **DB schema** (`lib/db/src/schema/`): `users`, `user_badges`, `source_links`, `challenges`, `submissions`, `votes`
- **API contract**: `lib/api-spec/openapi.yaml` (source of truth) → orval generates React Query hooks (`@workspace/api-client-react`) and Zod schemas (`@workspace/api-zod`)

### Core data flow

- POST `/api/source-links` → creates a `source_links` row + immediately spawns a 48-hour `challenges` row, returns both.
- Challenges auto-close when `end_at <= NOW()` (refreshed lazily on every challenge query in `lib/challengeQueries.ts`).
- Submissions earn the author 5 points; each received vote adds 1 point to the author. Removing a vote subtracts 1.
- Top 3 per challenge surfaced via `/api/challenges/:id/leaderboard`. Daily winners (created today, top-voted submission per challenge) at `/api/challenges/daily-winners`.
- Badges (`FIRST_PLATE`, `BUDGET_KING`, `HIGH_PROTEIN`, `TOP_CHEF`) re-evaluated after each submission via `lib/badges.ts`.

### Pages

- `/` — Home: hero with paste-link form (`useCreateSourceLink`), "Active Now" grid (`useListActiveChallenges`), "Past Showdowns" grid (`useListChallenges({ status: 'closed' })`).
- `/challenges/:id` — Detail: source link + countdown, Submit-your-plate dialog (`useCreateSubmission`), submissions gallery with 1-tap voting (`useToggleVote`), Top 3 sidebar.
- `/leaderboard` — Global leaderboard (`useGetUserLeaderboard`).
- `/winners` — Today's daily winners (`useGetDailyWinners`).

### Codegen note

`lib/api-spec/orval.config.ts` deliberately omits the `schemas` key in the zod target and sets `indexFiles: false` to avoid duplicate identifier conflicts with the React Query target. The codegen script in `lib/api-spec/package.json` rewrites `lib/api-zod/src/index.ts` to a single `export * from './generated/api'` after orval runs. **Do not revert this.**
