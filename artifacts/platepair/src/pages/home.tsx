import { useEffect, useRef, useState } from "react";
import { Link, useLocation } from "wouter";
import { useQueryClient } from "@tanstack/react-query";
import {
  useListActiveChallenges,
  useListChallenges,
  useCreateSourceLink,
  getListActiveChallengesQueryKey,
  getListChallengesQueryKey,
  type ChallengeWithStats,
} from "@workspace/api-client-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Countdown } from "@/components/countdown";
import { useToast } from "@/hooks/use-toast";
import {
  Flame, Heart, Send, Plus, ChefHat, Link as LinkIcon,
  Music2, Instagram, Youtube, Globe, ArrowRight, Users,
  ClipboardPaste, UtensilsCrossed, Camera, Trophy, Sparkles,
} from "lucide-react";

function platformIcon(platform: string) {
  switch (platform) {
    case "tiktok": return <Music2 className="w-3.5 h-3.5" />;
    case "instagram": return <Instagram className="w-3.5 h-3.5" />;
    case "youtube": return <Youtube className="w-3.5 h-3.5" />;
    default: return <Globe className="w-3.5 h-3.5" />;
  }
}

function ChallengeCard({ c }: { c: ChallengeWithStats }) {
  return (
    <Link href={`/challenges/${c.id}`}>
      <Card className="group cursor-pointer overflow-hidden border-2 hover:border-primary transition-all hover:shadow-xl hover:-translate-y-1 duration-200 h-full flex flex-col">
        <div className="relative bg-gradient-to-br from-primary/10 via-accent/10 to-primary/5 aspect-[16/9] flex items-center justify-center overflow-hidden">
          {c.coverImage ? (
            <img src={c.coverImage} alt="" className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500" />
          ) : (
            <div className="flex flex-col items-center gap-2 text-primary/40">
              <ChefHat className="w-16 h-16" />
              <span className="text-[10px] font-bold uppercase tracking-widest">Awaiting first plate</span>
            </div>
          )}
          {c.coverImage && (
            <div className="absolute inset-x-0 bottom-0 h-20 bg-gradient-to-t from-black/60 to-transparent pointer-events-none" />
          )}
          <div className="absolute top-3 left-3 flex items-center gap-2">
            <Badge variant="secondary" className="gap-1 backdrop-blur bg-background/80 uppercase font-bold tracking-wider text-[10px]">
              {platformIcon(c.sourceLink.platform)}
              {c.sourceLink.platform}
            </Badge>
            {c.sponsorName && (
              <Badge className="gap-1 bg-accent text-accent-foreground uppercase font-bold tracking-wider text-[10px]">
                <Sparkles className="w-3 h-3" />
                {c.sponsorName}
              </Badge>
            )}
          </div>
          <div className="absolute top-3 right-3">
            <Countdown endAt={c.endAt} />
          </div>
        </div>
        <CardContent className="p-5 flex-1 flex flex-col gap-3">
          <h3 className="font-display font-bold text-lg leading-tight uppercase tracking-wide line-clamp-2">{c.title}</h3>
          <p className="text-sm text-muted-foreground line-clamp-2 flex-1">{c.prompt}</p>
          <div className="flex items-center justify-between pt-2 border-t border-border/50">
            <div className="flex items-center gap-4 text-xs text-muted-foreground">
              <span className="flex items-center gap-1 font-bold"><Users className="w-3.5 h-3.5" />{c.submissionCount}</span>
              <span className="flex items-center gap-1 font-bold text-primary"><Heart className="w-3.5 h-3.5 fill-current" />{c.voteCount}</span>
            </div>
            <span className="text-xs font-bold text-primary group-hover:translate-x-1 transition-transform inline-flex items-center gap-1 uppercase tracking-wider">
              Enter the arena <ArrowRight className="w-3 h-3" />
            </span>
          </div>
        </CardContent>
      </Card>
    </Link>
  );
}

const LIFECYCLE = [
  { icon: ClipboardPaste, label: "Paste a link", sub: "TikTok · IG · YouTube" },
  { icon: UtensilsCrossed, label: "Cook the hack", sub: "You've got 48 hours" },
  { icon: Camera, label: "Snap your plate", sub: "One photo, your best shot" },
  { icon: Trophy, label: "Best plate wins", sub: "Community votes decide" },
];

function CardSkeleton() {
  return (
    <Card className="overflow-hidden border-2">
      <Skeleton className="aspect-[16/9] w-full" />
      <CardContent className="p-5 space-y-3">
        <Skeleton className="h-5 w-4/5" />
        <Skeleton className="h-4 w-full" />
        <Skeleton className="h-4 w-3/4" />
      </CardContent>
    </Card>
  );
}

