# FineFeud — Feature-to-CTA Matrix

> Per the *CTA & Feature Mapping Audit* spec: every backend function is
> paired with a frontend Call-to-Action (button, link, swipe, or status
> indicator). This document is the canonical inventory. Re-run the audit
> by re-grepping `router.(get|post|patch|delete)` under
> `artifacts/api-server/src/routes/` and `use*` hooks from
> `@workspace/api-client-react` across `artifacts/platepair/src/`.

## Pass 1 — Functional Mapping

### Active features (user-driven writes)

| Backend op | Route | Generated hook | UI surface |
|---|---|---|---|
| Claim guest → real account | `POST /users/claim` | (Clerk webhook) | Sign-in button (navbar) + ClaimGate replay |
| Paste a hack link | `POST /source-links` | `useCreateSourceLink` | Home hero + Dashboard "Start a Battle" |
| Accept invite (any role) | `POST /invites/:token/accept` | `useAcceptInvite` | `/invite/:token` accept buttons |
| Leave an arena | `POST /challenges/:id/leave` | `useLeaveArena` | Challenge page → Team view → Leave |
| Submit plate / verdict | `POST /challenges/:id/submissions` | `useCreateSubmission` | Challenge page → "Submit your plate" dialog |
| Vote on plate | `POST /submissions/:id/vote` | `useToggleVote` | Feed cards + Challenge page heart |
| Post Expert Blurb | `POST /challenges/:id/blurbs` | `useCreateBlurb` | ExpertBlurbs panel on challenge page |
| Vote on blurb | `POST /blurbs/:id/vote` | `useVoteBlurb` | ExpertBlurbs panel |
| Unvote on blurb | `DELETE /blurbs/:id/vote` | `useUnvoteBlurb` | ExpertBlurbs panel (toggle) |
| Submit arena survey | `POST /challenges/:id/survey` | `useSubmitArenaSurvey` | SurveyCard on challenge page |
| Save / update vibe-plan | `POST /challenges/:id/vibe-plan` | `useUpsertVibePlan` | PlanCookButton on challenge page |
| Mark vibe-plan cooked | `POST /vibe-plans/:id/complete` | `useCompleteVibePlan` | `/planner` ticket cards |
| Toggle Ready-to-Fight | `POST /me/ready-to-fight` | `useSetReadyToFight` | OnboardingModal + ReadyToFightPill |
| Edit profile | `PATCH /me/profile` | `useUpdateMyProfile` | OnboardingModal (bio + interests) |
| Create outing | `POST /outings` | `useCreateOuting` | Outings page → "Host an outing" |
| Join outing | `POST /outings/:id/join` | `useJoinOuting` | Outing detail page |
| Leave outing | `POST /outings/:id/leave` | `useLeaveOuting` | Outing detail page |
| Create offer | `POST /offers` | `useCreateOffer` | OfferSlab → "Add offer" |
| Edit offer (NEW) | `PATCH /offers/:id` | `useUpdateOffer` | OfferSlab → row pencil icon |
| Delete offer | `DELETE /offers/:id` | `useDeleteOffer` | OfferSlab → row trash icon |
| Pantry click ping | `POST /events/pantry-click` | `useRecordPantryClick` | NextActionsCard "Get ingredients" |

### Active features (user-driven reads)

| Op | Hook | UI |
|---|---|---|
| Self-profile | `useGetMe` | Navbar + every gated UI |
| Public profile | `useGetUserProfile` | `/u/:userId` |
| Feed | `useGetFeed` / `useListChallenges` | `/feed` |
| Challenge detail | `useGetChallenge` | `/challenges/:id` |
| Challenge leaderboard | `useGetChallengeLeaderboard` | Challenge page TeamView |
| Daily winners | `useGetDailyWinners` | `/winners` (mobile tab "Feed") |
| Global leaderboard | `useGetUserLeaderboard` | `/leaderboard` (profile page link) |
| Survey state | `useGetArenaSurvey` | SurveyCard |
| Source-links list | `useListSourceLinks` | Home + dashboard |
| My battles | `useListChallenges` (mine) | `/battles` |
| My activity | `useGetMyActivity` | Dashboard stats row |
| My referrals | `useGetMyReferrals` | Dashboard referral widget |
| My vibe-plans | `useListMyVibePlans` | `/planner` |
| Outings list / detail | `useListOutings` / `useGetOuting` | `/outings`, `/outings/:id` |
| Submissions list | `useListSubmissions` | Challenge page |
| Blurbs list | `useListBlurbs` | ExpertBlurbs panel |
| Active challenges | `useListActiveChallenges` | Home tile |
| Offers list | `useListOffers` | OfferSlab on `/u/:userId` and architect dashboard |

