import { Link } from "wouter";
import { Sparkles, Crown, Flame, ArrowRight, LogIn, Clock } from "lucide-react";
import { useUser } from "@clerk/react";
import { useGetMe } from "@workspace/api-client-react";
import { Button } from "@/components/ui/button";
import { useI18n } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { useClaimGate } from "@/components/claim-gate";

// PDF#6 — Arena header: identity + phase + next milestone + Elite CTA.
// For guests (no Clerk session) we replace points/progress with a
// "Sign in to save your progress" CTA that opens the claim sheet.
const NEXT_MILESTONE = 100;

const PHASE_LABEL: Record<string, string> = {
  pending: "Soon",
  prep: "Prep",
  voting: "Voting",
  outcome: "Outcome",
  closed: "Closed",
};

function nextMilestone(points: number): number {
  if (points < 100) return 100;
  if (points < 250) return 250;
  if (points < 500) return 500;
  if (points < 1000) return 1000;
  // After 1000 we tick in 500s.
  return Math.ceil((points + 1) / 500) * 500;
}

export function ArenaHeader({ phase }: { phase?: string } = {}) {
  const { t } = useI18n();
  const { data: me } = useGetMe();
  const { isLoaded, isSignedIn } = useUser();
  const requireClaim = useClaimGate();

  if (!me || !isLoaded) {
    return (
      <div
        data-testid="arena-header"
        className="border-b border-border bg-secondary/30"
      >
        <div className="container mx-auto px-4 h-12 flex items-center" />
      </div>
    );
  }

  // PDF#6 — Guests don't get points/progress chrome. They get one CTA.
  if (!isSignedIn) {
    return (
      <div
        data-testid="arena-header"
        className="border-b border-border bg-gradient-to-r from-primary/5 via-secondary/20 to-amber-500/5"
      >
        <div className="container mx-auto px-4 py-2.5 flex flex-wrap items-center gap-3">
          {phase && (
            <span
              data-testid="header-phase-pill"
              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-primary/10 text-primary border border-primary/30 font-eyebrow text-[10px]"
            >
              <Clock className="w-3 h-3" /> {PHASE_LABEL[phase] ?? phase}
            </span>
          )}
          <p className="font-display font-semibold text-sm flex-1 min-w-0 truncate">
            Sign in to save your progress.
          </p>
          <Button
            size="sm"
            className="rounded-full h-7 text-[11px] gap-1.5"
            onClick={() => requireClaim(() => {})}
            data-testid="header-guest-signin"
          >
            <LogIn className="w-3 h-3" /> Sign in
          </Button>
        </div>
      </div>
    );
  }

  // Show the just-cleared milestone full instead of collapsing to 0%.
  const justClearedExactMilestone =
    me.points === 100 || me.points === 250 || me.points === 500
    || me.points === 1000 || (me.points > 1000 && me.points % 500 === 0);
  const milestone = justClearedExactMilestone ? me.points : nextMilestone(me.points);
  const prevMilestone =
    milestone === 100 ? 0
      : milestone === 250 ? 100
      : milestone === 500 ? 250
      : milestone === 1000 ? 500
      : milestone - 500;
  const span = milestone - prevMilestone;
  const progress = Math.max(0, Math.min(1, (me.points - prevMilestone) / span));

  return (
    <div
      data-testid="arena-header"
      className="border-b border-border bg-gradient-to-r from-primary/5 via-secondary/20 to-amber-500/5"
    >
      <div className="container mx-auto px-4 py-2.5 flex flex-wrap items-center gap-x-5 gap-y-2">
        {phase && (
          <span
            data-testid="header-phase-pill"
            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-primary/10 text-primary border border-primary/30 font-eyebrow text-[10px]"
          >
            <Clock className="w-3 h-3" /> {PHASE_LABEL[phase] ?? phase}
          </span>
        )}
        {/* Identity + points */}
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded-full bg-primary/15 border border-primary/30 flex items-center justify-center font-display font-bold text-primary text-sm shrink-0">
            {me.displayName.charAt(0).toUpperCase()}
          </div>
          <div className="leading-tight min-w-0">
            <p className="font-display font-semibold text-sm truncate">{me.displayName}</p>
            <p className="font-eyebrow text-[10px] text-muted-foreground inline-flex items-center gap-1">
              <Flame className="w-2.5 h-2.5 text-primary" />
              <span data-testid="header-points" className="text-primary font-bold tracking-wider">
                {me.points} PTS
              </span>
            </p>
          </div>
        </div>

        {/* Pro / Elite status */}
        {me.isElite ? (
          <span
            data-testid="header-elite-pill"
            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-gradient-to-r from-amber-500/20 to-orange-500/20 text-amber-700 border border-amber-500/40 font-eyebrow text-[10px]"
          >
            <Sparkles className="w-3 h-3" /> {t("elite.badge")}
          </span>
        ) : me.proArchitect ? (
          <span
            data-testid="header-pro-pill"
            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-amber-500/15 text-amber-700 border border-amber-500/40 font-eyebrow text-[10px]"
          >
            <Crown className="w-3 h-3" /> Pro Architect
          </span>
        ) : null}

        {/* Progress to next milestone — non-Elite only */}
        {!me.isElite && (
          <div
            data-testid="header-progress"
            className="flex-1 min-w-[180px] flex items-center gap-3"
          >
            <div className="flex-1 min-w-0">
              <div className="flex items-center justify-between text-[10px] font-eyebrow text-muted-foreground mb-1">
                <span>{t("hub.progress_label")}</span>
                <span data-testid="header-progress-text">
                  {me.points} / {milestone}
                </span>
              </div>
              <div className="h-1.5 rounded-full bg-secondary overflow-hidden">
                <div
                  className={cn(
                    "h-full rounded-full bg-gradient-to-r transition-all duration-500",
                    progress >= 1
                      ? "from-amber-500 to-orange-500"
                      : "from-primary to-primary/80",
                  )}
                  style={{ width: `${progress * 100}%` }}
                />
              </div>
            </div>
            <Button
              asChild
              size="sm"
              variant="outline"
              className="h-7 rounded-full text-[11px] gap-1 border-amber-500/40 text-amber-700 hover:bg-amber-500/10 hover:text-amber-700 shrink-0"
              data-testid="header-unlock-elite"
            >
              <Link href="/architect">
                {t("elite.upgrade")} <ArrowRight className="w-3 h-3" />
              </Link>
            </Button>
          </div>
        )}

        {/* Tickets — Elite only, displayed as a soft brag */}
        {me.isElite && me.fineFeudTickets > 0 && (
          <span
            data-testid="header-tickets"
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-amber-500/10 text-amber-700 border border-amber-500/30 font-eyebrow text-[10px]"
          >
            🎟️ {me.fineFeudTickets} {me.fineFeudTickets === 1 ? "Ticket" : "Tickets"}
          </span>
        )}
      </div>
    </div>
  );
}

export { NEXT_MILESTONE };
