import { useState } from "react";
import { useLocation } from "wouter";
import { useQueryClient } from "@tanstack/react-query";
import {
  useGetMe,
  useGetMyReferrals,
  useCreateSourceLink,
  getListActiveChallengesQueryKey,
  getListChallengesQueryKey,
} from "@workspace/api-client-react";
import { ReferralImpact } from "@/components/referral-impact";
import { OfferSlab } from "@/components/offer-slab";
import { BattleCreditsBadge } from "@/components/battle-credits-badge";
import { Sparkles, Lock, ChefHat, Coffee, Cake, Link as LinkIcon, Send } from "lucide-react";
import { useI18n, CATEGORY_KEYS } from "@/lib/i18n";
import { useClaimGate } from "@/components/claim-gate";
import { useToast } from "@/hooks/use-toast";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";

// PDF#3 §3 — Architect Dashboard: referral impact, tier progress, and the
// Hosted Menu (gated to Master Architects).
export default function ArchitectDashboard() {
  const { data: me, isLoading: meLoading } = useGetMe();
  const { data: referrals, isLoading: refLoading } = useGetMyReferrals();

  return (
    <div className="bg-background">
      <div className="container mx-auto px-4 py-8 max-w-3xl space-y-6">
        <header className="space-y-1">
          <p className="font-eyebrow text-[11px] text-muted-foreground">Your control room</p>
          <h1 className="font-display text-3xl sm:text-4xl font-bold flex items-center gap-2">
            Architect Dashboard
            {me?.masterArchitect && <Sparkles className="w-6 h-6 text-amber-500" />}
            {me?.isElite && (
              <span
                data-testid="architect-elite-badge"
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-gradient-to-r from-amber-500/20 to-orange-500/20 text-amber-700 border border-amber-500/40 font-eyebrow text-[10px]"
              >
                <Sparkles className="w-3 h-3" /> FineFeud Elite
              </span>
            )}
          </h1>
          <p className="text-muted-foreground text-sm max-w-xl">
            Track every rival you've recruited, see how their plates are landing, and unlock your Hosted Menu when you hit Master tier.
          </p>
        </header>

        {/* PDF "FineFeud Architect" §1 — ever-present "Paste Hack Link"
            command center input. Lives at the top of the Architect Dashboard
            so every visit converts a link into a Battle in one tap. The
            BattleCreditsBadge makes the 1/week scarcity legible. */}
        <ArchitectPastePanel />


        {meLoading || refLoading || !me || !referrals ? (
          <div className="rounded-2xl border border-border bg-card p-8 text-center text-muted-foreground">
            Loading your Architect data…
          </div>
        ) : (
          <>
            <ReferralImpact data={referrals} meId={me.id} />

            {/* PDF#5 §2 — Bagel ($5 Vibe+) / Eclair ($10 Elite) live checkout. */}
            {!me.isElite && <BagelEclairTiles />}

            {/* PDF#4 §4 — Monthly Chef Badges, one link per category. */}
            <ChefBadgeSection isElite={!!me.isElite} />


            <section
              className="space-y-3"
              data-testid="section-hosted-menu"
            >
              {me.masterArchitect ? (
                <OfferSlab architectUserId={me.id} editable />
              ) : (
                <div className="rounded-2xl border border-dashed border-foreground/20 bg-secondary/30 p-5 flex items-start gap-3">
                  <div className="rounded-xl bg-amber-500/15 text-amber-700 p-2">
                    <Lock className="w-5 h-5" />
                  </div>
                  <div className="space-y-1 flex-1">
                    <h3 className="font-display text-lg font-semibold">Hosted Menu — locked</h3>
                    <p className="text-sm text-muted-foreground">
                      Sell digital products or run paid sessions to your Arena audience once you hit
                      Master Architect (5 referrals). You're at <span className="font-semibold text-foreground">{me.referralCount}</span>.
                    </p>
                  </div>
                </div>
              )}
            </section>
          </>
        )}
      </div>
    </div>
  );
}

