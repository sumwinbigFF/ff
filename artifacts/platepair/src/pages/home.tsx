import { useEffect, useRef, useState } from "react";
import { Link, useLocation } from "wouter";
import { useQueryClient } from "@tanstack/react-query";
import {
  useListActiveChallenges,
  useListChallenges,
  useCreateSourceLink,
  useLookupSourceLink,
  useGetMe,
  getListActiveChallengesQueryKey,
  getListChallengesQueryKey,
  type ChallengeWithStats,
  type Category,
  ApiError,
} from "@workspace/api-client-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import { useI18n, CATEGORY_KEYS } from "@/lib/i18n";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { useToast } from "@/hooks/use-toast";
import { ToastAction } from "@/components/ui/toast";
import { useClaimGate } from "@/components/claim-gate";
import { cn } from "@/lib/utils";
import {
  Send, Plus, ChefHat, Link as LinkIcon, Music2, Instagram, Youtube, Facebook, Globe,
  ArrowRight, Users, ClipboardPaste, UtensilsCrossed, Vote, Trophy, Sparkles, Heart, Lock,
  Zap, Wallet, Salad, Lightbulb, Swords, Eye, RotateCcw, Users2,
} from "lucide-react";

// Battle Mode §2.1 — strategic identity picked at Arena creation.
// Pure flavor: it does NOT alter scoring (kept fair on purpose) but it gives
// every Arena a vibe, drives recruitment copy ("we're going Speed — pull up"),
// and unlocks the trend HUD on the Arena page.
type BattleStyle = "speed" | "budget" | "taste" | "innovation";
const BATTLE_STYLES: Array<{
  key: BattleStyle;
  label: string;
  tagline: string;
  Icon: typeof Zap;
  cls: string;
}> = [
  { key: "speed", label: "Speed", tagline: "Fastest plate wins the room", Icon: Zap, cls: "text-amber-600 border-amber-500/40 bg-amber-500/10" },
  { key: "budget", label: "Budget", tagline: "Cheapest hack, biggest flex", Icon: Wallet, cls: "text-emerald-700 border-emerald-500/40 bg-emerald-500/10" },
  { key: "taste", label: "Taste", tagline: "Pure flavor, no shortcuts", Icon: Salad, cls: "text-rose-700 border-rose-500/40 bg-rose-500/10" },
  { key: "innovation", label: "Innovation", tagline: "Surprise the judges", Icon: Lightbulb, cls: "text-indigo-700 border-indigo-500/40 bg-indigo-500/10" },
];
import { BattleCreditsBadge } from "@/components/battle-credits-badge";
import type { Phase } from "@/components/phase-timeline";

function fmtShort(ms: number): string {
  if (ms <= 0) return "soon";
  const h = Math.floor(ms / (60 * 60 * 1000));
  if (h >= 24) return `${Math.floor(h / 24)}d ${h % 24}h`;
  if (h >= 1) return `${h}h`;
  const m = Math.floor(ms / (60 * 1000));
  return `${Math.max(1, m)}m`;
}

