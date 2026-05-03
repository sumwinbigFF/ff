import { useState } from "react";
import { useLocation, Link } from "wouter";
import { useQueryClient } from "@tanstack/react-query";
import {
  useGetMe,
  useGetMyReferrals,
  useGetMyActivity,
  useCreateSourceLink,
  getListActiveChallengesQueryKey,
  getListChallengesQueryKey,
  type MyActivity,
  type User,
} from "@workspace/api-client-react";
import { ReferralImpact } from "@/components/referral-impact";
import { OfferSlab } from "@/components/offer-slab";
import { BattleCreditsBadge } from "@/components/battle-credits-badge";
import { ReadyToFightPill } from "@/components/ready-to-fight-pill";
import {
  Sparkles, ChefHat, Coffee, Cake, Link as LinkIcon, Send,
  Swords, Heart, Trophy, Flame, Check, Calendar, Users, ArrowRight,
} from "lucide-react";
import { useI18n, CATEGORY_KEYS } from "@/lib/i18n";
import { useClaimGate } from "@/components/claim-gate";
import { useToast } from "@/hooks/use-toast";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { cn } from "@/lib/utils";

// Dashboard UX spec — replaces the old "Architect Dashboard" with a
// momentum-first control room: activity headline → command center →
// what's next → free-vs-pro comparison → referrals → hosted menu.
export default function ArchitectDashboard() {
  const { data: me, isLoading: meLoading } = useGetMe();
  const { data: referrals, isLoading: refLoading } = useGetMyReferrals();
  const { data: activity } = useGetMyActivity();

  return (
    <div className="bg-background">
      <div className="container mx-auto px-4 py-8 max-w-3xl space-y-6">
        <header className="space-y-1">
          <p className="font-eyebrow text-[11px] text-muted-foreground">Your control room</p>
          <h1 className="font-display text-3xl sm:text-4xl font-bold flex items-center gap-2 flex-wrap">
            Dashboard
            {me?.masterArchitect && <Sparkles className="w-6 h-6 text-amber-500" />}
            {me?.isElite && (
              <span
                data-testid="architect-elite-badge"
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-gradient-to-r from-amber-500/20 to-orange-500/20 text-amber-700 border border-amber-500/40 font-eyebrow text-[10px]"
              >
                <Sparkles className="w-3 h-3" /> Elite
              </span>
            )}
            <ReadyToFightPill />
            {me && me.currentBattleCount > 0 && (
              <span className="inline-flex items-center gap-1 text-[11px] font-bold uppercase tracking-wider px-2.5 py-1 rounded-full bg-muted text-muted-foreground border border-border">
                <Swords className="w-3 h-3" /> {me.currentBattleCount} live
              </span>
            )}
          </h1>
          <p className="text-muted-foreground text-sm max-w-xl">
            Track your momentum, kick off the next battle, and see what's working in your kitchen.
          </p>
        </header>

        {/* Activity headline (Dashboard UX spec §1) */}
        <ActivityRow activity={activity} />

        {/* Command center: paste-to-battle. */}
        <ArchitectPastePanel />

        {/* What's next — context-aware suggestions. */}
        {me && <WhatsNext me={me} activity={activity} />}

        {meLoading || refLoading || !me || !referrals ? (
          <div className="rounded-2xl border border-border bg-card p-8 text-center text-muted-foreground">
            Loading your data…
          </div>
        ) : (
          <>
            {/* Free vs Pro — keep the upgrade story honest. */}
            {!me.isElite && <FreeVsProTable />}

            <ReferralImpact data={referrals} meId={me.id} />

            {!me.isElite && <ProElitePackTiles />}

            <ChefBadgeSection isElite={!!me.isElite} />

            <section className="space-y-3" data-testid="section-hosted-menu">
              {me.masterArchitect ? (
                <OfferSlab architectUserId={me.id} editable />
              ) : (
                <div className="rounded-2xl border border-dashed border-foreground/20 bg-secondary/30 p-5 flex items-start gap-3">
                  <div className="rounded-xl bg-amber-500/15 text-amber-700 p-2">
                    <Sparkles className="w-5 h-5" />
                  </div>
                  <div className="space-y-1 flex-1">
                    <h3 className="font-display text-lg font-semibold">Hosted Menu</h3>
                    <p className="text-sm text-muted-foreground">
                      Sell digital products or run paid sessions to your audience once you hit
                      Master Architect — recruit 5 cooks. You're at{" "}
                      <span className="font-semibold text-foreground">{me.referralCount}</span>.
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

function ActivityRow({ activity }: { activity: MyActivity | undefined }) {
  const cells: Array<{ icon: React.ReactNode; value: number; label: string; tone?: "primary" }> = [
    { icon: <Swords className="w-4 h-4" />, value: activity?.battlesThisWeek ?? 0, label: "Battles · 7d", tone: "primary" },
    { icon: <ChefHat className="w-4 h-4" />, value: activity?.platesPosted ?? 0, label: "Plates posted" },
    { icon: <Heart className="w-4 h-4" />, value: activity?.votesCast ?? 0, label: "Votes cast" },
    { icon: <Trophy className="w-4 h-4" />, value: activity?.winCount ?? 0, label: "Wins" },
    { icon: <Flame className="w-4 h-4" />, value: activity?.currentStreak ?? 0, label: "Streak", tone: (activity?.currentStreak ?? 0) > 0 ? "primary" : undefined },
  ];
  return (
    <section
      className="grid grid-cols-2 sm:grid-cols-5 gap-2"
      data-testid="dashboard-activity-row"
    >
      {cells.map((c) => (
        <Card key={c.label} className="border-border">
          <CardContent className="p-3 text-center space-y-0.5">
            <div className={cn(
              "w-7 h-7 rounded-lg mx-auto flex items-center justify-center",
              c.tone === "primary" ? "bg-primary/10 text-primary" : "bg-muted text-muted-foreground",
            )}>{c.icon}</div>
            <p className={cn(
              "font-display font-semibold text-xl leading-none",
              c.tone === "primary" && "text-primary",
            )}>{c.value}</p>
            <p className="font-eyebrow text-[9px] text-muted-foreground leading-tight">{c.label}</p>
          </CardContent>
        </Card>
      ))}
    </section>
  );
}

function WhatsNext({
  me,
  activity,
}: {
  me: User;
  activity: MyActivity | undefined;
}) {
  // Pick at most 3 actions ranked by which one moves the user forward most.
  const items: Array<{ icon: React.ReactNode; title: string; body: string; href: string; testId: string }> = [];
  if ((activity?.battlesThisWeek ?? 0) === 0) {
    items.push({
      icon: <Swords className="w-4 h-4" />,
      title: "Start a battle",
      body: "Paste any food link above to spin up your first arena this week.",
      href: "/",
      testId: "next-start-battle",
    });
  }
  if ((activity?.platesPosted ?? 0) === 0) {
    items.push({
      icon: <ChefHat className="w-4 h-4" />,
      title: "Post your first plate",
      body: "Browse live arenas, pick one, and submit a plate to put yourself on the leaderboard.",
      href: "/feed",
      testId: "next-post-plate",
    });
  }
  if (me.referralCount < 5) {
    items.push({
      icon: <Heart className="w-4 h-4" />,
      title: `Recruit ${5 - me.referralCount} more cook${5 - me.referralCount === 1 ? "" : "s"}`,
      body: "At 5 referrals you unlock the Hosted Menu and Master Architect badge.",
      href: "/architect#referrals",
      testId: "next-recruit",
    });
  }
  items.push({
    icon: <Calendar className="w-4 h-4" />,
    title: "Browse outings",
    body: "Cook-alongs and meet-ups hosted by the FineFeud community.",
    href: "/outings",
    testId: "next-outings",
  });
  const top = items.slice(0, 3);
  return (
    <section
      className="rounded-2xl border border-border bg-card p-5 space-y-3"
      data-testid="whats-next"
    >
      <div className="flex items-center gap-2">
        <div className="w-8 h-8 rounded-lg bg-primary/10 flex items-center justify-center">
          <ArrowRight className="w-4 h-4 text-primary" />
        </div>
        <div>
          <h2 className="font-display font-semibold text-base leading-tight">What's next</h2>
          <p className="text-xs text-muted-foreground">A few good moves from where you are right now.</p>
        </div>
      </div>
      <ul className="space-y-2">
        {top.map((it) => (
          <li key={it.testId}>
            <Link
              href={it.href}
              data-testid={it.testId}
              className="flex items-start gap-3 p-3 rounded-xl border border-border hover:border-primary/40 hover:bg-primary/5 transition-colors group"
            >
              <div className="w-8 h-8 rounded-lg bg-primary/10 text-primary flex items-center justify-center shrink-0">
                {it.icon}
              </div>
              <div className="flex-1 min-w-0">
                <p className="font-semibold text-sm leading-tight">{it.title}</p>
                <p className="text-xs text-muted-foreground mt-0.5 leading-snug">{it.body}</p>
              </div>
              <ArrowRight className="w-4 h-4 text-muted-foreground group-hover:text-primary mt-1.5 shrink-0" />
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

function FreeVsProTable() {
  const rows: Array<{ label: string; free: string; pro: string }> = [
    { label: "Battles per week", free: "2", pro: "Unlimited" },
    { label: "Vote weight", free: "1×", pro: "2×" },
    { label: "Leaderboard depth", free: "Top 3", pro: "Top 100" },
    { label: "Private arenas", free: "—", pro: "Unlimited" },
    { label: "Host outings", free: "—", pro: "Yes" },
    { label: "Vibe+ smart subs", free: "—", pro: "Included" },
  ];
  return (
    <section
      className="rounded-2xl border border-border bg-card overflow-hidden"
      data-testid="free-vs-pro"
    >
      <div className="p-4 sm:p-5 border-b border-border">
        <h2 className="font-display font-semibold text-base">Free vs. Elite — what changes</h2>
        <p className="text-xs text-muted-foreground mt-0.5">
          We keep the core loop free. Elite is for cooks who want the full kitchen.
        </p>
      </div>
      <div className="grid grid-cols-3 text-xs sm:text-sm">
        <div className="p-3 font-eyebrow text-[10px] text-muted-foreground bg-secondary/30">Perk</div>
        <div className="p-3 font-eyebrow text-[10px] text-muted-foreground bg-secondary/30 text-center">Free</div>
        <div className="p-3 font-eyebrow text-[10px] text-amber-700 bg-amber-500/10 text-center">Elite</div>
        {rows.map((r) => (
          <FragmentRow key={r.label} label={r.label} free={r.free} pro={r.pro} />
        ))}
      </div>
    </section>
  );
}

function FragmentRow({ label, free, pro }: { label: string; free: string; pro: string }) {
  return (
    <>
      <div className="p-3 border-t border-border font-medium">{label}</div>
      <div className="p-3 border-t border-border text-center text-muted-foreground">{free}</div>
      <div className="p-3 border-t border-border text-center font-semibold text-amber-700 inline-flex items-center justify-center gap-1">
        {pro === "—" ? "—" : pro === "Yes" || pro === "Included" || pro === "Unlimited" ? (
          <><Check className="w-3.5 h-3.5" /> {pro}</>
        ) : pro}
      </div>
    </>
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
        toast({ title: "Battle created", description: "Time to recruit." });
        setLocation(`/challenges/${resp.challenge.id}`);
      },
      onError: (err: unknown) => {
        const e = err as { response?: { data?: { error?: string; upgradePrompt?: string } } };
        const msg = e?.response?.data?.error;
        toast({
          title: msg ?? "Could not create battle",
          description: e?.response?.data?.upgradePrompt === "elite"
            ? "Upgrade to Elite for unlimited weekly battles."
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
            Paste a Hack Link → Start a Battle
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
            {createLink.isPending ? "Building…" : <>Start a Battle <Send className="w-4 h-4" /></>}
          </Button>
        </div>
      </form>
    </section>
  );
}

function ProElitePackTiles() {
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
          toast({ title: j.error ?? "Checkout unavailable", variant: "destructive" });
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
    <section className="grid grid-cols-1 sm:grid-cols-2 gap-3" data-testid="bagel-eclair-tiles">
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
          {pending === "bagel" ? "Opening checkout…" : "Get Pro — $5"}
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
          {pending === "eclair" ? "Opening checkout…" : "Get Elite — $10"}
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
      <p className="text-[10px] text-muted-foreground pt-1 inline-flex items-center gap-1">
        <Users className="w-3 h-3" /> Want to cook with people IRL?{" "}
        <Link href="/outings" className="text-primary font-semibold hover:underline">Browse outings →</Link>
      </p>
    </section>
  );
}
