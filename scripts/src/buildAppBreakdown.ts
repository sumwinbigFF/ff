import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import PDFDocument from "pdfkit";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, "..", "..");
const OUT_DIR = path.join(ROOT, ".local", "exports");
fs.mkdirSync(OUT_DIR, { recursive: true });

function readSafe(rel: string): string {
  try {
    return fs.readFileSync(path.join(ROOT, rel), "utf8");
  } catch {
    return `// MISSING: ${rel}`;
  }
}

const NARRATIVE = `# FineFeud — Functional Breakdown & Code Snapshot

Generated for context-loading into Perplexity / external LLM review.
Date: ${new Date().toISOString().slice(0, 10)}.

## 1. Product, in one paragraph

FineFeud (codename PlatePair) is a mobile-first social cook-off platform.
A user pastes any food-hack link (TikTok, Reel, YouTube Short, blog) and
that link instantly auto-creates an "Arena" — a private, 144-hour
tournament between four roles (Founder, Partner, Judge A, Judge B).
Cooks submit a plate (photo + caption + 7-word "expert blurb" + process
checkboxes). Judges vote. The winner is crowned and the arena closes.
A guest can browse, vote, and watch with zero account; account creation
(Clerk) is just-in-time at the moment of a privileged action.

## 2. Core domain primitives

- **Arena / Challenge** — a single 144-hour tournament built around one
  source link. Lifecycle phases: \`recruiting → cook → vote → outcome
  → closed\`. Founder owns it; up to 4 role slots.
- **Tri-Role** — Founder + Partner + Judge A + Judge B. The arena will
  not progress to \`cook\` phase until all 4 are filled. This is the
  PDF#1 §1 gate that prevents abandoned arenas from polluting the feed.
- **Submission / Plate** — a cook's entry: \`mediaUrl\` (nullable —
  judges can submit blurb-only), caption, expert blurb (7 words exact),
  two booleans (process cuts + final result).
- **Scoring** — \`50 + (blurbValid ? 25 : 0) + (processCuts && finalResult
  ? 25 : 0)\`. Computed identically on client (live counter inside
  SubmitDialog) and server (\`computeSubmissionScore\` in
  \`api-server/src/lib/scoring.ts\`).
- **Vote** — one vote per voter per submission. Vote tally is the
  authoritative leaderboard ordering.
- **Vibe Plan** — optional pre-cook plan a user can save before
  submitting; tracked for the planner page.
- **Expert Blurb** — community-voted 7-word teaching insights attached
  to a submission.
- **Source Link** — the original link the arena was built from.
- **Offer / Sponsor Slab** — Pro-architect monetization surface on the
  architect dashboard.
- **Referral** — capture-by-cookie. Either ?ref= URL OR (newly added)
  manual code paste inside the claim-gate.
- **Survey** — post-arena qualitative survey, fed to the architect
  dashboard.

## 3. Information Architecture (4-destination IA, mandated by PDF#1 §2)

Strict 4-tab navigation. Both the desktop top navbar and the mobile
bottom tab bar surface exactly these four destinations:

1. **Hub** — \`/\` — link-paste hero, "How it works", active battles
   strip, second-arena CTA, Pro upsell.
2. **Battles** — \`/battles\` — segmented sections (Needs Action / Live
   / Recruiting / Past battles).
3. **Feed** — \`/feed\` — community feed, leaderboard, daily winners.
4. **Pro** — \`/architect\` — referral impact dashboard, planner,
   offer slabs, Elite + Vibe Plus surfaces.

Internal pages: \`/challenges/:id\`, \`/invite/:token\`, \`/leaderboard\`,
\`/winners\`, \`/planner\`, \`/sign-in\`, \`/sign-up\`, \`/sso-callback\`.

## 4. End-to-end user flow

1. Guest lands on \`/\` → sees link-paste hero + active battles.
2. Pastes a TikTok URL → claim-gate fires → guest can sign in with
   Google or Email, OR (new) paste an invite code first to credit a
   friend.
3. After sign-in, the queued action replays automatically. The arena
   is auto-created and the user is redirected to \`/challenges/:id\`.
4. The Tri-Role panel shows 4 slots. Founder is auto-filled. The
   founder shares invite links / nudge buttons to recruit Partner +
   2 Judges.
5. When all 4 slots fill, phase transitions to \`cook\`. Cooks see
   the Submit dialog (bottom sheet on mobile, modal on desktop).
   "How Scoring Works" panel shows the 50/25/25 breakdown live.
6. After cook window: \`vote\` phase. Submissions appear in arena;
   judges and the public vote.
7. Outcome phase: winner crowned. Closed arena rolls into Feed +
   Architect dashboard stats.
8. Founder gets a "Start your 2nd arena" Architect Streak CTA on Hub.

## 5. Authentication / identity

- **Auth provider:** Clerk (configured via VITE_CLERK_PUBLISHABLE_KEY).
- **Session model:** server-issued signed httpOnly cookie (\`ff_uid\`)
  identifies guest + claimed users uniformly. Claim flow links the
  Clerk identity to the existing guest \`ff_uid\` row so guest progress
  survives sign-up.
- **Just-in-time gating:** \`ClaimGateProvider\` wraps every privileged
  action (Submit / Vote / Blurb / Vibe Plan / Survey / Source link /
  Offer / Invite). Guest tries the action → claim-gate dialog
  appears → after sign-in, queued action replays.
- **Manual referral capture (NEW):** the claim-gate now exposes a
  collapsed "Did someone invite you? Paste their code" toggle. Codes
  hit the same \`/api/users/me?ref=\` endpoint, which sets the
  \`ff_ref\` cookie used by all downstream referrer-credit logic.

## 6. Backend API surface (Express, mounted under /api)

`;