export default function Home() {
  const [, setLocation] = useLocation();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [url, setUrl] = useState("");
  const [showTitle, setShowTitle] = useState(false);
  const [title, setTitle] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);

  const { data: active, isLoading: activeLoading } = useListActiveChallenges();
  const { data: closed, isLoading: closedLoading } = useListChallenges({ status: "closed" });

  useEffect(() => {
    inputRef.current?.focus({ preventScroll: true });
  }, []);

  const createLink = useCreateSourceLink({
    mutation: {
      onSuccess: (resp) => {
        queryClient.invalidateQueries({ queryKey: getListActiveChallengesQueryKey() });
        queryClient.invalidateQueries({ queryKey: getListChallengesQueryKey() });
        setUrl("");
        setTitle("");
        setShowTitle(false);
        toast({ title: "Challenge created", description: "Time to cook." });
        setLocation(`/challenges/${resp.challenge.id}`);
      },
      onError: () => {
        toast({ title: "Could not create challenge", description: "Check the link and try again.", variant: "destructive" });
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
    createLink.mutate({ data: { url: trimmed, title: title.trim() || undefined } });
  }

  return (
    <div className="min-h-[calc(100dvh-4rem)]">
      {/* HERO */}
      <section className="relative overflow-hidden border-b border-border bg-gradient-to-br from-primary via-primary to-accent">
        <div className="absolute inset-0 opacity-20" style={{ backgroundImage: "radial-gradient(circle at 20% 30%, white 1px, transparent 1px), radial-gradient(circle at 80% 70%, white 1px, transparent 1px)", backgroundSize: "50px 50px" }} />
        <div className="container mx-auto px-4 py-16 md:py-24 relative">
          <div className="max-w-3xl mx-auto text-center text-white">
            <Badge className="bg-white/20 text-white border-white/30 backdrop-blur uppercase tracking-widest font-bold mb-6 hover:bg-white/30">
              <Flame className="w-3 h-3 mr-1" /> Live Now
            </Badge>
            <h1 className="font-display font-bold text-5xl md:text-7xl uppercase tracking-tight leading-[0.9] mb-6 drop-shadow-md">
              Internet Hacks.<br />Real Plates.<br /><span className="italic">Live Battles.</span>
            </h1>
            <p className="text-lg md:text-xl text-white/90 mb-10 max-w-xl mx-auto font-medium">
              Paste a TikTok, Instagram, or YouTube food hack. Get a 48-hour cook-off. Best plate wins.
            </p>

            <form onSubmit={handleSubmit} className="max-w-2xl mx-auto">
              <div className="flex flex-col sm:flex-row gap-3 p-2 bg-white/95 backdrop-blur rounded-xl shadow-2xl border border-white/40">
                <div className="flex-1 flex items-center gap-2 px-3">
                  <LinkIcon className="w-5 h-5 text-muted-foreground shrink-0" />
                  <Input
                    ref={inputRef}
                    type="url"
                    placeholder="Paste a TikTok, Instagram, or YouTube link…"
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
                  disabled={createLink.isPending || !url.trim()}
                  className="font-display uppercase tracking-wider font-bold shrink-0"
                >
                  {createLink.isPending ? "Building arena…" : <>Start the Feud <Send className="w-4 h-4 ml-1" /></>}
                </Button>
              </div>
              {showTitle ? (
                <Input
                  type="text"
                  placeholder="Optional: give it a title"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  className="mt-3 bg-white/95 backdrop-blur border-white/40"
                  disabled={createLink.isPending}
                />
              ) : (
                <button
                  type="button"
                  onClick={() => setShowTitle(true)}
                  className="mt-3 text-sm text-white/80 hover:text-white inline-flex items-center gap-1 font-medium"
                >
                  <Plus className="w-3.5 h-3.5" /> Add a title
                </button>
              )}
            </form>
          </div>
        </div>
      </section>

      {/* HOW IT WORKS — the One-Tap Lifecycle */}
      <section className="border-b border-border bg-card/40">
        <div className="container mx-auto px-4 py-8">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            {LIFECYCLE.map((step, i) => (
              <div key={step.label} className="flex items-center gap-3">
                <div className="relative w-10 h-10 rounded-full bg-primary/10 flex items-center justify-center shrink-0">
                  <step.icon className="w-5 h-5 text-primary" />
                  <span className="absolute -top-1 -right-1 w-5 h-5 rounded-full bg-primary text-primary-foreground text-[10px] font-bold flex items-center justify-center">
                    {i + 1}
                  </span>
                </div>
                <div className="min-w-0">
                  <div className="font-display font-bold uppercase tracking-wide text-sm leading-tight">{step.label}</div>
                  <div className="text-xs text-muted-foreground truncate">{step.sub}</div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ACTIVE */}
      <section className="container mx-auto px-4 py-12 md:py-16">
        <div className="flex items-end justify-between mb-8">
          <div>
            <div className="flex items-center gap-2 mb-2">
              <span className="inline-block w-2 h-2 rounded-full bg-primary animate-pulse" />
              <span className="text-xs font-bold uppercase tracking-widest text-primary">Active Now</span>
            </div>
            <h2 className="font-display font-bold text-3xl md:text-4xl uppercase tracking-tight">Battles in Progress</h2>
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
            <p className="font-display font-bold uppercase tracking-wide text-lg mb-2">The kitchen is quiet.</p>
            <p className="text-muted-foreground">Paste a food-hack link above to spin up the first arena.</p>
          </Card>
        ) : (
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {active.map((c) => <ChallengeCard key={c.id} c={c} />)}
          </div>
        )}
      </section>

      {/* CLOSED */}
      {(closedLoading || (closed && closed.length > 0)) && (
        <section className="container mx-auto px-4 pb-16">
          <div className="mb-8">
            <span className="text-xs font-bold uppercase tracking-widest text-muted-foreground">Recently Closed</span>
            <h2 className="font-display font-bold text-3xl md:text-4xl uppercase tracking-tight">Past Showdowns</h2>
          </div>
          {closedLoading ? (
            <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-6">
              {[0, 1, 2].map((i) => <CardSkeleton key={i} />)}
            </div>
          ) : (
            <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-6">
              {closed!.slice(0, 6).map((c) => <ChallengeCard key={c.id} c={c} />)}
            </div>
          )}
        </section>
      )}
    </div>
  );
}
