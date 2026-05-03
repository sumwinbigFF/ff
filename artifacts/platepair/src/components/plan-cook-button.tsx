import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import {
  useUpsertVibePlan,
  useGetMe,
  getListMyVibePlansQueryKey,
  type VibePlan,
} from "@workspace/api-client-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Popover, PopoverContent, PopoverTrigger,
} from "@/components/ui/popover";
import { CalendarClock, MapPin, Sparkles, Lock } from "lucide-react";
import { useI18n } from "@/lib/i18n";
import { useToast } from "@/hooks/use-toast";
import { useClaimGate } from "@/components/claim-gate";
import { cn } from "@/lib/utils";

// PDF#5 §1 — One-button bridge from "I saw this" to "I'm cooking it".
// Lives on every challenge page next to the submit/duel CTA so a
// scroll-and-discover flow never has to leave the arena to plan a cook.

function todayISO(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export function PlanCookButton({
  challengeId,
  existingPlan,
  variant = "primary",
}: {
  challengeId: number;
  existingPlan?: VibePlan | null;
  variant?: "primary" | "ghost";
}) {
  const { t } = useI18n();
  const { data: me } = useGetMe();
  const { toast } = useToast();
  const requireClaim = useClaimGate();
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [date, setDate] = useState<string>(existingPlan?.targetDate ?? todayISO());
  const [where, setWhere] = useState<string>(existingPlan?.locationLabel ?? "");
  const [report, setReport] = useState<VibePlan["report"] | null>(
    existingPlan?.report ?? null,
  );

  const upsert = useUpsertVibePlan({
    mutation: {
      onSuccess: (plan) => {
        setReport(plan.report);
        qc.invalidateQueries({ queryKey: getListMyVibePlansQueryKey() });
        toast({
          title: existingPlan ? t("vibe.update") : t("vibe.submit"),
          description: plan.report.vibeOneLiner,
        });
      },
      onError: (err: unknown) => {
        const msg = err instanceof Error ? err.message : "Could not schedule cook.";
        toast({ title: msg, variant: "destructive" });
      },
    },
  });

  const isElite = !!me?.isElite;

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!where.trim() || !date) return;
    requireClaim(() => {
      upsert.mutate({
        id: challengeId,
        data: { targetDate: date, locationLabel: where.trim() },
      });
    });
  }

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          variant={variant === "primary" ? "default" : "ghost"}
          size="sm"
          className={cn(
            "rounded-xl gap-1.5 font-semibold",
            variant === "primary" && "bg-amber-500 hover:bg-amber-600 text-white",
          )}
          data-testid="plan-cook-button"
        >
          <CalendarClock className="w-4 h-4" />
          {existingPlan ? t("vibe.update") : t("vibe.plan_cook")}
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-[340px] p-4 space-y-3">
        <div className="space-y-0.5">
          <p className="font-eyebrow text-[10px] text-amber-600">FineFeud Vibe-Check</p>
          <h4 className="font-display font-semibold text-base leading-tight">
            {t("vibe.popover_title")}
          </h4>
        </div>
        <form onSubmit={handleSubmit} className="space-y-3">
          <div className="space-y-1.5">
            <Label htmlFor="vibe-date" className="text-xs">{t("vibe.date_label")}</Label>
            <Input
              id="vibe-date"
              type="date"
              required
              min={todayISO()}
              value={date}
              onChange={(e) => setDate(e.target.value)}
              data-testid="vibe-date-input"
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="vibe-where" className="text-xs flex items-center gap-1">
              <MapPin className="w-3 h-3" /> {t("vibe.where_label")}
            </Label>
            <Input
              id="vibe-where"
              required
              minLength={2}
              maxLength={80}
              placeholder={t("vibe.where_placeholder")}
              value={where}
              onChange={(e) => setWhere(e.target.value)}
              data-testid="vibe-where-input"
            />
          </div>
          <Button
            type="submit"
            disabled={upsert.isPending || !where.trim() || !date}
            className="w-full rounded-xl font-semibold"
            data-testid="vibe-submit"
          >
            {upsert.isPending ? "…" : (existingPlan ? t("vibe.update") : t("vibe.submit"))}
          </Button>
        </form>

        {report && (
          <div
            className="rounded-xl border border-border bg-secondary/40 p-3 space-y-1.5"
            data-testid="vibe-report"
          >
            <p className="font-eyebrow text-[10px] text-muted-foreground">
              {t("vibe.report_title")}
            </p>
            <p className="text-xs font-mono text-muted-foreground">{report.summary}</p>
            <p className="text-sm font-medium leading-snug">{report.vibeOneLiner}</p>
            {isElite && report.eliteAdvice && (
              <p
                className="text-xs leading-snug text-amber-700 flex items-start gap-1"
                data-testid="vibe-elite-advice"
              >
                <Sparkles className="w-3 h-3 mt-0.5 flex-shrink-0" />
                <span>{report.eliteAdvice}</span>
              </p>
            )}
            {isElite && report.alternativeDateAdvice && (
              <p className="text-xs leading-snug text-amber-700 flex items-start gap-1">
                <Sparkles className="w-3 h-3 mt-0.5 flex-shrink-0" />
                <span>{report.alternativeDateAdvice}</span>
              </p>
            )}
            {!isElite && (
              <p
                className="text-[11px] leading-snug text-muted-foreground flex items-center gap-1 pt-1 border-t border-border/60 mt-1"
                data-testid="vibe-elite-tease"
              >
                <Lock className="w-3 h-3" />
                {t("vibe.elite_locked")}
              </p>
            )}
            {!report.ok && (
              <p className="text-[11px] text-muted-foreground italic">
                {t("vibe.unavailable")}
              </p>
            )}
          </div>
        )}
      </PopoverContent>
    </Popover>
  );
}