const ROUTES_LIST = [
  ["GET", "/api/healthz", "Health check"],
  ["GET", "/api/users/me", "Current user (also captures ?ref= referrer cookie)"],
  ["POST", "/api/users/claim", "Link Clerk identity to guest ff_uid row"],
  ["GET", "/api/users/leaderboard", "Top 3 (free) or top 100 (Elite) users"],
  ["GET", "/api/me/credits", "Pro credits, Elite status, weekly arena cap usage"],
  ["GET", "/api/me/battles", "Battles I founded / participate in"],
  ["GET", "/api/me/battles/count", "Count for nav badge"],
  ["GET", "/api/feed", "Mixed community feed (winners + active arenas)"],
  ["GET", "/api/challenges", "List arenas with filters"],
  ["GET", "/api/challenges/active", "Currently in cook/vote phase"],
  ["GET", "/api/challenges/daily-winners", "Yesterday's winners strip"],
  ["GET", "/api/challenges/:id", "Single arena detail"],
  ["GET", "/api/challenges/:id/leaderboard", "Vote tally per submission"],
  ["GET", "/api/challenges/:id/submissions", "Submissions for an arena"],
  ["POST", "/api/challenges/:challengeId/submissions", "Submit a plate (auth-gated)"],
  ["POST", "/api/submissions/:submissionId/vote", "Cast a vote (auth-gated)"],
  ["GET", "/api/challenges/:id/blurbs", "Expert blurbs"],
  ["POST", "/api/challenges/:id/blurbs", "Post a 7-word expert blurb"],
  ["POST", "/api/blurbs/:id/vote", "Upvote a blurb"],
  ["DELETE", "/api/blurbs/:id/vote", "Remove blurb upvote"],
  ["GET", "/api/challenges/:id/survey", "Get arena post-mortem survey"],
  ["POST", "/api/challenges/:id/survey", "Submit survey responses"],
  ["POST", "/api/challenges/:id/vibe-plan", "Save a pre-cook plan"],
  ["GET", "/api/me/vibe-plans", "My saved plans"],
  ["POST", "/api/vibe-plans/:id/complete", "Mark plan complete"],
  ["GET", "/api/source-links", "Browse parsed source links"],
  ["POST", "/api/source-links", "Save a source link"],
  ["GET", "/api/source-links/:id", "Source link detail"],
  ["POST", "/api/invites/:token/accept", "Accept Tri-Role slot invite"],
  ["GET", "/api/referrals/me", "My referral list (architect dashboard)"],
  ["GET", "/api/architects/:userId/summary", "Public referral summary for a user"],
  ["GET", "/api/architects/:userId/offers", "Public offer slab"],
  ["POST", "/api/offers", "Create an offer (Pro)"],
  ["PATCH", "/api/offers/:id", "Update an offer"],
  ["DELETE", "/api/offers/:id", "Delete an offer"],
  ["POST", "/api/events/pantry-click", "Track ingredient affiliate click"],
  ["POST", "/api/checkout/elite-pack", "Stripe checkout (returns 503 until keys set)"],
];