function PhasePill({ c }: { c: ChallengeWithStats }) {
  const phase = c.phase as Phase;
  if (phase === "pending") {
    const filled = [c.triRole.founderId, c.triRole.partnerId, c.triRole.judgeId, c.triRole.judgeBId].filter(Boolean).length;
    return (
      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full font-eyebrow text-[10px] shadow-sm bg-foreground/85 text-background">
        <span className="w-1.5 h-1.5 rounded-full bg-current opacity-80 animate-pulse" />
        Team {filled}/4
      </span>
    );
  }
  const target =
    phase === "prep" ? new Date(c.prepEndAt).getTime()
    : phase === "voting" ? new Date(c.voteEndAt).getTime()
    : new Date(c.endAt).getTime();
  const remainder = phase === "closed" ? "Closed" : `${fmtShort(target - Date.now())} left`;
  const label =
    phase === "prep" ? "Cook now"
    : phase === "voting" ? "Voting"
    : phase === "outcome" ? "Outcome"
    : "Closed";
  const cls =
    phase === "prep" ? "bg-primary text-primary-foreground"
    : phase === "voting" ? "bg-accent text-accent-foreground"
    : phase === "outcome" ? "bg-amber-500 text-white"
    : "bg-foreground/80 text-background";
  return (
    <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full font-eyebrow text-[10px] shadow-sm ${cls}`}>
      <span className="w-1.5 h-1.5 rounded-full bg-current opacity-80" />
      {label}
      {phase !== "closed" && <span className="opacity-90">· {remainder}</span>}
    </span>
  );
}

function platformIcon(platform: string) {
  switch (platform) {
    case "tiktok": return <Music2 className="w-3.5 h-3.5" />;
    case "instagram": return <Instagram className="w-3.5 h-3.5" />;
    case "youtube": return <Youtube className="w-3.5 h-3.5" />;
    case "facebook": return <Facebook className="w-3.5 h-3.5" />;
    default: return <Globe className="w-3.5 h-3.5" />;
  }
}

function ArenaCard({ c }: { c: ChallengeWithStats }) {
  return (
    <Link href={`/challenges/${c.id}`}>
      <article className="group cursor-pointer h-full flex flex-col bg-card rounded-2xl overflow-hidden border border-border recipe-shadow hover:recipe-shadow-lg hover:-translate-y-0.5 transition-all duration-300">
        {/* Cover */}
        <div className="relative aspect-[4/3] bg-muted overflow-hidden">
          {c.coverImage ? (
            <img src={c.coverImage} alt="" className="w-full h-full object-cover group-hover:scale-[1.04] transition-transform duration-500" />
          ) : (
            <div className="w-full h-full flex flex-col items-center justify-center gap-2 text-primary/30 bg-gradient-to-br from-secondary to-muted">
              <ChefHat className="w-14 h-14" />
              <span className="font-eyebrow text-[10px]">Awaiting first plate</span>
            </div>
          )}
          {/* Top-left platform pill */}
          <div className="absolute top-3 left-3 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white/95 backdrop-blur text-foreground font-eyebrow text-[10px] shadow-sm">
            {platformIcon(c.sourceLink.platform)}
            {c.sourceLink.platform}
          </div>
          {/* Sponsor pill (top-right) */}
          {c.sponsorName && (
            <div className="absolute top-3 right-3 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-accent text-accent-foreground font-eyebrow text-[10px] shadow-sm">
              <Sparkles className="w-3 h-3" />
              {c.sponsorName}
            </div>
          )}
          {/* Private pill — only the creator sees these in their list */}
          {c.visibility === "private" && !c.sponsorName && (
            <div className="absolute top-3 right-3 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-foreground/85 text-background font-eyebrow text-[10px] shadow-sm">
              <Lock className="w-3 h-3" />
              Private
            </div>
          )}
          {/* Bottom phase pill on top of subtle gradient */}
          <div className="absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-black/45 to-transparent" />
          <div className="absolute bottom-3 left-3">
            <PhasePill c={c} />
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 flex flex-col gap-3 p-5">
          <h3 className="font-display font-semibold text-xl leading-snug line-clamp-2 text-foreground">
            {c.title}
          </h3>
          <p className="text-sm text-muted-foreground line-clamp-2 flex-1">{c.prompt}</p>

          {/* Metadata row */}
          <div className="flex items-center gap-4 text-[13px] text-muted-foreground pt-3 border-t border-border">
            <span className="inline-flex items-center gap-1.5 font-semibold">
              <Users className="w-4 h-4" />
              {c.submissionCount}
              <span className="text-muted-foreground/70 font-normal">cooks</span>
            </span>
            <span className="inline-flex items-center gap-1.5 font-semibold text-primary">
              <Heart className="w-4 h-4 fill-current" />
              {c.voteCount}
              <span className="text-muted-foreground/70 font-normal">votes</span>
            </span>
          </div>

          {/* CTA */}
          <span
            className="mt-1 inline-flex items-center justify-center gap-2 w-full px-4 py-2.5 rounded-full bg-primary text-primary-foreground font-semibold text-sm group-hover:bg-primary/90 transition-colors"
          >
            Enter the Feud <ArrowRight className="w-4 h-4 transition-transform group-hover:translate-x-0.5" />
          </span>
        </div>
      </article>
    </Link>
  );
}

const LIFECYCLE = [
  { icon: ClipboardPaste, label: "Paste a link", sub: "TikTok · IG · YouTube · FB" },
  { icon: UtensilsCrossed, label: "Cook the hack", sub: "60-hour Prep phase" },
  { icon: Vote, label: "Community votes", sub: "60-hour Voting phase" },
  { icon: Trophy, label: "Winner crowned", sub: "24-hour Outcome phase" },
];

function CardSkeleton() {
  return (
    <div className="overflow-hidden rounded-2xl border border-border bg-card">
      <Skeleton className="aspect-[4/3] w-full" />
      <div className="p-5 space-y-3">
        <Skeleton className="h-6 w-4/5" />
        <Skeleton className="h-4 w-full" />
        <Skeleton className="h-4 w-3/4" />
        <Skeleton className="h-10 w-full rounded-full mt-2" />
      </div>
    </div>
  );
}

export default function Home() {
  const [, setLocation] = useLocation();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [url, setUrl] = useState("");
  const [showTitle, setShowTitle] = useState(false);
  const [title, setTitle] = useState("");
  const [isPrivate, setIsPrivate] = useState(false);
  const [category, setCategory] = useState<Category>("global_fusion");
  const [battleStyle, setBattleStyle] = useState<BattleStyle | null>(null);
  // Smart link-routing: debounce the URL input by 600ms so we only fire the
  // lookup once the user has stopped typing, not on every keystroke.
  const [debouncedUrl, setDebouncedUrl] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);
  const { t } = useI18n();

  const { data: active, isLoading: activeLoading } = useListActiveChallenges();
  const { data: closed, isLoading: closedLoading } = useListChallenges({ status: "closed" });
  const { data: me } = useGetMe();

  useEffect(() => {
    inputRef.current?.focus({ preventScroll: true });
  }, []);

  // PDF#3 + user spec: feed-page "Battle this hack" CTA links here with
  // ?prefill=<sourceUrl>. Pre-populate the input + auto-focus so the user
  // is one click from spinning up their own Arena from the same hack.
  useEffect(() => {
    if (typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);
    const prefill = params.get("prefill");
    if (prefill && /^https?:\/\//i.test(prefill)) {
      setUrl(prefill);
      setTimeout(() => inputRef.current?.focus({ preventScroll: true }), 0);
    }
  }, []);

  // Debounce URL → trigger smart-link dedup lookup 600ms after user stops typing.
  useEffect(() => {
    const isValid = /^https?:\/\/.{4,}/i.test(url.trim());
    if (!isValid) { setDebouncedUrl(""); return; }
    const t = setTimeout(() => setDebouncedUrl(url.trim()), 600);
    return () => clearTimeout(t);
  }, [url]);

  // Smart-link routing query — disabled when no valid debounced URL.
  const lookup = useLookupSourceLink(
    { url: debouncedUrl },
    {
      query: {
        queryKey: [`/api/source-links/lookup`, { url: debouncedUrl }] as const,
        enabled: debouncedUrl.length > 0,
        staleTime: 30_000,
      },
    },
  );
  const existingChallenge = lookup.data?.found ? lookup.data.challenge : null;

  const requireClaim = useClaimGate();
  const createLink = useCreateSourceLink({
    mutation: {
      onSuccess: (resp) => {
        queryClient.invalidateQueries({ queryKey: getListActiveChallengesQueryKey() });
        queryClient.invalidateQueries({ queryKey: getListChallengesQueryKey() });
        setUrl("");
        setTitle("");
        setShowTitle(false);
        const wasPrivate = resp.challenge.visibility === "private";
        setIsPrivate(false);
        toast({
          title: wasPrivate ? "Private feud created" : "Challenge created",
          description: wasPrivate
            ? "Grab the invite link on the next page to share with your crew."
            : "Time to cook.",
        });
        setLocation(`/challenges/${resp.challenge.id}`);
      },
      onError: (err) => {
        // Surface the server's actual reason instead of the old generic
        // "Check the link" message. Free-tier weekly cap (402) and
        // moderation/platform rejection (400) both ship a useful
        // `error` string + optional `upgradePrompt` flag — propagate
        // both so users know whether to fix the link, upgrade, or wait
        // out the 7-day cap.
        const data =
          err instanceof ApiError && err.data && typeof err.data === "object"
            ? (err.data as { error?: string; upgradePrompt?: string })
            : null;
        const status = err instanceof ApiError ? err.status : 0;
        const serverMsg = data?.error;
        const isPaywall = status === 402 || data?.upgradePrompt === "elite";
        if (isPaywall) {
          toast({
            title: "Weekly arena limit reached",
            description:
              serverMsg ??
              "Free tier is capped at 1 arena per 7 days. Upgrade to Elite for unlimited battles.",
            variant: "destructive",
            action: (
              <ToastAction
                altText="Go Pro"
                onClick={() => setLocation("/architect")}
                data-testid="toast-upgrade-elite"
              >
                Go Pro
              </ToastAction>
            ),
          });
          return;
        }
        toast({
          title: "Could not create challenge",
          description:
            serverMsg ??
            "Something went wrong. Paste a TikTok, Instagram, YouTube, or Facebook link and try again.",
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
      toast({ title: "Invalid link", description: "Paste a full URL starting with https://", variant: "destructive" });
      return;
    }
    requireClaim(() =>
      createLink.mutate({
        data: {
          url: trimmed,
          title: title.trim() || undefined,
          visibility: isPrivate ? "private" : "public",
          category,
          battleStyle,
        },
      }),
    );
  }

  const featured = active?.[0];
  // PDF#2 spec §3: "After completing one battle, the dashboard automatically
  // surfaces a 'Start Your 2nd Arena' tile, highlighting the points they've
  // already accumulated." Server returns foundedClosedCount on /users/me.
  const showSecondArenaTile = (me?.foundedClosedCount ?? 0) >= 1;
  const showProUpsell = (me?.foundedClosedCount ?? 0) >= 2;

  return (
    <div className="min-h-[calc(100dvh-4rem)] bg-background">
      {/* HERO — recipe-card aesthetic: cream bg, photo collage on right */}
      <section className="relative border-b border-border overflow-hidden">
        <div className="container mx-auto px-4 py-12 md:py-20 relative">
          {/* PDF#2 spec §3 — "Architect Streak". After completing 1+ Arenas
              the dashboard prompts you to start your 2nd; after 2+ we surface
              the FineFeud Pro upsell. Both ride above the hero so returning
              architects never have to scroll for their next move. */}
          {showSecondArenaTile && (
            <div
              data-testid="second-arena-tile"
              className="mb-8 rounded-2xl border border-primary/30 bg-primary/5 p-4 sm:p-5 flex items-center gap-4"
            >
              <div className="w-10 h-10 rounded-xl bg-primary/15 text-primary flex items-center justify-center shrink-0">
                <Sparkles className="w-5 h-5" />
              </div>
              <div className="flex-1 min-w-0">
                <p className="font-eyebrow text-[10px] text-primary">
                  {showProUpsell ? "High-Intent Architect" : "Architect Streak"}
                </p>
                <p className="font-display font-semibold text-base sm:text-lg leading-tight">
                  {showProUpsell
                    ? "You\u2019ve closed 2 Arenas — unlock FineFeud Pro for private battles."
                    : "You\u2019ve banked points. Ready to spin up your 2nd Arena?"}
                  {typeof me?.points === "number" && (
                    <span className="ml-2 text-primary">{me.points} pts</span>
                  )}
                </p>
              </div>
              <Button
                type="button"
                onClick={() => inputRef.current?.focus()}
                size="sm"
                variant={showProUpsell ? "default" : "outline"}
                className="shrink-0 rounded-xl font-semibold"
                data-testid="second-arena-cta"
              >
                {showProUpsell ? "Go Pro" : "Start the next Arena"}
                <ArrowRight className="w-4 h-4 ml-1.5" />
              </Button>
            </div>
          )}
          <div className="grid lg:grid-cols-[1.1fr_1fr] gap-12 lg:gap-16 items-center">
            {/* Left: pitch + paste */}
            <div className="max-w-xl">
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-primary/10 text-primary font-eyebrow text-[11px] mb-6">
                <span className="w-1.5 h-1.5 rounded-full bg-primary animate-pulse" />
                Live cook-offs
              </div>
              <h1 className="font-display font-semibold text-5xl md:text-6xl lg:text-7xl leading-[1.02] tracking-tight text-foreground mb-6">
                Turn any food hack into a <span className="italic text-primary">week-long</span> cook-off.
              </h1>
              <p className="text-lg text-muted-foreground mb-8">
                Paste a TikTok, Instagram, YouTube, or Facebook food video. We&rsquo;ll spin up an arena, your friends cook,
                and the community picks the best plate.
              </p>

              <div className="mb-3">
                <BattleCreditsBadge />
              </div>
              <form onSubmit={handleSubmit}>
                <div className="flex flex-col sm:flex-row gap-2 p-2 bg-card rounded-2xl recipe-shadow border border-border">
                  <div className="flex-1 flex items-center gap-2 px-3">
                    <LinkIcon className="w-5 h-5 text-muted-foreground shrink-0" />
                    <Input
                      ref={inputRef}
                      type="url"
                      placeholder="Paste a food-hack link…"
                      value={url}
                      onChange={(e) => setUrl(e.target.value)}
                      className="border-0 shadow-none focus-visible:ring-0 text-base px-0 bg-transparent"
                      disabled={createLink.isPending}
                      autoComplete="off"
                      inputMode="url"
                    />
                  </div>
                  <Button
                    type="submit"
                    size="lg"
                    disabled={createLink.isPending || !url.trim() || !!existingChallenge}
                    className="font-semibold shrink-0 rounded-xl gap-1.5"
                  >
                    {createLink.isPending ? "Building arena…" : <>Start the Feud <Send className="w-4 h-4" /></>}
                  </Button>
                </div>

                {/* Smart link-routing card (PDF "Smart Link-Routing" addendum).
                    Appears as soon as the debounced lookup returns a hit.
                    Case A — pending (Registration): funnel into existing slots.
                    Case B — active/closed: offer View Results + Start New Version.
                    Case C — not found: card hidden, normal creation flow proceeds. */}
                {existingChallenge && (
                  <div
                    data-testid="smart-link-routing-card"
                    className={cn(
                      "mt-3 rounded-2xl border-2 p-4 flex flex-col gap-3 animate-in fade-in slide-in-from-top-1 duration-200",
                      existingChallenge.phase === "pending"
                        ? "border-primary/40 bg-primary/5"
                        : "border-amber-500/40 bg-amber-500/5",
                    )}
                  >
                    {existingChallenge.phase === "pending" ? (
                      /* Case A — Registration phase: open slots, funnel them in */
                      <>
                        <div className="flex items-start gap-3">
                          <div className="w-9 h-9 rounded-xl bg-primary/15 text-primary flex items-center justify-center shrink-0 mt-0.5">
                            <Users2 className="w-4 h-4" />
                          </div>
                          <div className="flex-1 min-w-0">
                            <p className="font-eyebrow text-[10px] text-primary mb-0.5">Battle in progress</p>
                            <p className="font-display font-semibold text-base leading-tight">
                              {existingChallenge.title}
                            </p>
                            <p className="text-sm text-muted-foreground mt-1">
                              An Arena for this hack already exists and is recruiting — join the existing feud instead of starting a new one.
                            </p>
                          </div>
                        </div>
                        <div className="flex gap-2">
                          <Button
                            type="button"
                            size="sm"
                            asChild
                            className="rounded-xl font-semibold gap-1.5 flex-1"
                            data-testid="smart-link-join-btn"
                          >
                            <Link href={`/challenges/${existingChallenge.id}`}>
                              <Swords className="w-4 h-4" /> Join Now
                            </Link>
                          </Button>
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            className="rounded-xl font-semibold gap-1.5"
                            data-testid="smart-link-new-version-btn"
                            onClick={() => {
                              setDebouncedUrl("");
                              setUrl("");
                            }}
                          >
                            <RotateCcw className="w-3.5 h-3.5" /> Start fresh
                          </Button>
                        </div>
                      </>
                    ) : (
                      /* Case B — active (prep/voting) or completed: view results or run own version */
                      <>
                        <div className="flex items-start gap-3">
                          <div className="w-9 h-9 rounded-xl bg-amber-500/15 text-amber-700 flex items-center justify-center shrink-0 mt-0.5">
                            <Trophy className="w-4 h-4" />
                          </div>
                          <div className="flex-1 min-w-0">
                            <p className="font-eyebrow text-[10px] text-amber-700 mb-0.5">
                              {existingChallenge.phase === "closed" ? "This battle already happened!" : "Battle live now"}
                            </p>
                            <p className="font-display font-semibold text-base leading-tight">
                              {existingChallenge.title}
                            </p>
                            <p className="text-sm text-muted-foreground mt-1">
                              {existingChallenge.phase === "closed"
                                ? "See who cooked it best, or run your own independent version of this feud."
                                : "This Arena is live. Jump in to vote or submit your plate."}
                            </p>
                          </div>
                        </div>
                        <div className="flex gap-2">
                          <Button
                            type="button"
                            size="sm"
                            asChild
                            className="rounded-xl font-semibold gap-1.5 flex-1"
                            data-testid="smart-link-view-btn"
                          >
                            <Link href={`/challenges/${existingChallenge.id}`}>
                              <Eye className="w-4 h-4" />
                              {existingChallenge.phase === "closed" ? "View Results" : "Enter Battle"}
                            </Link>
                          </Button>
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            className="rounded-xl font-semibold gap-1.5"
                            data-testid="smart-link-new-version-btn"
                            onClick={() => {
                              // Clear debounce so the submit button re-enables
                              // and the user can start their own independent arena.
                              setDebouncedUrl("");
                            }}
                          >
                            <RotateCcw className="w-3.5 h-3.5" /> Start new version
                          </Button>
                        </div>
                      </>
                    )}
                  </div>
                )}

                {showTitle ? (
                  <Input
                    type="text"
                    placeholder="Optional: give it a title"
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    className="mt-3 bg-card border-border"
                    disabled={createLink.isPending}
                  />
                ) : (
                  <button
                    type="button"
                    onClick={() => setShowTitle(true)}
                    className="mt-3 text-sm text-muted-foreground hover:text-primary inline-flex items-center gap-1 font-medium"
                  >
                    <Plus className="w-3.5 h-3.5" /> Add a title
                  </button>
                )}

                {/* PDF#4 §3 — Category select. Defaults to global_fusion
                    (catch-all) so users who don't care can submit instantly,
                    but power-users can tag their hack for the Buzz Feed. */}
                <div className="mt-3">
                  <Select value={category} onValueChange={(v) => setCategory(v as Category)}>
                    <SelectTrigger
                      className="bg-card"
                      data-testid="select-category"
                      aria-label={t("home.add_category")}
                    >
                      <SelectValue placeholder={t("home.add_category")} />
                    </SelectTrigger>
                    <SelectContent>
                      {CATEGORY_KEYS.map((c) => (
                        <SelectItem
                          key={c}
                          value={c}
                          data-testid={`select-category-${c}`}
                        >
                          {t(`category.${c}`)}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                {/* Battle Mode §2.1 — Battle Style picker. Optional; if no
                    style is picked the Arena just shows no badge. We surface
                    this BEFORE visibility because it's the most engaging
                    decision in the create flow. */}
                <div className="mt-4">
                  <p className="font-eyebrow text-[10px] text-muted-foreground mb-2">
                    Pick your Battle Style <span className="opacity-60">· optional</span>
                  </p>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2" role="radiogroup" aria-label="Battle style">
                    {BATTLE_STYLES.map((s) => {
                      const active = battleStyle === s.key;
                      return (
                        <button
                          key={s.key}
                          type="button"
                          role="radio"
                          aria-checked={active}
                          data-testid={`button-battle-style-${s.key}`}
                          onClick={() => setBattleStyle(active ? null : s.key)}
                          disabled={createLink.isPending}
                          className={cn(
                            "group flex flex-col items-start gap-1 p-3 rounded-xl border text-left transition-all",
                            active
                              ? `${s.cls} ring-2 ring-offset-1 ring-current`
                              : "bg-card border-border hover:border-foreground/30",
                          )}
                        >
                          <span className="inline-flex items-center gap-1.5 font-semibold text-sm">
                            <s.Icon className="w-4 h-4" />
                            {s.label}
                          </span>
                          <span className="text-[11px] leading-tight opacity-80">{s.tagline}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Visibility toggle — Private Feuds (invite-only) */}
                <div className="mt-3 flex items-start gap-2.5">
                  <button
                    type="button"
                    role="switch"
                    aria-checked={isPrivate}
                    onClick={() => setIsPrivate((v) => !v)}
                    disabled={createLink.isPending}
                    data-testid="toggle-private"
                    className={`mt-0.5 inline-flex h-5 w-9 items-center rounded-full transition-colors shrink-0 ${
                      isPrivate ? "bg-primary" : "bg-muted-foreground/30"
                    }`}
                  >
                    <span
                      className={`inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform ${
                        isPrivate ? "translate-x-4" : "translate-x-0.5"
                      }`}
                    />
                  </button>
                  <button
                    type="button"
                    onClick={() => setIsPrivate((v) => !v)}
                    disabled={createLink.isPending}
                    className="text-left text-sm leading-tight"
                  >
                    <span className="inline-flex items-center gap-1.5 font-medium text-foreground">
                      <Lock className="w-3.5 h-3.5" />
                      Make it a private feud
                    </span>
                    <span className="block text-xs text-muted-foreground">
                      Invite-only — only people with your link can join, cook, and vote.
                    </span>
                  </button>
                </div>
              </form>
            </div>

            {/* Right: photography collage */}
            <div className="relative hidden lg:block">
              <div className="relative aspect-square max-w-md ml-auto">
                {featured?.coverImage ? (
                  <>
                    <div className="absolute inset-0 rounded-3xl overflow-hidden recipe-shadow-lg rotate-2">
                      <img src={featured.coverImage} alt="" className="w-full h-full object-cover" />
                    </div>
                    {active?.[1]?.coverImage && (
                      <div className="absolute -bottom-8 -left-10 w-44 h-44 rounded-2xl overflow-hidden recipe-shadow-lg -rotate-6 border-4 border-background">
                        <img src={active[1].coverImage} alt="" className="w-full h-full object-cover" />
                      </div>
                    )}
                    {active?.[2]?.coverImage && (
                      <div className="absolute -top-6 -right-6 w-36 h-36 rounded-2xl overflow-hidden recipe-shadow-lg rotate-6 border-4 border-background">
                        <img src={active[2].coverImage} alt="" className="w-full h-full object-cover" />
                      </div>
                    )}
                    {/* Floating badge */}
                    <div className="absolute -bottom-6 right-4 bg-card rounded-2xl recipe-shadow-lg px-4 py-3 flex items-center gap-3 border border-border">
                      <div className="w-9 h-9 rounded-full bg-primary/10 flex items-center justify-center">
                        <Trophy className="w-5 h-5 text-primary" />
                      </div>
                      <div className="leading-tight">
                        <div className="font-display font-semibold text-sm">{active?.length ?? 0} live arenas</div>
                        <div className="text-[11px] text-muted-foreground">community-judged</div>
                      </div>
                    </div>
                  </>
                ) : (
                  <div className="w-full h-full rounded-3xl bg-gradient-to-br from-primary/10 to-accent/10 flex items-center justify-center">
                    <ChefHat className="w-24 h-24 text-primary/30" />
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* HOW IT WORKS */}
      <section className="border-b border-border bg-card">
        <div className="container mx-auto px-4 py-10">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-6">
            {LIFECYCLE.map((step, i) => (
              <div key={step.label} className="flex items-start gap-3">
                <div className="relative w-11 h-11 rounded-xl bg-primary/8 flex items-center justify-center shrink-0">
                  <step.icon className="w-5 h-5 text-primary" />
                  <span className="absolute -top-1.5 -right-1.5 w-5 h-5 rounded-full bg-primary text-primary-foreground text-[10px] font-bold flex items-center justify-center shadow-sm">
                    {i + 1}
                  </span>
                </div>
                <div className="min-w-0 pt-0.5">
                  <div className="font-display font-semibold text-base leading-tight">{step.label}</div>
                  <div className="text-xs text-muted-foreground mt-0.5">{step.sub}</div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ACTIVE */}
      <section className="container mx-auto px-4 py-14 md:py-20">
        <div className="flex items-end justify-between mb-8">
          <div>
            <div className="font-eyebrow text-[11px] text-primary mb-2 inline-flex items-center gap-2">
              <span className="w-1.5 h-1.5 rounded-full bg-primary animate-pulse" />
              Active now
            </div>
            <h2 className="font-display font-semibold text-3xl md:text-4xl tracking-tight">Battles in progress</h2>
          </div>
          {active && active.length > 0 && (
            <span className="hidden md:inline text-sm text-muted-foreground">
              {active.length} arena{active.length === 1 ? "" : "s"} live right now
            </span>
          )}
        </div>

        {activeLoading ? (
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {[0, 1, 2].map((i) => <CardSkeleton key={i} />)}
          </div>
        ) : !active || active.length === 0 ? (
          <Card className="p-12 text-center border-dashed">
            <ChefHat className="w-12 h-12 mx-auto text-muted-foreground/40 mb-4" />
            <p className="font-display font-semibold text-xl mb-2">The kitchen is quiet.</p>
            <p className="text-muted-foreground">Paste a food-hack link above to spin up the first arena.</p>
          </Card>
        ) : (
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {active.map((c) => <ArenaCard key={c.id} c={c} />)}
          </div>
        )}
      </section>

      {/* CLOSED */}
      {(closedLoading || (closed && closed.length > 0)) && (
        <section className="container mx-auto px-4 pb-20 border-t border-border pt-14">
          <div className="mb-8">
            <span className="font-eyebrow text-[11px] text-muted-foreground">Recently closed</span>
            <h2 className="font-display font-semibold text-3xl md:text-4xl tracking-tight mt-2">Past showdowns</h2>
          </div>
          {closedLoading ? (
            <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-6">
              {[0, 1, 2].map((i) => <CardSkeleton key={i} />)}
            </div>
          ) : (
            <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-6">
              {closed!.slice(0, 6).map((c) => <ArenaCard key={c.id} c={c} />)}
            </div>
          )}
        </section>
      )}
    </div>
  );
}
