import { useState } from "react";
import { useToast } from "@/hooks/use-toast";
import { Button } from "@/components/ui/button";
import { Sparkles, Trophy, Crown, Share2, Check, ChefHat, Vote } from "lucide-react";
import { cn } from "@/lib/utils";
import type { GetMyReferralsResponse } from "@workspace/api-client-react";

const TIER_LABELS: Record<NonNullable<GetMyReferralsResponse["totals"]["nextTier"]>, {
  label: string;
  reward: string;
  icon: typeof Sparkles;
  threshold: number;
}> = {
  pro_month: { label: "Tier 1", reward: "1 free month of FineFeud Pro", icon: Sparkles, threshold: 1 },
  credit_5: { label: "Tier 2", reward: "$5 credit toward Pro renewal", icon: Trophy, threshold: 3 },
  master_architect: { label: "Tier 3", reward: "Master Architect — Hosted Menu unlocked", icon: Crown, threshold: 5 },
};

// PDF#3 §3 — "My Referral Impact" panel: tier progress bar + per-referee
// performance + the "Smart Reward" one-tap share that fires when you're
// exactly one referral from the next tier.
export function ReferralImpact({
  data,
  meId,
}: {
  data: GetMyReferralsResponse;
  meId: string;
}) {
  const { toast } = useToast();
  const [copied, setCopied] = useState(false);
  const { items, totals } = data;
  const nextTier = totals.nextTier;
  const progressMax = nextTier ? TIER_LABELS[nextTier].threshold : 5;

  async function smartShare() {
    if (!nextTier) return;
    const reward = TIER_LABELS[nextTier].reward;
    const shareUrl = `${window.location.origin}${import.meta.env.BASE_URL}feed?ref=${encodeURIComponent(meId)}`;
    const message =
      `🍳 I'm one rival away from unlocking ${reward} on FineFeud. ` +
      `Pull up, post a food-hack, and let's battle. ${shareUrl}`;
    try {
      if (typeof navigator !== "undefined" && navigator.share) {
        await navigator.share({ title: "Join me on FineFeud", text: message, url: shareUrl });
        return;
      }
      if (typeof navigator !== "undefined" && navigator.clipboard) {
        await navigator.clipboard.writeText(message);
        setCopied(true);
        setTimeout(() => setCopied(false), 1500);
        toast({ title: "Smart-share message copied", description: "Paste it anywhere." });
      }
    } catch {
      /* user cancelled */
    }
  }

  return (
    <div className="space-y-5" data-testid="referral-impact">
      {/* Tier progress */}
      <div className="rounded-2xl border border-border bg-card p-5 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <div>
            <p className="font-eyebrow text-[11px] text-muted-foreground">My Referral Impact</p>
            <p className="font-display text-2xl font-bold">
              {totals.converted}{" "}
              <span className="text-base font-medium text-muted-foreground">
                {totals.converted === 1 ? "rival" : "rivals"} recruited
              </span>
            </p>
          </div>
          {totals.masterArchitect && (
            <span
              data-testid="badge-master-architect"
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-amber-500/15 text-amber-700 border border-amber-500/40 font-eyebrow text-[10px]"
            >
              <Crown className="w-3 h-3" /> Master Architect
            </span>
          )}
        </div>

        <TierTrack converted={totals.converted} progressMax={progressMax} />

        {nextTier && (
          <div
            className={cn(
              "rounded-xl p-3 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between",
              totals.nextTierRemaining === 1
                ? "bg-amber-500/10 border border-amber-500/40"
                : "bg-secondary/40 border border-border",
            )}
            data-testid="next-tier-cta"
          >
            <div className="text-sm">
              <span className="font-semibold">
                {totals.nextTierRemaining === 1
                  ? "1 rival away"
                  : `${totals.nextTierRemaining} rivals to go`}
              </span>{" "}
              <span className="text-muted-foreground">→ unlock {TIER_LABELS[nextTier].reward}</span>
            </div>
            {totals.nextTierRemaining === 1 && (
              <Button
                type="button"
                size="sm"
                onClick={smartShare}
                className="rounded-xl gap-1.5"
                data-testid="button-smart-share"
              >
                {copied ? <Check className="w-3.5 h-3.5" /> : <Share2 className="w-3.5 h-3.5" />}
                {copied ? "Copied" : "One-tap share"}
              </Button>
            )}
          </div>
        )}

        {totals.proCreditsCents > 0 && (
          <p className="text-xs text-muted-foreground">
            Banked credits: <span className="font-semibold text-primary">${(totals.proCreditsCents / 100).toFixed(2)}</span>
          </p>
        )}
        {totals.proUntil && (
          <p className="text-xs text-muted-foreground">
            Pro access through{" "}
            <span className="font-semibold">
              {new Date(totals.proUntil).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" })}
            </span>
          </p>
        )}
      </div>

      {/* Referee list */}
      <div className="rounded-2xl border border-border bg-card p-5 space-y-3">
        <div className="flex items-center justify-between">
          <p className="font-display font-semibold">Your tree</p>
          <p className="text-[11px] text-muted-foreground">
            Each referee's points + wins update live
          </p>
        </div>
        {items.length === 0 ? (
          <p className="text-sm text-muted-foreground py-4 text-center">
            No conversions yet. Share your Arenas — every friend who takes a slot becomes a rival.
          </p>
        ) : (
          <ul className="divide-y divide-border" data-testid="referral-tree">
            {items.map((r) => (
              <li
                key={r.id}
                className="py-2.5 flex items-center justify-between gap-3"
                data-testid={`referral-item-${r.id}`}
              >
                <div className="min-w-0 flex-1">
                  <p className="font-semibold text-sm truncate">{r.referredDisplayName}</p>
                  <p className="text-[11px] text-muted-foreground">
                    {r.source === "feed_share" ? "from your feed share" : "from an Arena invite"}
                    {r.arenaTitle ? ` · ${r.arenaTitle}` : ""}
                  </p>
                </div>
                <div className="flex items-center gap-3 text-[11px] font-eyebrow text-muted-foreground shrink-0">
                  <span className="inline-flex items-center gap-1" title="Plates submitted">
                    <ChefHat className="w-3 h-3" /> {r.refereeSubmissionCount}
                  </span>
                  <span className="inline-flex items-center gap-1" title="Wins">
                    <Trophy className="w-3 h-3" /> {r.refereeWinCount}
                  </span>
                  <span className="inline-flex items-center gap-1" title="Points">
                    <Vote className="w-3 h-3" /> {r.refereePoints}
                  </span>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

function TierTrack({ converted, progressMax }: { converted: number; progressMax: number }) {
  const pct = Math.min(100, (converted / progressMax) * 100);
  return (
    <div className="space-y-2">
      <div className="relative h-2 rounded-full bg-secondary overflow-hidden">
        <div
          className="absolute inset-y-0 left-0 bg-primary transition-all duration-500"
          style={{ width: `${pct}%` }}
        />
      </div>
      <div className="flex justify-between text-[10px] font-eyebrow text-muted-foreground">
        {[1, 3, 5].map((t) => {
          const T = t as 1 | 3 | 5;
          const tierKey: keyof typeof TIER_LABELS =
            T === 1 ? "pro_month" : T === 3 ? "credit_5" : "master_architect";
          const reached = converted >= T;
          return (
            <div key={t} className="flex flex-col items-center gap-0.5">
              <span
                className={cn(
                  "w-3 h-3 rounded-full border-2",
                  reached ? "bg-primary border-primary" : "bg-background border-foreground/30",
                )}
              />
              <span className={cn(reached && "text-foreground font-semibold")}>{TIER_LABELS[tierKey].label}</span>
              <span className="text-[9px]">{t}</span>
            </div>
          );
        })}
      </div>
    </div>
  );
}