let routesMd = "| Method | Path | Purpose |\n| --- | --- | --- |\n";
for (const [m, p, d] of ROUTES_LIST) routesMd += `| ${m} | \`${p}\` | ${d} |\n`;

const SCHEMA_NARRATIVE = `

## 7. Database schema (Drizzle ORM, PostgreSQL)

Tables (each in its own file under \`lib/db/src/schema/\`):

- **usersTable** — id, displayName, clerkUserId (nullable), points,
  submissionCount, winCount, streakDays, referralCount, proArchitect,
  proUntil, proCreditsCents, masterArchitect, eliteUntil,
  fineFeudTickets, createdAt.
- **userBadgesTable** — earned badges per user.
- **challengesTable** — id, founderId, sourceUrl, title, status (phase),
  cookDeadline, voteDeadline, closeAt, etc. Drives the 144-hour
  lifecycle.
- **submissionsTable** — id, challengeId, userId, mediaUrl (nullable),
  caption, expertBlurb, hasProcessCuts, hasFinalResult, score,
  createdAt.
- **votesTable** — submissionId + voterId unique pair.
- **expertBlurbsTable** + **expertBlurbVotesTable** — community blurbs.
- **arenaSurveysTable** — post-mortem survey responses.
- **vibePlansTable** — pre-cook plans.
- **sourceLinksTable** — parsed link metadata cache.
- **referralsTable** — referrer→referred edges with arena context.
- **offersTable** — Pro architect monetization slabs.
- **pantryClicksTable** — affiliate click telemetry.
- **processedStripeEventsTable** — webhook idempotency ledger.

## 8. Scoring formula (single source of truth)

Server: \`artifacts/api-server/src/lib/scoring.ts\` →
\`computeSubmissionScore(submission)\`.

\`\`\`
score = 50                              // baseline for any submission
      + (blurbHas7Words      ? 25 : 0)  // expert blurb quality bonus
      + (hasProcessCuts && hasFinalResult ? 25 : 0); // proof-of-cook bonus
\`\`\`

Client mirror: \`SubmitDialog\` in \`pages/challenge.tsx\` — the
"How Scoring Works" panel renders three live-updating line items
(Submitted +50 / Expert Blurb +25 / Process+Final +25) that light up as
the user fills the form. The running total stays pinned to the progress
bar so the user always sees the exact score they will bank.

## 9. Mobile-first chrome

- **MobileTabBar** — fixed bottom bar, only visible at <768 px.
  Surfaces the four IA destinations (\`tab-arena-hub\`, \`tab-battles\`,
  \`tab-feed\`, \`tab-architect\`).
- **Navbar** — desktop top navbar (\`md:flex\`), mirror IA destinations.
- **SubmitDialog** — bottom-sheet on mobile, centered modal on desktop.
- **Claim-gate dialog** — same dual treatment.
- **Body padding** — \`pb-24 md:pb-0\` reserves clearance for the
  mobile tab bar.

## 10. Dead-end protection

Every interactive element either fires its endpoint or shows an
explicit "requirement missing" hint:

- Submit CTA is gated behind Tri-Role completion (PDF#1 §1).
- Vote buttons display a Lock + "Voting locked" tooltip in non-vote
  phases.
- Nudge button (team-view) copies a recruit message to clipboard for
  non-recruiters who would otherwise be stranded.
- Stripe-gated buttons return a 503 "coming soon" toast until
  STRIPE_SECRET_KEY is configured.

## 11. What is intentionally NOT built

These were explicitly considered (see screenshots from prior iteration)
and rejected as scope creep or violations of PDF mandates:

- 5-tab nav with Feed/Groups/Hacks/Battles/Saved — would violate the
  4-destination IA mandate.
- Standalone Cooking Hacks / Community Cookbook surface — duplicate of
  in-arena expert blurbs.
- Groups / Circles (private cooking communities) — different paradigm,
  not in the Tri-Role spec.
- Multi-step onboarding wizard with cooking-level / cuisine pickers —
  violates frictionless-flow mandate; just-in-time claim-gate is the
  chosen pattern.
- Battle score 7.0 rating — duplicates leaderboard vote tally.
- Difficulty classifier — no infrastructure for it.
- Quick-tile dashboard — Hub already has hero + how-it-works + active
  battles.

## 12. Tech stack

- **Frontend:** React + Vite + TypeScript, Wouter routing, TanStack
  Query, shadcn/ui (Radix + Tailwind), Lucide icons, Clerk for auth.
- **Backend:** Node + Express + TypeScript, Drizzle ORM,
  PostgreSQL, Zod-validated API contracts via OpenAPI codegen
  (\`@workspace/api-zod\` + \`@workspace/api-react-query\`).
- **Monorepo:** pnpm workspaces. Artifacts under \`artifacts/*\`,
  shared libs under \`lib/*\`.
- **Deployment:** Replit Deployments (mTLS-proxied iframe preview in
  dev; HTTPS on \`*.replit.app\` in production).

---

# Code Snapshot

The following files are the load-bearing implementation. Inlined so an
external reviewer can read context without cloning the repo.

`;