function ArchitectPastePanel() {
  const [, setLocation] = useLocation();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const requireClaim = useClaimGate();
  const [url, setUrl] = useState("");

  const createLink = useCreateSourceLink({
    mutation: {
      onSuccess: (resp) => {
        queryClient.invalidateQueries({ queryKey: getListActiveChallengesQueryKey() });
        queryClient.invalidateQueries({ queryKey: getListChallengesQueryKey() });
        setUrl("");
        toast({ title: "Arena created", description: "Time to recruit." });
        setLocation(`/challenges/${resp.challenge.id}`);
      },
      onError: (err: unknown) => {
        const e = err as { response?: { data?: { error?: string; upgradePrompt?: string } } };
        const msg = e?.response?.data?.error;
        toast({
          title: msg ?? "Could not create arena",
          description: e?.response?.data?.upgradePrompt === "elite"
            ? "Upgrade to FineFeud Elite for unlimited weekly battles."
            : "Check the link and try again.",
          variant: "destructive",
        });
      },
    },
  });

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = url.trim();
    if (!trimmed) return;
    if (!/^https?:\/\//i.test(trimmed)) {
      toast({
        title: "Invalid link",
        description: "Paste a full URL starting with https://",
        variant: "destructive",
      });
      return;
    }
    requireClaim(() =>
      createLink.mutate({
        data: { url: trimmed, visibility: "public", category: "global_fusion" },
      }),
    );
  }

  return (
    <section
      data-testid="architect-paste-panel"
      className="rounded-2xl border border-primary/30 bg-gradient-to-br from-primary/5 to-amber-500/5 p-4 sm:p-5 space-y-3"
    >
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <div>
          <p className="font-eyebrow text-[10px] text-primary">Command center</p>
          <h2 className="font-display font-semibold text-lg sm:text-xl leading-tight">
            Paste a Hack Link → Found a Battle
          </h2>
        </div>
        <BattleCreditsBadge />
      </div>
      <form onSubmit={handleSubmit}>
        <div className="flex flex-col sm:flex-row gap-2 p-2 bg-card rounded-2xl border border-border">
          <div className="flex-1 flex items-center gap-2 px-3">
            <LinkIcon className="w-4 h-4 text-muted-foreground shrink-0" />
            <Input
              type="url"
              placeholder="Paste a TikTok, IG, YouTube, or FB food link…"
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              className="border-0 shadow-none focus-visible:ring-0 text-sm px-0 bg-transparent"
              disabled={createLink.isPending}
              autoComplete="off"
              inputMode="url"
              data-testid="architect-paste-input"
            />
          </div>
          <Button
            type="submit"
            disabled={createLink.isPending || !url.trim()}
            className="font-semibold shrink-0 rounded-xl gap-1.5"
            data-testid="architect-paste-submit"
          >
            {createLink.isPending ? "Building…" : <>Found Arena <Send className="w-4 h-4" /></>}
          </Button>
        </div>
      </form>
    </section>
  );
}

