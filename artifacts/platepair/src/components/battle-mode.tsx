import { Zap, Wallet, Salad, Lightbulb, Trophy, Crown, TrendingUp, Sparkles } from "lucide-react";
import type { SubmissionWithVotes, TriRole } from "@workspace/api-client-react";
import { cn } from "@/lib/utils";

export type BattleStyle = "speed" | "budget" | "taste" | "innovation";

const STYLE_META: Record<BattleStyle, {
  label: string;
  tagline: string;
  Icon: typeof Zap;
  pillCls: string;
  badgeCls: string;
}> = {
  speed:      { label: "Speed",      tagline: "Fastest plate wins", Icon: Zap,       pillCls: "bg-amber-500/15 text-amber-700 border-amber-500/30",  badgeCls: "bg-amber-500 text-white" },
  budget:     { label: "Budget",     tagline: "Cheapest hack flex", Icon: Wallet,    pillCls: "bg-emerald-500/15 text-emerald-700 border-emerald-500/30", badgeCls: "bg-emerald-600 text-white" },
  taste:      { label: "Taste",      tagline: "Pure flavor",        Icon: Salad,     pillCls: "bg-rose-500/15 text-rose-700 border-rose-500/30",        badgeCls: "bg-rose-600 text-white" },
  innovation: { label: "Innovation", tagline: "Surprise the judges",Icon: Lightbulb, pillCls: "bg-indigo-500/15 text-indigo-700 border-indigo-500/30",  badgeCls: "bg-indigo-600 text-white" },
};

function isStyle(s: string | null | undefined): s is BattleStyle {
  return s === "speed" || s === "budget" || s === "taste" || s === "innovation";
}

/** Compact pill — render in header/title rows. */
export function BattleStylePill({ style }: { style: string | null | undefined }) {
  if (!isStyle(style)) return null;
  const m = STYLE_META[style];
  return (
    <span
      data-testid={`badge-battle-style-${style}`}
      className={cn(
        "inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border font-eyebrow text-[10px]",
        m.pillCls,
      )}
    >
      <m.Icon className="w-3 h-3" /> {m.label}
    </span>
  );
}

// Battle Mode §2.1 — Tri-Role to Team mapping. Founder + Judge A form Team A
// (the host side); Partner + Judge B form Team B (the challenger side).
// We intentionally mirror the same split used in invite/recruitment copy so a
// vote for someone's plate maps to a clear "their team is winning" headline.
export function teamForUser(triRole: TriRole, userId: string): "A" | "B" | null {
  if (userId === triRole.founderId || userId === triRole.judgeId) return "A";
  if (userId === triRole.partnerId || userId === triRole.judgeBId) return "B";
  return null;
}

type TeamSummary = {
  votes: number;
  plates: number;
  members: { displayName: string; role: "founder" | "partner" | "judge_a" | "judge_b" }[];
};

function summarize(triRole: TriRole, submissions: SubmissionWithVotes[]): { A: TeamSummary; B: TeamSummary } {
  const A: TeamSummary = { votes: 0, plates: 0, members: [] };
  const B: TeamSummary = { votes: 0, plates: 0, members: [] };
  for (const s of submissions) {
    const t = teamForUser(triRole, s.userId);
    if (t === "A") { A.votes += s.voteCount; A.plates += 1; }
    else if (t === "B") { B.votes += s.voteCount; B.plates += 1; }
  }
  if (triRole.founderName)  A.members.push({ displayName: triRole.founderName,  role: "founder" });
  if (triRole.judgeName)    A.members.push({ displayName: triRole.judgeName,    role: "judge_a" });
  if (triRole.partnerName)  B.members.push({ displayName: triRole.partnerName,  role: "partner" });
  if (triRole.judgeBName)   B.members.push({ displayName: triRole.judgeBName,   role: "judge_b" });
  return { A, B };
}

/**
 * Battle Mode §2.2 — Live HUD. Side-by-side Team A vs Team B vote totals
 * with a momentum bar + lead margin. Renders during voting AND outcome so
 * the trend stays visible as a viewer scrolls into the recap.
 */
