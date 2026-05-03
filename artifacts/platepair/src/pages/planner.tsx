import { Link } from "wouter";
import { useQueryClient } from "@tanstack/react-query";
import {
  useListMyVibePlans,
  useCompleteVibePlan,
  useGetMe,
  getListMyVibePlansQueryKey,
} from "@workspace/api-client-react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { CalendarDays, MapPin, Ticket, Sparkles, ChefHat, Lock } from "lucide-react";
import { useI18n } from "@/lib/i18n";
import { useToast } from "@/hooks/use-toast";
import { cn } from "@/lib/utils";
import { useClaimGate } from "@/components/claim-gate";

// PDF#5 §5 — Planner dashboard: scheduled cooks + vibe report + tickets.

function formatDate(iso: string): string {
  // YYYY-MM-DD → human "Sat, May 9".
  const d = new Date(`${iso}T12:00:00`);
  return d.toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" });
}

export default function PlannerPage() {
  const { t } = useI18n();
  const { data: me } = useGetMe();
  const { data, isLoading } = useListMyVibePlans();
  const { toast } = useToast();
  const qc = useQueryClient();
  const requireClaim = useClaimGate();

  const complete = useCompleteVibePlan({
    mutation: {
      onSuccess: (plan) => {
        qc.invalidateQueries({ queryKey: getListMyVibePlansQueryKey() });
        toast({
          title: t("planner.cooked"),
          description: plan.ticketAwarded
            ? "Elite Ticket earned — see you in the weekly draw."
            : plan.challengeTitle,
        });
      },
      onError: () => toast({ title: "Could not mark cooked", variant: "destructive" }),
    },
  });

  // PDF#6 — Pro Vibe coaching tiles (eliteAdvice + alternativeDateAdvice)
  // unlock for ANY paying surface: full Elite (Eclair / referral) OR Vibe+
  // (Bagel pack). The /me payload exposes both flags computed server-side.
  const isElite = !!me?.isVibePlus;
  const tickets = data?.fineFeudTickets ?? me?.fineFeudTickets ?? 0;

  return (
    <div className="bg-background">
      <div className="container mx-auto px-4 py-8 max-w-3xl space-y-6">
        <header className="space-y-1">
          <p className="font-eyebrow text-[11px] text-muted-foreground">FineFeud Vibe-Check</p>
          <h1 className="font-display text-3xl sm:text-4xl font-bold flex items-center gap-2">
            {me ? `Hey ${me.displayName.split(" ")[0]} —` : t("planner.title")}
          </h1>
          <p className="text-muted-foreground text-sm max-w-xl">{t("planner.subtitle")}</p>
        </header>

        {/* Ticket counter — always visible so the win-mechanic feels concrete
            even before the user has earned one. */}
        <div
          className="rounded-2xl border border-amber-500/40 bg-gradient-to-br from-amber-50 to-orange-50 dark:from-amber-950/30 dark:to-orange-950/30 p-4 flex items-center gap-3"
          data-testid="ticket-counter"
        >
          <div className="w-10 h-10 rounded-xl bg-amber-500/20 flex items-center justify-center">
            <Ticket className="w-5 h-5 text-amber-600" />
          </div>
          <div className="flex-1">
            <p className="font-display font-semibold text-base leading-tight">
              {tickets === 1 ? t("planner.ticket_one") : t("planner.tickets", { n: tickets })}
            </p>
            <p className="text-xs text-muted-foreground">
              {isElite
                ? "Each completed Vibe cook drops one ticket in the weekly grand prize."
                : "Elite users earn a ticket every time they complete a planned cook."}
            </p>
          </div>
          {!isElite && (
            <Link href="/architect">
              <Button size="sm" variant="outline" className="rounded-xl gap-1.5">
                <Sparkles className="w-3.5 h-3.5" /> {t("elite.upgrade")}
              </Button>
            </Link>
          )}
        </div>

        {isLoading ? (
          <div className="space-y-3">
            {[0, 1].map((i) => <Skeleton key={i} className="h-28 w-full rounded-2xl" />)}
          </div>
        ) : !data || data.items.length === 0 ? (
          <div
            className="rounded-2xl border border-dashed border-foreground/20 bg-secondary/30 p-8 text-center space-y-2"
            data-testid="planner-empty"
          >
            <ChefHat className="w-8 h-8 mx-auto text-muted-foreground" />
            <p className="text-sm text-muted-foreground">{t("planner.empty")}</p>
            <Link href="/feed">
              <Button size="sm" className="rounded-xl mt-1">Browse the Feed</Button>
            </Link>
          </div>
        ) : (
          <ul className="space-y-3" data-testid="planner-list">
            {data.items.map((p) => (
              <li
                key={p.id}
                data-testid={`plan-${p.id}`}
                className={cn(
                  "rounded-2xl border border-border bg-card p-4 space-y-3",
                  p.completedAt && "opacity-80",
                )}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="space-y-1 flex-1 min-w-0">
                    <Link
                      href={`/challenges/${p.challengeId}`}
                      className="font-display font-semibold text-base leading-tight hover:text-primary transition-colors line-clamp-2"
                    >
                      {p.challengeTitle}
                    </Link>
                    <div className="flex items-center gap-3 text-[11px] text-muted-foreground">
                      <span className="inline-flex items-center gap-1">
                        <CalendarDays className="w-3 h-3" /> {formatDate(p.targetDate)}
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <MapPin className="w-3 h-3" /> {p.locationLabel}
                      </span>
                    </div>
                  </div>
                  {p.completedAt ? (
                    <span
                      className="inline-flex items-center gap-1 rounded-full bg-green-500/15 text-green-700 border border-green-500/40 px-2 py-1 text-[10px] font-eyebrow whitespace-nowrap"
                      data-testid={`plan-${p.id}-cooked`}
                    >
                      <ChefHat className="w-3 h-3" /> {t("planner.cooked")}
                      {p.ticketAwarded > 0 && <Ticket className="w-3 h-3 ml-1" />}
                    </span>
                  ) : (
                    <Button
                      size="sm"
                      className="rounded-xl whitespace-nowrap"
                      onClick={() => requireClaim(() => complete.mutate({ id: p.id }))}
                      disabled={complete.isPending}
                      data-testid={`plan-${p.id}-mark-cooked`}
                    >
                      {t("planner.mark_cooked")}
                    </Button>
                  )}
                </div>

                <div className="rounded-xl bg-secondary/50 p-3 space-y-1">
                  <p className="text-[11px] font-mono text-muted-foreground">{p.report.summary}</p>
                  <p className="text-sm leading-snug">{p.report.vibeOneLiner}</p>
                  {isElite && p.report.eliteAdvice && (
                    <p className="text-xs leading-snug text-amber-700 flex items-start gap-1 pt-1">
                      <Sparkles className="w-3 h-3 mt-0.5 flex-shrink-0" />
                      <span>{p.report.eliteAdvice}</span>
                    </p>
                  )}
                  {isElite && p.report.alternativeDateAdvice && (
                    <p className="text-xs leading-snug text-amber-700 flex items-start gap-1">
                      <Sparkles className="w-3 h-3 mt-0.5 flex-shrink-0" />
                      <span>{p.report.alternativeDateAdvice}</span>
                    </p>
                  )}
                  {!isElite && (
                    <p className="text-[11px] text-muted-foreground flex items-center gap-1 pt-1 border-t border-border/60 mt-1">
                      <Lock className="w-3 h-3" /> {t("vibe.elite_locked")}
                    </p>
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
