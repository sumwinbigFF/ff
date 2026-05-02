import { useEffect, useState } from "react";
import { Sparkles, Vote, Trophy } from "lucide-react";
import { cn } from "@/lib/utils";

export type Phase = "pending" | "prep" | "voting" | "outcome" | "closed";

type ActiveStep = Exclude<Phase, "closed" | "pending">;

const STEPS: { key: ActiveStep; label: string; Icon: typeof Sparkles }[] = [
  { key: "prep", label: "Prep & Cook", Icon: Sparkles },
  { key: "voting", label: "Voting", Icon: Vote },
  { key: "outcome", label: "Outcome", Icon: Trophy },
];

function fmtRemaining(ms: number): string {
  if (ms <= 0) return "soon";
  const h = Math.floor(ms / (60 * 60 * 1000));
  const m = Math.floor((ms / (60 * 1000)) % 60);
  if (h >= 24) return `${Math.floor(h / 24)}d ${h % 24}h left`;
  if (h >= 1) return `${h}h ${m}m left`;
  return `${m}m left`;
}

export function PhaseTimeline({
  startAt, prepEndAt, voteEndAt, endAt, phase,
}: {
  startAt: string; prepEndAt: string; voteEndAt: string; endAt: string; phase: Phase;
}) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(id);
  }, []);

  // Pre-Tri-Role: there is no clock yet, so the per-step progress bars would
  // be meaningless. Render a compact placeholder instead. The Team View on the
  // challenge page is the actual call-to-action while in this state.
  if (phase === "pending") {
    return (
      <div className="space-y-2" aria-label="Battle phase timeline">
        <div className="flex items-center justify-between gap-2">
          <span className="font-eyebrow text-[10px] text-muted-foreground">Battle phase</span>
          <span className="text-[11px] font-mono text-foreground/70">Awaiting Tri-Role</span>
        </div>
        <div className="h-1.5 rounded-full bg-muted overflow-hidden">
          <div className="h-full bg-primary/20 animate-pulse" style={{ width: "100%" }} />
        </div>
        <p className="text-xs text-muted-foreground">
          The 144-hour clock starts once the Founder, Partner, and Judge slots are filled.
        </p>
      </div>
    );
  }

  const start = new Date(startAt).getTime();
  const prepEnd = new Date(prepEndAt).getTime();
  const voteEnd = new Date(voteEndAt).getTime();
  const end = new Date(endAt).getTime();

  function progressIn(phaseStart: number, phaseEnd: number): number {
    const total = phaseEnd - phaseStart;
    if (total <= 0) return 1;
    return Math.max(0, Math.min(1, (now - phaseStart) / total));
  }

  const phaseProgress: Record<ActiveStep, number> = {
    prep: progressIn(start, prepEnd),
    voting: progressIn(prepEnd, voteEnd),
    outcome: progressIn(voteEnd, end),
  };

  const nextTarget =
    phase === "prep" ? prepEnd
    : phase === "voting" ? voteEnd
    : end;
  const nextLabel =
    phase === "prep" ? "Voting opens"
    : phase === "voting" ? "Voting closes"
    : phase === "outcome" ? "Arena closes"
    : null;

  return (
    <div className="space-y-3" aria-label="Battle phase timeline">
      <div className="flex items-center justify-between gap-2">
        <span className="font-eyebrow text-[10px] text-muted-foreground">Battle phase</span>
        <span className="text-[11px] font-mono text-foreground/70">
          {phase === "closed" || nextLabel === null
            ? "Arena closed"
            : `${nextLabel} · ${fmtRemaining(nextTarget - now)}`}
        </span>
      </div>
      <ol className="grid grid-cols-3 gap-2">
        {STEPS.map((step) => {
          const isCurrent = step.key === phase;
          const isPast =
            (step.key === "prep" && (phase === "voting" || phase === "outcome" || phase === "closed")) ||
            (step.key === "voting" && (phase === "outcome" || phase === "closed")) ||
            (step.key === "outcome" && phase === "closed");
          const filledPct = isPast ? 100 : isCurrent ? Math.round(phaseProgress[step.key] * 100) : 0;
          return (
            <li key={step.key} className="space-y-1.5">
              <div
                className="h-1.5 rounded-full bg-muted overflow-hidden"
                role="progressbar"
                aria-valuenow={filledPct}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-label={`${step.label} phase progress`}
              >
                <div
                  className={cn(
                    "h-full transition-all duration-500",
                    isCurrent ? "bg-primary" : isPast ? "bg-primary/60" : "bg-transparent",
                  )}
                  style={{ width: `${filledPct}%` }}
                />
              </div>
              <div className="flex items-center gap-1.5">
                <step.Icon
                  className={cn(
                    "w-3.5 h-3.5 shrink-0",
                    isCurrent ? "text-primary" : isPast ? "text-primary/60" : "text-muted-foreground/50",
                  )}
                />
                <p
                  className={cn(
                    "font-display font-semibold text-xs leading-tight truncate",
                    isCurrent ? "text-foreground" : isPast ? "text-foreground/70" : "text-muted-foreground/60",
                  )}
                >
                  {step.label}
                </p>
              </div>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
