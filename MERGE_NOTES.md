# PairPlate × FineFeud — Merge Notes

This document records the concrete differences between the **Replit MVP build**
(`replit-pairplate-mvp` branch) and the **existing production codebase**
(`main` / `origin/main`). Use it as a step-by-step guide when pulling features
from the Replit branch into `main`.

---

## 1. Auth — keep Clerk, drop custom sessions

| | Existing (`main`) | Replit MVP |
|---|---|---|
| **Provider** | Clerk (`@clerk/express`, `@clerk/react`) + guest `ff_uid` cookie | Custom SHA-256 password hash + session cookie |
| **User identity** | `ff_uid` (text, may be guest) → promoted to `clerkUserId` on sign-in | Integer serial PK, `username` + `email` columns |
| **Frontend** | `<ClerkProvider>`, `<ClaimGateProvider>`, SSO callback route, referral capture hook | Custom `/login` / `/register` pages, cookie-based `useSession` hook |
| **API middleware** | `clerkMiddleware()` + `sessionMiddleware` (guest ff_uid) + `requireClaimed` + `requireActive` | `requireAuth` / `optionalAuth` reading cookie `pp_session` |

**Action**: Keep Clerk and the existing middleware stack entirely. Do **not** add the Replit `sessions` table or `session.ts` lib. To adopt the Replit API routes, replace their `requireAuth` / `optionalAuth` imports with the existing `requireClaimed` / `requireActive` (or a thin adapter shim).

---

## 2. Database — additive migration only

### 2a. `users` table — irreconcilable schemas; extend theirs

The existing `users` table (`lib/db/src/schema/users.ts`) uses a **text primary key** (Clerk/guest ID) and has columns the Replit build lacks entirely: `points`, `winCount`, `streakDays`, `proArchitect`, `proUntil`, `eliteUntil`, `proCreditsCents`, `masterArchitect`, `referralCount`, `fineFeudTickets`, `clerkUserId`, `participantStatus`, `foodInterests`, `userBadges`.

The Replit build added: `username`, `avatarUrl`, `city`, `skillLevel`, `onboardingComplete`.

**Action**: Add the following nullable columns to the **existing** `users` table via migration:

```sql
ALTER TABLE users
  ADD COLUMN IF NOT EXISTS username        text UNIQUE,
  ADD COLUMN IF NOT EXISTS avatar_url      text,
  ADD COLUMN IF NOT EXISTS city            text,
  ADD COLUMN IF NOT EXISTS skill_level     text,
  ADD COLUMN IF NOT EXISTS onboarding_complete boolean NOT NULL DEFAULT false;
```

Do **not** use the Replit `lib/db/src/schema/users.ts` — it conflicts completely. The schema file to update is the existing one.

### 2b. `challenges` table — keep existing, rename Replit's

The existing `challenges` table is deeply coupled to `sourceLinks`, has `founderId/partnerId/judgeId`, `triRoleCompleteAt`, `battleStyle`, `inviteToken`, etc. The Replit version is a stub.

**Action**: Keep the existing `challenges` schema as-is. Do **not** import from `lib/db/src/schema/challenges.ts` in the Replit branch.

### 2c. `votes` table — name collision; different resources

Existing `votes` are cast **on submissions** (challenge entries). Replit `votes` are cast **on battles** (food battle A vs B).

**Action**: Rename the Replit votes table to `battle_votes` in both the schema file and all routes that reference it before merging. The existing `votes` table stays untouched.

### 2d. New tables to add (safe, additive)

These tables exist **only** in the Replit build and can be added without touching anything existing:

| Table | Schema file | Notes |
|---|---|---|
| `posts` | `lib/db/src/schema/posts.ts` | New content model (dish/recipe/battle/roundup) |
| `battles` | `lib/db/src/schema/battles.ts` | Rename `votes` FK → `battle_votes` first |
| `battle_votes` | `lib/db/src/schema/battles.ts` (renamed) | See §2c |
| `saves` | `lib/db/src/schema/interactions.ts` | Post save collections |
| `comments` | `lib/db/src/schema/interactions.ts` | Per-post threaded comments |
| `feed_events` | `lib/db/src/schema/interactions.ts` | Scroll/watch tracking |
| `activity` | `lib/db/src/schema/interactions.ts` | Notification inbox |
| `user_preferences` | `lib/db/src/schema/users.ts` (Replit) | Taste onboarding preferences |

**Migration to run after adding schemas:**
```bash
pnpm --filter @workspace/db run push
```

### 2e. Do NOT add from Replit

- `sessions` table — not needed with Clerk
- Replit's `users` table definition — conflicts with existing

---

## 3. API server — additive route files

### 3a. Routes to add as new files (no conflicts)

Copy these files from the `replit-pairplate-mvp` branch into `artifacts/api-server/src/routes/`:

| File | Endpoints | Notes |
|---|---|---|
| `posts.ts` | `GET/POST /posts`, `GET/DELETE /posts/:id` | Swap `requireAuth` → `requireClaimed` |
| `saves.ts` | `GET/POST /saves`, `DELETE /saves/:postId` | Swap auth middleware |
| `comments.ts` | `GET /posts/:id/comments`, `POST /posts/:id/comments` | Swap auth middleware |
| `battles-new.ts` | `GET/POST /battles`, `GET /battles/:id`, `POST /battles/:id/vote`, `GET /battles/leaderboard` | Rename file; rename `vote` table reference to `battle_votes` |
| `explore.ts` | `GET /explore`, `GET /explore/shelves`, `GET /trending` | Extract from Replit's `feed.ts` |
| `activity.ts` | `GET /activity` | Extract from Replit's `profile.ts` |
| `preferences.ts` | `GET/PUT /preferences` | Extract from Replit's `profile.ts` |

**Do NOT copy:**
- `auth.ts` — Clerk handles auth; this entire file is replaced by existing Clerk flow
- `session.ts` — same reason
- `profile.ts` as-is — conflicts with existing `me.ts` (which already serves `/me/profile`); extract only the preferences + activity routes

### 3b. Routes to update in existing files

**`artifacts/api-server/src/routes/index.ts`** — register the new route files above after existing ones:

```ts
// Add after existing imports:
import postsRouter from "./posts";
import savesRouter from "./saves";
import commentsRouter from "./comments";
import battlesNewRouter from "./battles-new";
import exploreRouter from "./explore";
import activityRouter from "./activity";
import prefsRouter from "./preferences";

// Add after existing router.use() calls:
router.use(postsRouter);
router.use(savesRouter);
router.use(commentsRouter);
router.use(battlesNewRouter);
router.use(exploreRouter);
router.use(activityRouter);
router.use(prefsRouter);
```

### 3c. Existing feed route — two options

The existing `GET /feed` (in `artifacts/api-server/src/routes/feed.ts`) returns challenge arenas ranked by entry velocity. The Replit feed returns `posts` (dishes, recipes, battles) with TikTok-style cursor pagination.

**Option A — two feeds**: Keep existing `/feed` (challenge feed), add Replit's as `/posts/feed` or `/social/feed`.

**Option B — replace**: If the goal is to move away from challenge-arena feed to social post feed, replace the existing `feed.ts` with Replit's version. Requires updating the frontend `FeedPage` component to consume the new response shape.

### 3d. `artifacts/api-server/src/app.ts` — already compatible

The existing `app.ts` already has `cookieParser`, CORS with `credentials: true`, and the Clerk middleware. The Replit `app.ts` changes are already reflected in production. No changes needed here.

---

## 4. OpenAPI spec — merge, re-run codegen

Both branches have `lib/api-spec/openapi.yaml` with different schemas. The Replit version is more complete for social post/battle/save/comment/explore endpoints.

**Action**:
1. Open both specs side-by-side
2. Copy Replit's new `paths` entries into the existing spec:
   - `/posts`, `/posts/{id}`, `/posts/{id}/comments`, `/posts/{id}/saves`
   - `/battles` (the social battle model, distinct from challenge-based battles)
   - `/saves`, `/explore`, `/explore/shelves`, `/trending`
   - `/activity`, `/preferences`
3. Copy Replit's new `components/schemas` entries:
   - `Post`, `Battle`, `BattleDetail`, `Vote`, `Save`, `Comment`, `FeedItem`, `FeedPage`, `ExploreShelf`, `ActivityItem`, `UserPreferences`
4. Re-run codegen:

```bash
pnpm --filter @workspace/api-zod run generate
pnpm --filter @workspace/api-client-react run generate
```

---

## 5. Frontend (artifacts/platepair) — adopt design + add pages

### 5a. Design system — apply Replit's visual direction to existing app

The Replit build uses a "midnight street food market" aesthetic. It can be layered over the existing app without changing its structure.

**Files to update:**

| File | What to change |
|---|---|
| `artifacts/platepair/src/index.css` | Import `Outfit` + `Inter` fonts (Google Fonts), set dark-mode CSS vars: `--background: 222 18% 7%`, `--primary: 28 95% 55%` (amber/orange), update font-family to `'Outfit'` for headings, `'Inter'` for body |
| `artifacts/platepair/tailwind.config.ts` | Ensure `darkMode: 'class'` and add amber/orange to the palette |
| `artifacts/platepair/src/App.tsx` | Add `dark` class to root `<html>` element (or body wrapper) |

### 5b. New pages to add

Copy these from `artifacts/pairplate/src/pages/` into `artifacts/platepair/src/pages/`:

| Page file | Route | Description |
|---|---|---|
| `explore.tsx` | `/explore` | Horizontal-scroll shelves, category chips, search |
| `create.tsx` | `/create` | Multi-step post creation (dish / recipe / battle / challenge entry) |
| `activity.tsx` | `/activity` | Notification inbox (votes received, saves, comments) |