export function BattleHud({
  triRole,
  submissions,
  battleStyle,
  phase,
}: {
  triRole: TriRole;
  submissions: SubmissionWithVotes[];
  battleStyle: string | null;
  phase: "voting" | "outcome" | "closed";
}) {
  const { A, B } = summarize(triRole, submissions);
  const total = A.votes + B.votes;
  const aPct = total === 0 ? 50 : Math.round((A.votes / total) * 100);
  const bPct = 100 - aPct;
  const leader: "A" | "B" | null = A.votes === B.votes ? null : A.votes > B.votes ? "A" : "B";
  const margin = Math.abs(aPct - bPct);

  const aLabel = A.members.map((m) => m.displayName).join(" + ") || "Team A";
  const bLabel = B.members.map((m) => m.displayName).join(" + ") || "Team B";

  const leaderHeadline =
    total === 0
      ? "No votes yet — first vote sets the trend"
      : leader == null
        ? `Dead even — ${A.votes} votes apiece`
        : leader === "A"
          ? `Team A leads by ${margin}%`
          : `Team B leads by ${margin}%`;

  return (
    <section
      data-testid="battle-hud"
      className="rounded-2xl border border-border bg-card p-5 sm:p-6 space-y-4 recipe-shadow"
    >
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 rounded-full bg-primary/10 text-primary flex items-center justify-center">
            <TrendingUp className="w-4 h-4" />
          </div>
          <div>
            <p className="font-eyebrow text-[10px] text-muted-foreground">Live battle</p>
            <p className="font-display font-semibold text-base leading-tight" data-testid="battle-hud-headline">
              {leaderHeadline}
            </p>
          </div>
        </div>
        <BattleStylePill style={battleStyle} />
      </div>

      {/* Team labels + scores */}
      <div className="grid grid-cols-2 gap-3">
        <div className={cn("space-y-0.5", leader === "A" && "text-primary")}>
          <p className="font-eyebrow text-[10px] text-muted-foreground">Team A {leader === "A" && <Crown className="inline w-3 h-3 ml-0.5 text-amber-500" />}</p>
          <p className="font-display font-semibold text-2xl tabular-nums" data-testid="hud-votes-a">{A.votes}</p>
          <p className="text-[11px] text-muted-foreground line-clamp-1">{aLabel} · {A.plates} plate{A.plates === 1 ? "" : "s"}</p>
        </div>
        <div className={cn("space-y-0.5 text-right", leader === "B" && "text-primary")}>
          <p className="font-eyebrow text-[10px] text-muted-foreground">{leader === "B" && <Crown className="inline w-3 h-3 mr-0.5 text-amber-500" />} Team B</p>
          <p className="font-display font-semibold text-2xl tabular-nums" data-testid="hud-votes-b">{B.votes}</p>
          <p className="text-[11px] text-muted-foreground line-clamp-1">{bLabel} · {B.plates} plate{B.plates === 1 ? "" : "s"}</p>
        </div>
      </div>

      {/* Momentum bar — uses primary vs accent so it reads at a glance */}
      <div
        className="h-3 w-full rounded-full overflow-hidden bg-muted flex"
        role="progressbar"
        aria-valuenow={aPct}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-label="Battle momentum: Team A vs Team B"
      >
        <div
          className="bg-primary transition-all duration-500 ease-out"
          style={{ width: `${aPct}%` }}
          data-testid="hud-bar-a"
        />
        <div
          className="bg-accent transition-all duration-500 ease-out"
          style={{ width: `${bPct}%` }}
          data-testid="hud-bar-b"
        />
      </div>

      {phase !== "voting" && (
        <p className="text-[11px] text-muted-foreground inline-flex items-center gap-1">
          <Sparkles className="w-3 h-3" />
          Final tally — voting is closed.
        </p>
      )}
    </section>
  );
}

/**
 * Battle Mode §2.3 — Post-battle Recap card. Auto-headline + 3 stats from
 * existing data (no new tables). Renders only in outcome/closed phases.
 */
export function BattleRecap({
  triRole,
  submissions,
  battleStyle,
  challengeTitle,
}: {
  triRole: TriRole;
  submissions: SubmissionWithVotes[];
  battleStyle: string | null;
  challengeTitle: string;
}) {
  const { A, B } = summarize(triRole, submissions);
  const total = A.votes + B.votes;
  const aPct = total === 0 ? 0 : Math.round((A.votes / total) * 100);
  const margin = Math.abs(aPct - (100 - aPct));
  const leader: "A" | "B" | "tie" =
    A.votes === B.votes ? "tie" : A.votes > B.votes ? "A" : "B";

  const winnerLabel =
    leader === "tie"
      ? null
      : leader === "A"
        ? (A.members.map((m) => m.displayName).join(" + ") || "Team A")
        : (B.members.map((m) => m.displayName).join(" + ") || "Team B");

  const headline =
    leader === "tie"
      ? `Stalemate at ${A.votes}-${B.votes} on "${challengeTitle}"`
      : `${winnerLabel} wins by ${margin}% on "${challengeTitle}"`;

  const totalPlates = A.plates + B.plates;
  const styleLabel = isStyle(battleStyle) ? STYLE_META[battleStyle].label : "Open";

  return (
    <section
      data-testid="battle-recap"
      className="rounded-3xl border border-amber-500/30 bg-gradient-to-br from-amber-500/10 via-amber-500/5 to-background p-6 sm:p-8 space-y-5 recipe-shadow-lg"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="space-y-1">
          <p className="font-eyebrow text-[10px] text-amber-700 inline-flex items-center gap-1.5">
            <Trophy className="w-3.5 h-3.5" /> Battle Recap
          </p>
          <h3 className="font-display font-semibold text-xl sm:text-2xl leading-tight" data-testid="recap-headline">
            {headline}
          </h3>
        </div>
        <BattleStylePill style={battleStyle} />
      </div>

      <div className="grid grid-cols-3 gap-3">
        <div className="rounded-xl bg-background/60 border border-border p-3">
          <p className="font-display font-semibold text-2xl tabular-nums" data-testid="recap-stat-margin">
            {leader === "tie" ? "—" : `${margin}%`}
          </p>
          <p className="font-eyebrow text-[10px] text-muted-foreground mt-0.5">Lead margin</p>
        </div>
        <div className="rounded-xl bg-background/60 border border-border p-3">
          <p className="font-display font-semibold text-2xl tabular-nums" data-testid="recap-stat-votes">{total}</p>
          <p className="font-eyebrow text-[10px] text-muted-foreground mt-0.5">Total votes</p>
        </div>
        <div className="rounded-xl bg-background/60 border border-border p-3">
          <p className="font-display font-semibold text-2xl tabular-nums" data-testid="recap-stat-plates">{totalPlates}</p>
          <p className="font-eyebrow text-[10px] text-muted-foreground mt-0.5">Plates cooked</p>
        </div>
      </div>

      <p className="text-[11px] text-muted-foreground inline-flex items-center gap-1.5">
        <Sparkles className="w-3 h-3" /> {styleLabel} style · {A.votes}-{B.votes} final
      </p>
    </section>
  );
}