const FILES_TO_INLINE: Array<[string, string]> = [
  ["Routing & shell", "artifacts/platepair/src/App.tsx"],
  ["Just-in-time auth gate", "artifacts/platepair/src/components/claim-gate.tsx"],
  ["Mobile bottom tab bar", "artifacts/platepair/src/components/layout/mobile-tabbar.tsx"],
  ["Top navbar", "artifacts/platepair/src/components/layout/navbar.tsx"],
  ["Tri-Role team panel", "artifacts/platepair/src/components/team-view.tsx"],
  ["Phase timeline", "artifacts/platepair/src/components/phase-timeline.tsx"],
  ["Server entry", "artifacts/api-server/src/index.ts"],
  ["Session + ref-cookie middleware", "artifacts/api-server/src/middlewares/session.ts"],
  ["Scoring formula (server source-of-truth)", "artifacts/api-server/src/lib/scoring.ts"],
  ["Submissions route", "artifacts/api-server/src/routes/submissions.ts"],
  ["Votes route", "artifacts/api-server/src/routes/votes.ts"],
  ["Challenges route", "artifacts/api-server/src/routes/challenges.ts"],
  ["Users route", "artifacts/api-server/src/routes/users.ts"],
  ["Claim route", "artifacts/api-server/src/routes/claim.ts"],
  ["Schema: users", "lib/db/src/schema/users.ts"],
  ["Schema: challenges", "lib/db/src/schema/challenges.ts"],
  ["Schema: submissions", "lib/db/src/schema/submissions.ts"],
  ["Schema: votes", "lib/db/src/schema/votes.ts"],
  ["Schema: referrals", "lib/db/src/schema/referrals.ts"],
];

let mdOut = NARRATIVE + routesMd + SCHEMA_NARRATIVE;
for (const [label, rel] of FILES_TO_INLINE) {
  mdOut += `\n## ${label} — \`${rel}\`\n\n\`\`\`ts\n${readSafe(rel)}\n\`\`\`\n`;
}

