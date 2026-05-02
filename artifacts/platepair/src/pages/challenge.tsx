import { useState } from "react";
import { useRoute, Link } from "wouter";
import { useQueryClient } from "@tanstack/react-query";
import {
  useGetChallenge,
  useToggleVote,
  useCreateSubmission,
  useGetMe,
  getGetChallengeQueryKey,
  getListActiveChallengesQueryKey,
  getGetUserLeaderboardQueryKey,
  type SubmissionWithVotes,
  type LeaderboardEntry,
} from "@workspace/api-client-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger, DialogFooter, DialogDescription,
} from "@/components/ui/dialog";
import { Countdown } from "@/components/countdown";
import { useToast } from "@/hooks/use-toast";
import {
  Heart, Trophy, Plus, ExternalLink, ChefHat, Music2, Instagram, Youtube, Globe,
  Crown, Medal, Award, ArrowLeft, Sparkles, ShoppingBag, Swords, Users,
} from "lucide-react";
import { cn } from "@/lib/utils";

function platformIcon(p: string) {
  switch (p) {
    case "tiktok": return <Music2 className="w-3.5 h-3.5" />;
    case "instagram": return <Instagram className="w-3.5 h-3.5" />;
    case "youtube": return <Youtube className="w-3.5 h-3.5" />;
    default: return <Globe className="w-3.5 h-3.5" />;
  }
}

function rankIcon(rank: number) {
  if (rank === 1) return <Crown className="w-5 h-5 text-amber-500" />;
  if (rank === 2) return <Medal className="w-5 h-5 text-slate-400" />;
  if (rank === 3) return <Award className="w-5 h-5 text-orange-700" />;
  return null;
}

function useVote(challengeId: number) {
  const queryClient = useQueryClient();
  const { toast } = useToast();
  return useToggleVote({
    mutation: {
      onSuccess: () => {
        queryClient.invalidateQueries({ queryKey: getGetChallengeQueryKey(challengeId) });
        queryClient.invalidateQueries({ queryKey: getListActiveChallengesQueryKey() });
        queryClient.invalidateQueries({ queryKey: getGetUserLeaderboardQueryKey() });
      },
      onError: () => toast({ title: "Vote failed", variant: "destructive" }),
    },
  });
}

/** Side of the head-to-head Duel. Large-touch vote button, image-first. */
function DuelSide({
  s, label, challengeId, isOwn, isClosed, accentClass,
}: {
  s: SubmissionWithVotes;
  label: "A" | "B";
  challengeId: number;
  isOwn: boolean;
  isClosed: boolean;
  accentClass: string;
}) {
  const vote = useVote(challengeId);
  const disabled = vote.isPending || isOwn || isClosed;
  return (
    <div className="flex flex-col bg-card rounded-2xl border border-border overflow-hidden recipe-shadow">
      <div className="relative aspect-square overflow-hidden bg-muted">
        <img src={s.mediaUrl} alt={s.caption} className="w-full h-full object-cover" />
        <div className={cn(
          "absolute top-3 left-3 w-10 h-10 rounded-full font-display font-bold text-lg flex items-center justify-center shadow-md text-white",
          accentClass,
        )}>
          {label}
        </div>
      </div>
      <div className="p-4 space-y-3">
        <div className="min-w-0">
          <p className="font-semibold text-sm truncate">{s.displayName}</p>
          <p className="text-xs text-muted-foreground line-clamp-2 mt-0.5">{s.caption}</p>
        </div>
        <Button
          onClick={() => vote.mutate({ submissionId: s.id })}
          disabled={disabled}
          variant={s.hasVoted ? "default" : "outline"}
          size="lg"
          className={cn(
            "w-full font-bold gap-2 h-12 rounded-xl text-base",
            s.hasVoted && "bg-primary hover:bg-primary/90",
          )}
          title={isOwn ? "You can't vote on your own plate" : isClosed ? "Battle is over" : ""}
        >
          <Heart className={cn("w-5 h-5", s.hasVoted && "fill-current")} />
          <span>{s.voteCount}</span>
          <span>{isOwn ? "Your plate" : s.hasVoted ? "Voted" : `Vote ${label}`}</span>
        </Button>
      </div>
    </div>
  );
}

