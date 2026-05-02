import { Link } from "wouter";
import { Lock, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useI18n } from "@/lib/i18n";

// PDF#4 §4 — locked-row tease for non-Elite users. Renders a blurred
// silhouette + Unlock Elite CTA in place of leaderboard rows 4+. We
// deliberately render a non-interactive blurred preview (not a totally
// empty box) so the user *feels* the value being hidden — that's the
// conversion lever.
export function LockedTease({
  count,
  href = "/architect",
}: {
  count: number;
  href?: string;
}) {
  const { t } = useI18n();
  return (
    <div
      className="relative rounded-2xl border border-dashed border-amber-500/40 bg-amber-500/5 overflow-hidden"
      data-testid="locked-tease"
    >
      <div className="absolute inset-0 select-none pointer-events-none blur-sm opacity-60">
        <div className="space-y-2 p-4">
          {Array.from({ length: Math.min(count, 4) }).map((_, i) => (
            <div key={i} className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-muted-foreground/30" />
              <div className="flex-1 h-3 rounded bg-muted-foreground/30" />
              <div className="w-10 h-3 rounded bg-muted-foreground/30" />
            </div>
          ))}
        </div>
      </div>
      <div className="relative p-6 flex flex-col sm:flex-row items-center gap-4 text-center sm:text-left">
        <div className="w-12 h-12 rounded-2xl bg-amber-500/15 text-amber-700 flex items-center justify-center shrink-0">
          <Lock className="w-6 h-6" />
        </div>
        <div className="flex-1 min-w-0">
          <p className="font-eyebrow text-[10px] text-amber-700 inline-flex items-center gap-1">
            <Sparkles className="w-3 h-3" /> {t("elite.badge")}
          </p>
          <p className="font-display font-semibold text-base leading-tight mt-0.5">
            {t("elite.locked_row")}
          </p>
        </div>
        <Button
          asChild
          size="sm"
          className="rounded-xl font-semibold shrink-0"
          data-testid="locked-tease-cta"
        >
          <Link href={href}>{t("elite.upgrade")}</Link>
        </Button>
      </div>
    </div>
  );
}