const mdPath = path.join(OUT_DIR, "FineFeud_Breakdown.md");
fs.writeFileSync(mdPath, mdOut);
console.log("Wrote", mdPath, `(${(mdOut.length / 1024).toFixed(1)} KB)`);

// ---------------- PDF rendering ----------------
const pdfPath = path.join(OUT_DIR, "FineFeud_Breakdown.pdf");
const doc = new PDFDocument({
  size: "LETTER",
  margins: { top: 54, bottom: 54, left: 54, right: 54 },
  info: {
    Title: "FineFeud — Functional Breakdown & Code Snapshot",
    Author: "FineFeud build",
  },
});
doc.pipe(fs.createWriteStream(pdfPath));

const PAGE_W = doc.page.width - doc.page.margins.left - doc.page.margins.right;

function ensureSpace(min: number) {
  if (doc.y + min > doc.page.height - doc.page.margins.bottom) doc.addPage();
}

function writeNarrative(md: string) {
  const lines = md.split("\n");
  let i = 0;
  while (i < lines.length) {
    const line = lines[i];

    if (line.startsWith("```")) {
      // code block
      i++;
      const code: string[] = [];
      while (i < lines.length && !lines[i].startsWith("```")) {
        code.push(lines[i]);
        i++;
      }
      i++; // skip closing fence
      doc.font("Courier").fontSize(7.5).fillColor("#222");
      const text = code.join("\n");
      ensureSpace(20);
      doc.text(text, { width: PAGE_W, lineGap: 1 });
      doc.moveDown(0.5);
      continue;
    }

    if (line.startsWith("# ")) {
      doc.addPage();
      doc.font("Helvetica-Bold").fontSize(22).fillColor("#111");
      doc.text(line.slice(2), { width: PAGE_W });
      doc.moveDown(0.5);
    } else if (line.startsWith("## ")) {
      ensureSpace(40);
      doc.moveDown(0.6);
      doc.font("Helvetica-Bold").fontSize(15).fillColor("#111");
      doc.text(line.slice(3), { width: PAGE_W });
      doc.moveDown(0.3);
    } else if (line.startsWith("### ")) {
      ensureSpace(30);
      doc.moveDown(0.4);
      doc.font("Helvetica-Bold").fontSize(12).fillColor("#111");
      doc.text(line.slice(4), { width: PAGE_W });
      doc.moveDown(0.2);
    } else if (line.startsWith("- ")) {
      doc.font("Helvetica").fontSize(10).fillColor("#222");
      doc.text("\u2022 " + stripInline(line.slice(2)), {
        width: PAGE_W,
        indent: 6,
        lineGap: 1,
      });
    } else if (line.startsWith("| ")) {
      // Render markdown tables as monospaced lines (good enough for PDF context).
      doc.font("Courier").fontSize(8).fillColor("#222");
      doc.text(line, { width: PAGE_W });
    } else if (line.trim() === "") {
      doc.moveDown(0.4);
    } else if (line.startsWith("---")) {
      doc.moveDown(0.4);
      const y = doc.y;
      doc.moveTo(doc.page.margins.left, y)
         .lineTo(doc.page.width - doc.page.margins.right, y)
         .strokeColor("#999").lineWidth(0.5).stroke();
      doc.moveDown(0.4);
    } else {
      doc.font("Helvetica").fontSize(10).fillColor("#222");
      doc.text(stripInline(line), { width: PAGE_W, lineGap: 1 });
    }
    i++;
  }
}

function stripInline(s: string): string {
  // Strip basic markdown emphasis so it doesn't show as raw asterisks/backticks.
  return s
    .replace(/\*\*(.+?)\*\*/g, "$1")
    .replace(/\*(.+?)\*/g, "$1")
    .replace(/`([^`]+)`/g, "$1");
}

writeNarrative(mdOut);
doc.end();

// Wait for write to flush.
doc.on("end", () => {});
setTimeout(() => {
  const stat = fs.statSync(pdfPath);
  console.log("Wrote", pdfPath, `(${(stat.size / 1024).toFixed(1)} KB)`);
}, 800);