Register in `artifacts/platepair/src/App.tsx`:
```tsx
import ExplorePage from "@/pages/explore";
import CreatePage from "@/pages/create";
import ActivityPage from "@/pages/activity";

// Inside <Switch>:
<Route path="/explore" component={ExplorePage} />
<Route path="/create" component={CreatePage} />
<Route path="/activity" component={ActivityPage} />
```

### 5c. Feed page — upgrade to snap-scroll cards

The existing `/feed` page renders challenge cards in a list. The Replit version is full-screen snap-scroll (TikTok-style).

**Decision required**: Replace `artifacts/platepair/src/pages/feed.tsx` with the Replit version if the product direction is toward the social post feed. If both feeds should coexist, keep existing `/feed` for challenges and add `/social` for the post feed.

The Replit feed card component is in:
`artifacts/pairplate/src/components/feed/` (FeedCard, BattleVoteCard, FeedActionBar)

### 5d. Bottom nav — add Explore + Create tabs

The existing `MobileTabBar` has destinations for Home, Feed, Battles, Profile. Add Explore and Create:

```tsx
// In artifacts/platepair/src/components/layout/mobile-tabbar.tsx
{ href: "/explore", icon: Search, label: "Explore" },
{ href: "/create",  icon: Plus,   label: "Create"  },
{ href: "/activity",icon: Bell,   label: "Activity" },
```

### 5e. Pages to keep as-is from existing `main`

These pages have no equivalent in the Replit build and should not be touched:

- `home.tsx` — landing / challenge browse
- `challenge.tsx` — challenge detail + submission flow
- `leaderboard.tsx` — points leaderboard
- `winners.tsx` — weekly winners
- `battles.tsx` — existing battles page
- `planner.tsx` — Vibe Cook planner
- `outings.tsx` + `outing-detail.tsx` — group dining events
- `architect.tsx` — admin dashboard
- `invite.tsx` — invite accept flow

### 5f. Auth/Onboarding — keep Clerk flow entirely

The Replit `/login`, `/register`, and `/onboarding` pages should **not** be copied — the existing app uses Clerk's `<SignIn>` / `<SignUp>` components, `<ClaimGateProvider>`, and `<OnboardingModal>`. These are more capable and production-ready. The Replit preference-selection onboarding chips can be incorporated into the existing `<OnboardingModal>` as an additional step.

---

## 6. Components to cherry-pick from Replit build

These components are self-contained and can be copied with minimal modification:

| Component | Location in Replit build | Use case |
|---|---|---|
| `FeedCard` | `src/components/feed/FeedCard.tsx` | Full-screen post card with gradient overlay |
| `BattleVoteCard` | `src/components/feed/BattleVoteCard.tsx` | Split A/B vote UI with live percentages |
| `FeedActionBar` | `src/components/feed/FeedActionBar.tsx` | Right-rail save/comment/share buttons |
| `ExploreShelf` | `src/components/explore/ExploreShelf.tsx` | Horizontal scroll shelf with title |
| `CategoryChip` | `src/components/explore/CategoryChip.tsx` | Pill-style filter chips |
| `CreateStepPicker` | `src/components/create/StepPicker.tsx` | Animated post-type selection |
| `ProfileStats` | `src/components/profile/ProfileStats.tsx` | Win/save/post counter grid |

---

## 7. Suggested merge order

Follow this order to avoid breaking the running app:

1. **Add new DB columns to `users`** (§2a) — safe ALTER TABLE, no downtime
2. **Add new tables** (§2d) — additive, no risk
3. **Update auth middleware references** in new route files (§3a) — replace `requireAuth` → `requireClaimed`
4. **Register new API route files** in `routes/index.ts` (§3b)
5. **Merge OpenAPI specs + re-run codegen** (§4)
6. **Apply design system** to `index.css` + Tailwind config (§5a)
7. **Add new frontend pages** (§5b) + register routes
8. **Cherry-pick components** (§6)
9. **Decide on feed strategy** (§3c, §5c) — then implement

---

## 8. What NOT to port from the Replit build

| Item | Reason |
|---|---|
| `artifacts/api-server/src/lib/session.ts` | Replaced by existing Clerk + `sessionMiddleware` |
| `artifacts/api-server/src/routes/auth.ts` | Replaced by Clerk |
| Replit `lib/db/src/schema/users.ts` | Conflicts with existing users table |
| Replit `lib/db/src/schema/challenges.ts` | Conflicts with existing (much richer) challenges table |
| Replit `sessions` DB table | Not needed |
| Replit `artifacts/pairplate/src/pages/login.tsx` | Replaced by Clerk `<SignIn>` |
| Replit `artifacts/pairplate/src/pages/register.tsx` | Replaced by Clerk `<SignUp>` |
| Replit `artifacts/pairplate/src/pages/onboarding.tsx` (auth layer) | Replaced by `<ClaimGateProvider>` + `<OnboardingModal>` |

---

*Generated from comparison of `replit-pairplate-mvp` (Replit build) vs `origin/main` (FineFeud/PlatePair production). Last updated: July 2026.*
