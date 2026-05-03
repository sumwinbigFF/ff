#!/usr/bin/env bash
# Post-merge setup for the FineFeud monorepo.
#
# Runs automatically after every task-agent merge. Idempotent — safe to
# re-run. Fail-fast on any error so the platform surfaces problems
# immediately instead of letting the next workflow start in a half-set
# state.
set -euo pipefail

echo "[post-merge] installing workspace dependencies"
pnpm install --frozen-lockfile

# PDF#6 — sync drizzle schema after every merge. This repo uses
# drizzle-kit push (no separate migration files), so any new columns
# (users.elite_until, users.clerk_user_id, users.claimed_at,
# pantry_clicks, processed_stripe_events, etc.) land here. Skip
# silently if DATABASE_URL is not set (e.g. preview-only environments).
if [ -n "${DATABASE_URL:-}" ]; then
  echo "[post-merge] pushing drizzle schema to database"
  pnpm --filter @workspace/db run push
else
  echo "[post-merge] DATABASE_URL not set, skipping schema push"
fi

# Regenerate OpenAPI client artifacts so any spec changes that landed
# in the merge are reflected in the generated react-query hooks + zod
# schemas before workflows restart.
echo "[post-merge] regenerating OpenAPI client"
pnpm --filter @workspace/api-spec run codegen

# Type-check the whole workspace as a final smoke test. The platform
# treats a non-zero exit as a setup failure, so any drift between the
# new schema and consuming code is caught before traffic resumes.
echo "[post-merge] typechecking workspace"
pnpm run typecheck

echo "[post-merge] done"
