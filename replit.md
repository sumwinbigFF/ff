# Overview

FineFeud is a pnpm workspace monorepo developing a food-centric platform. It converts shared food-hack links from social media into week-long community cook-off challenges. Users submit links, and the system automates a 7-day battle where participants submit plate photos, the community votes, and winners are announced, contributing to leaderboards. The project aims to create an engaging platform for food enthusiasts to compete, share culinary creations, and foster a vibrant community around food hacks, enhancing user engagement and content generation in the culinary space.

# User Preferences

I prefer concise and clear explanations.
I value an iterative development approach, with frequent, small, and well-tested changes.
Please ask for confirmation before making any significant architectural or design changes.
I prefer detailed explanations for complex logic or design decisions.

# System Architecture

The project is structured as a pnpm monorepo utilizing Node.js 24 and TypeScript 5.9.

**Monorepo Tools & Tech Stack:**
- **Monorepo tool**: pnpm workspaces
- **Node.js**: 24
- **TypeScript**: 5.9
- **API Framework**: Express 5
- **Database**: PostgreSQL with Drizzle ORM
- **Validation**: Zod
- **API Codegen**: Orval (from OpenAPI spec)
- **Build Tool**: esbuild

**FineFeud Application Architecture:**
- **Frontend**: React, Vite, wouter for routing, TanStack Query, and shadcn/ui. The frontend is located in `artifacts/platepair/` but the user-facing brand is FineFeud.
- **Backend**: Express 5 API, served from `artifacts/api-server`.
- **Authentication**: Anonymous sessions using an `ff_uid` cookie; users are auto-created.
- **Database Schema**: Includes tables for `users`, `user_badges`, `source_links`, `challenges`, `submissions`, `votes`, `arena_surveys`, `referrals`, and `offers`.
- **API Contract**: Defined by `lib/api-spec/openapi.yaml`, generating React Query hooks and Zod schemas.

**Core Features & Logic:**
- **Challenge Creation**: Users initiate challenges by posting source links.
- **Challenge Lifecycle**: Challenges automatically close based on a `144-hour` duration. Submissions and votes contribute to participant scores.
- **Leaderboards**: Top submissions and daily winners are featured.
- **Badges**: Dynamic badge assignment (e.g., `FIRST_PLATE`) based on user activities.
- **Arena, Voting & Conversion Engine**:
    - **Categories**: 6 universal taxonomy values attached to `source_link` for filtering.
    - **Buzz Feed**: `/feed?sort=trending` orders by submission velocity; supports category filtering.
    - **Expert Blurbs**: User-submitted "Community Wisdom" hot-takes per arena, with voting.
    - **FineFeud Elite Tier**: Offers 5x voting power, higher arena creation caps, and extended leaderboard access.
    - **AI Moderation**: Utilizes `gpt-5-nano` for content moderation on user-generated text.
    - **Internationalization (i18n)**: Supports English and Spanish, with locale persisted in `localStorage`.
- **Battle Lifecycle**: Challenges progress through Pending, Prep, Voting, and Outcome phases, derived programmatically.
- **Tri-Role Viral Loop**: Challenges require a Founder, Partner, and Judge to be filled via invite links before starting.
- **Gamification**: Points awarded for various actions (link posting, role completion, submissions, votes, surveys). Includes a winner payout system and a post-arena survey.
- **Recursive Referral Tree & Tiered Rewards**: Tracks user referrals and grants tiered rewards (e.g., `pro_until` extensions, credit).
- **Architect Dashboard (`/architect`)**: Displays referral progress, performance, and allows `master_architect` users to manage "Offer Slabs".
- **Offer Slab CMS**: Manages offers with CRUD operations, restricted by user ownership and `master_architect` status.
- **Feed Page (`/feed`)**: Displays recent public arenas with thumbnails, phase, founder, and CTAs.
- **Brand & UI System**: HelloFresh-inspired palette (deep green, burnt-orange, cream), specific typography (Fraunces, Outfit), and consistent component design (e.g., Arena Card, Pantry Bar).
- **Vibe-Check Scheduler**: Allows users to plan cooking challenges with target dates, locations, and weather reports. Elite users gain tickets upon completion.
- **Ongoing-Cost Feature Strategy**: Features with ongoing costs are tiered, offering a free preview/trial before becoming Elite-only, to manage costs and incentivize upgrades.
- **Integration Hub**: Provides UI components (`<ArenaHeader>`, pantry click tracking, `/winners` upsell) and sets the stage for external integrations like Clerk and Stripe for authentication and payments.

# External Dependencies

- **pnpm**: Monorepo management.
- **Node.js**: Runtime environment.
- **TypeScript**: Programming language.
- **Express 5**: Backend API framework.
- **PostgreSQL**: Database.
- **Drizzle ORM**: ORM for PostgreSQL.
- **Zod**: Schema validation.
- **Orval**: API client/schema generator.
- **esbuild**: Bundler.
- **React**: Frontend UI library.
- **Vite**: Frontend build tool.
- **wouter**: Frontend router.
- **TanStack Query**: Data fetching/caching.
- **shadcn/ui**: UI component library.
- **Pino-http**: HTTP logger.
- **Open-Meteo**: Weather API (keyless).
- **Replit AI integrations proxy**: For `gpt-5-nano` moderation.
- **Clerk**: (Deferred, requires user setup) For action-gated authentication.
- **Stripe**: (Deferred, requires user setup) For payments and subscription management.