function PlateCard({
  s, challengeId, isOwn, isClosed,
}: { s: SubmissionWithVotes; challengeId: number; isOwn: boolean; isClosed: boolean }) {
  const vote = useVote(challengeId);
  return (
    <article className="overflow-hidden bg-card rounded-2xl border border-border group recipe-shadow">
      <div className="aspect-square overflow-hidden bg-muted">
        <img src={s.mediaUrl} alt={s.caption} className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500" />
      </div>
      <div className="p-4 space-y-3">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0 flex-1">
            <p className="font-semibold text-sm truncate">{s.displayName}</p>
            <p className="text-xs text-muted-foreground line-clamp-2 mt-0.5">{s.caption}</p>
          </div>
          {s.cost != null && (
            <span className="shrink-0 inline-flex items-center px-2 py-0.5 rounded-full border border-border text-[11px] font-mono">
              ${Number(s.cost).toFixed(2)}
            </span>
          )}
        </div>
        <Button
          onClick={() => vote.mutate({ submissionId: s.id })}
          disabled={vote.isPending || isOwn || isClosed}
          variant={s.hasVoted ? "default" : "outline"}
          className={cn("w-full font-semibold gap-2 rounded-xl", s.hasVoted && "bg-primary hover:bg-primary/90")}
          title={isOwn ? "You can't vote on your own plate" : isClosed ? "Battle is over" : ""}
        >
          <Heart className={cn("w-4 h-4", s.hasVoted && "fill-current")} />
          <span>{s.voteCount}</span>
          <span>{isOwn ? "Your plate" : s.hasVoted ? "Voted" : "Vote"}</span>
        </Button>
      </div>
    </article>
  );
}

