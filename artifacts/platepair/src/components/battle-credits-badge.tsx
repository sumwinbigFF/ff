import { useEffect, useState } from "react";
import { Sparkles, Zap } from "lucide-react";
import { cn } from "@/lib/utils";

type CreditsResp = {
  isPro: boolean;
  limit: number | null;
  used: number;
  remaining: number | null;
  resetAt: string | null;
};

export function BattleCreditsBadge({ className }: { className?: string }) {
  const basePath = import.meta.env.BASE_URL.replace(/\/$/, "");
  const [data, setData] = useState<CreditsResp | null>(null);

  useEffect(() => {
    let cancelled = false;
    fetch(`${basePath}/api/me/credits`, { credentials: "include" })
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
      .then((d: CreditsResp) => {
        if (!cancelled) setData(d);
      })
      .catch(() => {
        /* badge silently hides on error */
      });
    return () => {
      cancelled = true;
    };
  }, [basePath]);

  if (!data) return null;

  if (data.isPro) {
    return (
      <span
        data-testid="battle-credits-badge"
        className={cn(
          "inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-gradient-to-r from-amber-500/15 to-orange-500/15 text-amber-700 dark:text-amber-400 border border-amber-500/30 font-eyebrow text-[10px]",
          className,
        )}
      >
        <Sparkles className="w-3 h-3" />
        Unlimited Battle Credits
      </span>
    );
  }

  const exhausted = data.remaining === 0;
  return (
    <span
      data-testid="battle-credits-badge"
      title={
        data.resetAt
          ? `Resets ${new Date(data.resetAt).toLocaleDateString()}`
          : "Free tier: 1 link per week"
      }
      className={cn(
        "inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full font-eyebrow text-[10px] border",
        exhausted
          ? "bg-rose-500/10 text-rose-700 dark:text-rose-400 border-rose-500/30"
          : "bg-primary/10 text-primary border-primary/30",
        className,
      )}
    >
      <Zap className="w-3 h-3" />
      {exhausted
        ? "0 / 1 credits — invite a friend or go Pro"
        : `${data.remaining} / ${data.limit} Battle Credits`}
    </span>
  );
}