function BagelEclairTiles() {
  const { t } = useI18n();
  const requireClaim = useClaimGate();
  const { toast } = useToast();
  const [pending, setPending] = useState<"bagel" | "eclair" | null>(null);

  async function startCheckout(pack: "bagel" | "eclair") {
    requireClaim(async () => {
      setPending(pack);
      try {
        const res = await fetch(
          `${import.meta.env.BASE_URL}api/checkout/elite-pack`,
          {
            method: "POST",
            credentials: "include",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({ pack }),
          },
        );
        if (!res.ok) {
          const j = (await res.json().catch(() => ({}))) as { error?: string };
          toast({
            title: j.error ?? "Checkout unavailable",
            variant: "destructive",
          });
          setPending(null);
          return;
        }
        const j = (await res.json()) as { url?: string };
        if (j.url) {
          window.location.href = j.url;
        } else {
          setPending(null);
        }
      } catch {
        toast({ title: "Network error — try again.", variant: "destructive" });
        setPending(null);
      }
    });
  }

  return (
    <section
      className="grid grid-cols-1 sm:grid-cols-2 gap-3"
      data-testid="bagel-eclair-tiles"
    >
      <div className="rounded-2xl border border-amber-500/40 bg-gradient-to-br from-amber-50 to-orange-50 dark:from-amber-950/20 dark:to-orange-950/20 p-4 space-y-2">
        <div className="flex items-center gap-2">
          <div className="w-9 h-9 rounded-xl bg-amber-500/20 flex items-center justify-center">
            <Coffee className="w-4 h-4 text-amber-700" />
          </div>
          <h3 className="font-display font-semibold text-base">{t("elite.bagel.title")}</h3>
        </div>
        <p className="text-xs text-muted-foreground leading-snug">{t("elite.bagel.body")}</p>
        <button
          type="button"
          onClick={() => startCheckout("bagel")}
          disabled={pending !== null}
          className="w-full rounded-xl bg-amber-500 text-white text-xs font-semibold py-2 hover:bg-amber-600 transition-colors disabled:opacity-60 disabled:cursor-wait"
          data-testid="bagel-cta"
        >
          {pending === "bagel" ? "Opening checkout…" : "Get Bagel — $5"}
        </button>
      </div>
      <div className="rounded-2xl border border-pink-500/40 bg-gradient-to-br from-pink-50 to-rose-50 dark:from-pink-950/20 dark:to-rose-950/20 p-4 space-y-2">
        <div className="flex items-center gap-2">
          <div className="w-9 h-9 rounded-xl bg-pink-500/20 flex items-center justify-center">
            <Cake className="w-4 h-4 text-pink-700" />
          </div>
          <h3 className="font-display font-semibold text-base">{t("elite.eclair.title")}</h3>
        </div>
        <p className="text-xs text-muted-foreground leading-snug">{t("elite.eclair.body")}</p>
        <button
          type="button"
          onClick={() => startCheckout("eclair")}
          disabled={pending !== null}
          className="w-full rounded-xl bg-pink-500 text-white text-xs font-semibold py-2 hover:bg-pink-600 transition-colors disabled:opacity-60 disabled:cursor-wait"
          data-testid="eclair-cta"
        >
          {pending === "eclair" ? "Opening checkout…" : "Get Eclair — $10"}
        </button>
      </div>
    </section>
  );
}

function ChefBadgeSection({ isElite }: { isElite: boolean }) {
  const { t } = useI18n();
  return (
    <section
      className="rounded-2xl border border-border bg-card p-5 space-y-3"
      data-testid="chef-badges"
    >
      <div className="flex items-center gap-2">
        <div className="w-8 h-8 rounded-lg bg-primary/10 flex items-center justify-center">
          <ChefHat className="w-4 h-4 text-primary" />
        </div>
        <div>
          <h3 className="font-display font-semibold text-base leading-tight">Monthly Chef Badges</h3>
          <p className="text-xs text-muted-foreground">
            Win arenas in any of these six tracks to claim the monthly badge.
            {isElite ? " Elite shows your full per-category Top-100." : ""}
          </p>
        </div>
      </div>
      <ul className="grid grid-cols-2 sm:grid-cols-3 gap-2">
        {CATEGORY_KEYS.map((c) => (
          <li key={c}>
            <a
              href={`${import.meta.env.BASE_URL}feed?category=${c}`}
              data-testid={`chef-badge-${c}`}
              className="block rounded-xl border border-border bg-background p-2.5 text-xs hover:border-primary/40 hover:bg-primary/5 transition-colors"
            >
              <p className="font-semibold leading-tight">{t(`category.${c}`)}</p>
              <p className="text-[10px] text-muted-foreground mt-0.5">
                Open arenas →
              </p>
            </a>
          </li>
        ))}
      </ul>
    </section>
  );
}