function SubmitDialog({ challengeId, disabled }: { challengeId: number; disabled: boolean }) {
  const [open, setOpen] = useState(false);
  const [mediaUrl, setMediaUrl] = useState("");
  const [caption, setCaption] = useState("");
  const [cost, setCost] = useState("");
  const [ingredients, setIngredients] = useState("");
  const queryClient = useQueryClient();
  const { toast } = useToast();

  const create = useCreateSubmission({
    mutation: {
      onSuccess: () => {
        queryClient.invalidateQueries({ queryKey: getGetChallengeQueryKey(challengeId) });
        toast({ title: "Plate submitted", description: "Good luck out there." });
        setOpen(false);
        setMediaUrl(""); setCaption(""); setCost(""); setIngredients("");
      },
      onError: () => toast({ title: "Submission failed", variant: "destructive" }),
    },
  });

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!mediaUrl.trim() || !caption.trim()) return;
    create.mutate({
      challengeId,
      data: {
        mediaUrl: mediaUrl.trim(),
        caption: caption.trim(),
        cost: cost ? Number(cost) : undefined,
        ingredients: ingredients.trim() || undefined,
      },
    });
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button size="lg" disabled={disabled} className="font-semibold gap-2 rounded-xl">
          <Plus className="w-5 h-5" /> Submit your plate
        </Button>
      </DialogTrigger>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle className="font-display">Submit your plate</DialogTitle>
          <DialogDescription>Show what you cooked. One photo, one shot.</DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-4 pt-2">
          <div className="space-y-2">
            <Label htmlFor="mediaUrl">Photo URL <span className="text-destructive">*</span></Label>
            <Input id="mediaUrl" type="url" required placeholder="https://…" value={mediaUrl} onChange={(e) => setMediaUrl(e.target.value)} />
          </div>
          <div className="space-y-2">
            <Label htmlFor="caption">Caption <span className="text-destructive">*</span></Label>
            <Textarea id="caption" required placeholder="What did you make? Any twists?" rows={3} value={caption} onChange={(e) => setCaption(e.target.value)} />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-2">
              <Label htmlFor="cost">Cost ($)</Label>
              <Input id="cost" type="number" step="0.01" min="0" placeholder="12.50" value={cost} onChange={(e) => setCost(e.target.value)} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="ingredients">Tags / Ingredients</Label>
              <Input id="ingredients" placeholder="high-protein, spicy" value={ingredients} onChange={(e) => setIngredients(e.target.value)} />
            </div>
          </div>
          <DialogFooter>
            <Button type="submit" disabled={create.isPending || !mediaUrl.trim() || !caption.trim()} className="font-semibold rounded-xl">
              {create.isPending ? "Submitting…" : "Submit plate"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export default function ChallengeDetail() {
  const [, params] = useRoute("/challenges/:id");
  const id = params ? Number(params.id) : NaN;
  const { data: challenge, isLoading, error } = useGetChallenge(Number.isFinite(id) ? id : 0, {
    query: { enabled: Number.isFinite(id) && id > 0, queryKey: getGetChallengeQueryKey(id) },
  });
  const { data: me } = useGetMe();

  if (!Number.isFinite(id) || id <= 0) {
    return (
      <div className="container mx-auto px-4 py-16 text-center">
        <p>Invalid challenge.</p>
        <Link href="/"><Button className="mt-4">Go Home</Button></Link>
      </div>
    );
  }

  if (isLoading) {
    return (
      <div className="container mx-auto px-4 py-12 space-y-8">
        <Skeleton className="h-12 w-2/3" />
        <Skeleton className="h-32 w-full" />
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-6">
          {[0, 1, 2].map((i) => <Skeleton key={i} className="aspect-square" />)}
        </div>
      </div>
    );
  }

  if (error || !challenge) {
    return (
      <div className="container mx-auto px-4 py-16 text-center max-w-md mx-auto">
        <ChefHat className="w-12 h-12 mx-auto text-muted-foreground/40 mb-4" />
        <h2 className="font-display font-semibold text-2xl mb-2">Challenge not found</h2>
        <p className="text-muted-foreground mb-6">It may have been removed or never existed.</p>
        <Link href="/"><Button>Back to all battles</Button></Link>
      </div>
    );
  }

  const isClosed = challenge.status === "closed";
  const myUserId = me?.id;

  // Use the server's authoritative leaderboard ranking so the Duel and the
  // "Top Chef" panel never disagree on tie-breaks.
  const submissionsById = new Map(challenge.submissions.map((s) => [s.id, s]));
  const rankedIds = challenge.leaderboard.map((l) => l.submissionId);
  const rankedSubs: SubmissionWithVotes[] = rankedIds
    .map((sid) => submissionsById.get(sid))
    .filter((s): s is SubmissionWithVotes => !!s);
  // Append any submissions not represented in leaderboard (e.g. zero-vote
  // plates) preserving server's createdAt-desc order.
  const seen = new Set(rankedIds);
  for (const s of challenge.submissions) {
    if (!seen.has(s.id)) rankedSubs.push(s);
  }
  const hasDuel = rankedSubs.length >= 2;
  const duelA = hasDuel ? rankedSubs[0] : null;
  const duelB = hasDuel ? rankedSubs[1] : null;
  const restPlates = hasDuel ? rankedSubs.slice(2) : rankedSubs;

  const showPantryBar = !!(challenge.sponsorUrl && challenge.sponsorName);

  return (
    <div className={cn("min-h-[calc(100dvh-4rem)] bg-background", showPantryBar && "pb-24")}>
      {/* HEADER — Recipe-card style */}
      <section className="bg-card border-b border-border">
        <div className="container mx-auto px-4 py-10">
          <Link href="/" className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-primary mb-6 font-medium">
            <ArrowLeft className="w-4 h-4" /> All battles
          </Link>
          <div className="grid lg:grid-cols-[1fr_320px] gap-10 items-start">
            <div className="space-y-5 min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-secondary text-secondary-foreground font-eyebrow text-[10px]">
                  {platformIcon(challenge.sourceLink.platform)} {challenge.sourceLink.platform}
                </span>
                <span className={cn(
                  "inline-flex items-center px-2.5 py-1 rounded-full font-eyebrow text-[10px]",
                  isClosed ? "bg-muted text-muted-foreground" : "bg-primary/10 text-primary",
                )}>
                  {isClosed ? "Closed" : "Active"}
                </span>
                <Countdown endAt={challenge.endAt} />
              </div>
              <h1 className="font-display font-semibold text-4xl md:text-5xl lg:text-6xl tracking-tight leading-[1.05]">
                {challenge.title}
              </h1>
              <p className="text-lg text-muted-foreground max-w-2xl leading-relaxed">{challenge.prompt}</p>
              <a
                href={challenge.sourceLink.url}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 text-sm font-semibold text-primary hover:underline"
              >
                <ExternalLink className="w-4 h-4" /> Watch the original hack
              </a>

              {/* Inline sponsor brand mention (CTA lives in the persistent Pantry Bar) */}
              {challenge.sponsorName && (
                <div className="inline-flex items-center gap-3 px-4 py-3 rounded-2xl bg-accent/8 border border-accent/30 max-w-xl">
                  <div className="w-9 h-9 rounded-full bg-accent/15 flex items-center justify-center shrink-0">
                    <Sparkles className="w-4 h-4 text-accent" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="font-eyebrow text-[10px] text-foreground/60">Sponsored arena</p>
                    <p className="font-display font-semibold text-base truncate">{challenge.sponsorName}</p>
                  </div>
                </div>
              )}

              {challenge.maxSubmissionsPerUser != null && (
                <p className="text-xs text-muted-foreground inline-flex items-center gap-1.5">
                  <Users className="w-3.5 h-3.5" />
                  Limit: {challenge.maxSubmissionsPerUser} plate{challenge.maxSubmissionsPerUser === 1 ? "" : "s"} per cook.
                </p>
              )}
            </div>

            {/* Stats panel */}
            <div className="lg:bg-secondary/40 lg:p-6 lg:rounded-2xl lg:border lg:border-border space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <div className="font-display font-semibold text-3xl">{challenge.submissionCount}</div>
                  <div className="font-eyebrow text-[10px] text-muted-foreground mt-1">Cooks</div>
                </div>
                <div>
                  <div className="font-display font-semibold text-3xl text-primary">{challenge.voteCount}</div>
                  <div className="font-eyebrow text-[10px] text-muted-foreground mt-1">Votes</div>
                </div>
              </div>
              <SubmitDialog challengeId={id} disabled={isClosed} />
            </div>
          </div>
        </div>
      </section>

      <div className="container mx-auto px-4 py-12 space-y-12">
        {/* DUEL — top 2 head-to-head */}
        {hasDuel && duelA && duelB && (
          <section>
            <div className="flex items-center justify-between mb-6">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-accent/10 flex items-center justify-center">
                  <Swords className="w-5 h-5 text-accent" />
                </div>
                <div>
                  <div className="font-eyebrow text-[11px] text-accent">The Duel</div>
                  <h2 className="font-display font-semibold text-2xl tracking-tight">Top 2 — pick a side</h2>
                </div>
              </div>
            </div>
            <div className="relative grid sm:grid-cols-2 gap-5 max-w-5xl">
              <DuelSide
                s={duelA}
                label="A"
                challengeId={id}
                isOwn={!!myUserId && duelA.userId === myUserId}
                isClosed={isClosed}
                accentClass="bg-primary"
              />
              <DuelSide
                s={duelB}
                label="B"
                challengeId={id}
                isOwn={!!myUserId && duelB.userId === myUserId}
                isClosed={isClosed}
                accentClass="bg-accent"
              />
              {/* VS center badge — desktop only */}
              <div className="hidden sm:flex absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 z-10 pointer-events-none">
                <div className="w-14 h-14 rounded-full bg-foreground text-background font-display font-bold flex items-center justify-center text-base shadow-lg ring-4 ring-background">
                  VS
                </div>
              </div>
            </div>
          </section>
        )}

        {/* PLATES + Top Chef leaderboard */}
        <div className="grid lg:grid-cols-[1fr_320px] gap-10">
          <div>
            <h2 className="font-display font-semibold text-2xl tracking-tight mb-6">
              {hasDuel ? "More plates" : "The plates"}
            </h2>
            {restPlates.length === 0 ? (
              <Card className="p-12 text-center border-dashed">
                <ChefHat className="w-12 h-12 mx-auto text-muted-foreground/40 mb-4" />
                <p className="text-muted-foreground">
                  {hasDuel ? "Just the duel for now — submit yours to crash it." : "No plates yet. Be the first to submit."}
                </p>
              </Card>
            ) : (
              <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-5">
                {restPlates.map((s) => (
                  <PlateCard
                    key={s.id}
                    s={s}
                    challengeId={id}
                    isOwn={!!myUserId && s.userId === myUserId}
                    isClosed={isClosed}
                  />
                ))}
              </div>
            )}
          </div>

          {/* TOP CHEF */}
          <aside className="lg:sticky lg:top-20 lg:self-start">
            <div className="bg-card rounded-2xl border border-border recipe-shadow overflow-hidden">
              <div className="p-5 border-b border-border bg-secondary/40 flex items-center gap-2">
                <Trophy className="w-5 h-5 text-primary" />
                <h3 className="font-display font-semibold text-lg">Top Chef</h3>
              </div>
              <div className="p-3">
                {challenge.leaderboard.length === 0 ? (
                  <p className="text-sm text-muted-foreground p-4">No votes yet.</p>
                ) : (
                  <ol className="space-y-1">
                    {challenge.leaderboard.map((l: LeaderboardEntry) => (
                      <li key={l.submissionId} className="flex items-center gap-3 p-2.5 rounded-xl hover:bg-muted/60 transition-colors">
                        <div className="w-8 flex items-center justify-center font-display font-semibold">
                          {rankIcon(l.rank) ?? <span className="text-muted-foreground">#{l.rank}</span>}
                        </div>
                        <img src={l.mediaUrl} alt="" className="w-12 h-12 rounded-lg object-cover border border-border" />
                        <div className="flex-1 min-w-0">
                          <p className="font-semibold text-sm truncate">{l.displayName}</p>
                          <p className="text-xs text-muted-foreground inline-flex items-center gap-1">
                            <Heart className="w-3 h-3 fill-primary text-primary" /> {l.voteCount}
                          </p>
                        </div>
                      </li>
                    ))}
                  </ol>
                )}
              </div>
            </div>
          </aside>
        </div>
      </div>

      {/* PANTRY BAR — persistent commerce hook for sponsored arenas */}
      {showPantryBar && (
        <div
          className="fixed bottom-0 inset-x-0 z-40 border-t border-border bg-card/95 backdrop-blur recipe-shadow-lg"
          style={{ paddingBottom: "env(safe-area-inset-bottom)" }}
          role="region"
          aria-label="Pantry — sponsored shopping"
        >
          <div className="container mx-auto px-4 py-3 flex items-center gap-3 sm:gap-4">
            <div className="w-10 h-10 rounded-full bg-accent/15 flex items-center justify-center shrink-0">
              <ShoppingBag className="w-5 h-5 text-accent" />
            </div>
            <div className="flex-1 min-w-0">
              <p className="font-eyebrow text-[10px] text-muted-foreground">Pantry · 1-tap shop</p>
              <p className="font-display font-semibold text-base truncate">
                Get ingredients from <span className="text-accent">{challenge.sponsorName}</span>
              </p>
            </div>
            <Button
              asChild
              size="lg"
              className="font-semibold gap-2 rounded-xl bg-accent text-accent-foreground hover:bg-accent/90 shrink-0"
            >
              <a
                href={challenge.sponsorUrl!}
                target="_blank"
                rel="noopener noreferrer sponsored"
                aria-label={`Get ingredients from ${challenge.sponsorName}`}
              >
                <ShoppingBag className="w-4 h-4" /> Get ingredients
              </a>
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