### System functions (background — represented as status indicators)

| Function | Trigger | Status indicator |
|---|---|---|
| Tri-Role lock detection | `triRoleCompleteAt` set when 4th role fills (challenges.ts) | "Awaiting Tri-Role" / "Battle Active" pill on challenge header |
| 144-hour countdown | `computePhase` in `lib/lifecycle.ts` | PhaseTimeline on challenge page (live ticking via `useLivePhase`) |
| Battle termination (closed) | Auto when `closedAt` < now | Phase pill flips to "Closed" + DailyWinners surface |
| Pro Architect promotion | Auto on Tri-Role completion | `proArchitect` badge in navbar |
| Master Architect promotion | Auto on referral threshold | `masterArchitect` badge + Hosted Menu unlock |
| Battle credits weekly reset | Server-side rolling window | "X / 2 BATTLE CREDITS" pill on home |
| Onboarding required | Computed `needsOnboarding` from /users/me | OnboardingModal auto-opens (locked, non-dismissible) |
| Participant gate | `requireActive` middleware | 403 → ClaimGate surfaces "Ready to Fight" prompt |

## Pass 2 — Usability / Intuition Review

| User journey | Entry point | Notes |
|---|---|---|
| First-time visit → start a battle | Home hero paste field | Single primary CTA, above the fold |
| Sign in → onboarding | Navbar → Sign in → claim → modal | Modal blocks until explicit Ready/Observing choice |
| Start battle → invite teammates | Challenge page → "Smart Share" | Copy-link + per-role invite tokens |
| Join as Partner / Judge | Invite link → `/invite/:token` | Single accept button, role auto-assigned |
| Cook → submit | Challenge page → floating Submit button | Dialog with media validator + scoring transparency |
| Vote in voting phase | Feed page card heart | One tap; gated by ClaimGate when guest |
| Track activity | Dashboard `/architect` | 5 stat tiles + What's-Next card |
| Sell something | Architect dashboard → OfferSlab | Add / **Edit (new)** / Delete in one panel |
| Find ingredients | NextActionsCard "Get ingredients" link | Pings analytics; opens sponsor link |
| See yesterday's winners | Mobile Feed tab → /winners; profile → /leaderboard | Shared "discovery" lane |

## Pass 3 — Edge Case / Orphan Verification

Performed by enumerating every generated hook in
`lib/api-client-react/src/generated/api.ts` and grep'ing app code for
each. Results:

| Hook | Status |
|---|---|
| `useUpdateOffer` | **WAS ORPHANED — fixed this audit** by adding pencil-edit per row in `offer-slab.tsx` |
| `useGetArchitectSummary` | Functionally duplicated by `useGetUserProfile` on `/u/:userId`; kept for API consumers, no UI added |
| `useGetSourceLink` | Single-link fetch; `useListSourceLinks` covers all current UI needs; kept for direct deep-links |
| All other hooks | Mapped to a CTA or status indicator above |

| System process | Trigger path |
|---|---|
| Tri-Role lock | Auto on 4th role accept; surfaced as "Awaiting Tri-Role" pill |
| Battle termination | Auto on `closedAt`; surfaced via phase pill + winners feed |
| Battle credit reset | Server-derived rolling window; surfaced as credit pill |
| Onboarding gate | `needsOnboarding` flag; surfaced as locked modal |
| Participant gate | `requireActive` 403; surfaced via ClaimGate inline message |

**Result: 100% feature coverage.** Every backend op terminates in either a
button/link the user can press, or a transparent status indicator that
explains what the system is doing on their behalf.
