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
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger, DialogFooter, DialogDescription,
} from "@/components/ui/dialog";
import { Countdown } from "@/components/countdown";
import { useToast } from "@/hooks/use-toast";
import {
  Heart, Trophy, Plus, ExternalLink, ChefHat, Music2, Instagram, Youtube, Globe,
  Crown, Medal, Award, ArrowLeft, Sparkles, ShoppingBag,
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
  if (rank === 1) return <Crown className="w-5 h-5 text-yellow-500" />;
  if (rank === 2) return <Medal className="w-5 h-5 text-slate-400" />;
  if (rank === 3) return <Award className="w-5 h-5 text-orange-700" />;
  return null;
}

function SubmissionCard({
  s, challengeId, isOwn, isClosed,
}: { s: SubmissionWithVotes; challengeId: number; isOwn: boolean; isClosed: boolean }) {
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const vote = useToggleVote({
    mutation: {
      onSuccess: () => {
        queryClient.invalidateQueries({ queryKey: getGetChallengeQueryKey(challengeId) });
        queryClient.invalidateQueries({ queryKey: getListActiveChallengesQueryKey() });
        queryClient.invalidateQueries({ queryKey: getGetUserLeaderboardQueryKey() });
      },
      onError: () => toast({ title: "Vote failed", variant: "destructive" }),
    },
  });

  return (
    <Card className="overflow-hidden border-2 group hover:shadow-lg transition-all">
      <div className="aspect-square bg-muted overflow-hidden">
        <img src={s.mediaUrl} alt={s.caption} className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500" />
      </div>
      <CardContent className="p-4 space-y-3">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0 flex-1">
            <p className="font-bold text-sm truncate">{s.displayName}</p>
            <p className="text-xs text-muted-foreground line-clamp-2 mt-0.5">{s.caption}</p>
          </div>
          {s.cost != null && (
            <Badge variant="outline" className="shrink-0 font-mono">${Number(s.cost).toFixed(2)}</Badge>
          )}
        </div>
        <Button
          onClick={() => vote.mutate({ submissionId: s.id })}
          disabled={vote.isPending || isOwn || isClosed}
          variant={s.hasVoted ? "default" : "outline"}
          className={cn(
            "w-full font-bold gap-2 transition-all",
            s.hasVoted && "bg-primary hover:bg-primary/90",
          )}
          title={isOwn ? "You can't vote on your own plate" : isClosed ? "Battle is over" : ""}
        >
          <Heart className={cn("w-4 h-4 transition-transform", s.hasVoted && "fill-current scale-110")} />
          <span>{s.voteCount}</span>
          <span className="uppercase tracking-wider text-xs">
            {isOwn ? "Your Plate" : s.hasVoted ? "Voted" : "Vote"}
          </span>
        </Button>
      </CardContent>
    </Card>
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
        <Button size="lg" disabled={disabled} className="font-display uppercase tracking-wider font-bold gap-2">
          <Plus className="w-5 h-5" /> Submit Your Plate
        </Button>
      </DialogTrigger>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle className="font-display uppercase tracking-wide">Submit Your Plate</DialogTitle>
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
            <Button type="submit" disabled={create.isPending || !mediaUrl.trim() || !caption.trim()} className="font-bold uppercase tracking-wider">
              {create.isPending ? "Submitting…" : "Submit Plate"}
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
        <h2 className="font-display font-bold text-2xl uppercase tracking-wide mb-2">Challenge not found</h2>
        <p className="text-muted-foreground mb-6">It may have been removed or never existed.</p>
        <Link href="/"><Button>Back to all battles</Button></Link>
      </div>
    );
  }

  const isClosed = challenge.status === "closed";
  const myUserId = me?.id;

  return (
    <div className="min-h-[calc(100dvh-4rem)]">
      {/* HEADER */}
      <section className="bg-gradient-to-br from-primary/10 via-background to-accent/10 border-b border-border">
        <div className="container mx-auto px-4 py-10">
          <Link href="/" className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-primary mb-6">
            <ArrowLeft className="w-4 h-4" /> All battles
          </Link>
          <div className="grid lg:grid-cols-[1fr_auto] gap-8 items-start">
            <div className="space-y-4 min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant="secondary" className="gap-1 uppercase font-bold tracking-wider text-[10px]">
                  {platformIcon(challenge.sourceLink.platform)} {challenge.sourceLink.platform}
                </Badge>
                <Badge variant={isClosed ? "outline" : "default"} className="uppercase font-bold tracking-wider text-[10px]">
                  {challenge.status}
                </Badge>
                <Countdown endAt={challenge.endAt} />
              </div>
              <h1 className="font-display font-bold text-4xl md:text-5xl uppercase tracking-tight leading-[1.05]">
                {challenge.title}
              </h1>
              <p className="text-lg text-muted-foreground max-w-2xl">{challenge.prompt}</p>
              <a
                href={challenge.sourceLink.url}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 text-sm font-bold text-primary hover:underline"
              >
                <ExternalLink className="w-4 h-4" /> Watch the original hack
              </a>
              {challenge.sponsorName && (
                <Card className="border-2 border-accent/40 bg-accent/5 max-w-xl">
                  <CardContent className="p-4 flex items-center gap-4">
                    <div className="w-10 h-10 rounded-full bg-accent/20 flex items-center justify-center shrink-0">
                      <Sparkles className="w-5 h-5 text-accent-foreground" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="text-[10px] font-bold uppercase tracking-widest text-foreground/60">Sponsored Arena</p>
                      <p className="font-display font-bold uppercase tracking-wide truncate">{challenge.sponsorName}</p>
                    </div>
                    {challenge.sponsorUrl && (
                      <a
                        href={challenge.sponsorUrl}
                        target="_blank"
                        rel="noopener noreferrer sponsored"
                        className="shrink-0"
                      >
                        <Button size="sm" className="font-bold uppercase tracking-wider gap-2">
                          <ShoppingBag className="w-4 h-4" /> Get ingredients
                        </Button>
                      </a>
                    )}
                  </CardContent>
                </Card>
              )}
              {challenge.maxSubmissionsPerUser != null && (
                <p className="text-xs text-muted-foreground">
                  Limit: {challenge.maxSubmissionsPerUser} plate{challenge.maxSubmissionsPerUser === 1 ? "" : "s"} per cook.
                </p>
              )}
            </div>
            <div className="flex flex-col gap-3 lg:items-end">
              <SubmitDialog challengeId={id} disabled={isClosed} />
              <div className="flex gap-4 text-sm text-muted-foreground">
                <span><strong className="text-foreground">{challenge.submissionCount}</strong> plates</span>
                <span><strong className="text-foreground">{challenge.voteCount}</strong> votes</span>
              </div>
            </div>
          </div>
        </div>
      </section>

      <div className="container mx-auto px-4 py-12 grid lg:grid-cols-[1fr_320px] gap-10">
        {/* SUBMISSIONS */}
        <div>
          <h2 className="font-display font-bold text-2xl uppercase tracking-wide mb-6">The Plates</h2>
          {challenge.submissions.length === 0 ? (
            <Card className="p-12 text-center border-dashed">
              <ChefHat className="w-12 h-12 mx-auto text-muted-foreground/40 mb-4" />
              <p className="text-muted-foreground">No plates yet. Be the first to submit.</p>
            </Card>
          ) : (
            <div className="grid sm:grid-cols-2 gap-5">
              {challenge.submissions.map((s) => (
                <SubmissionCard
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

        {/* LEADERBOARD */}
        <aside className="lg:sticky lg:top-20 lg:self-start">
          <Card className="border-2">
            <CardContent className="p-5 space-y-4">
              <div className="flex items-center gap-2">
                <Trophy className="w-5 h-5 text-primary" />
                <h3 className="font-display font-bold uppercase tracking-wider">Top 3</h3>
              </div>
              {challenge.leaderboard.length === 0 ? (
                <p className="text-sm text-muted-foreground">No votes yet.</p>
              ) : (
                <ol className="space-y-3">
                  {challenge.leaderboard.map((l: LeaderboardEntry) => (
                    <li key={l.submissionId} className="flex items-center gap-3 p-2 rounded-lg hover:bg-muted/50 transition-colors">
                      <div className="w-8 flex items-center justify-center font-display font-bold text-lg">
                        {rankIcon(l.rank) ?? <span>#{l.rank}</span>}
                      </div>
                      <img src={l.mediaUrl} alt="" className="w-12 h-12 rounded-md object-cover border-2 border-border" />
                      <div className="flex-1 min-w-0">
                        <p className="font-bold text-sm truncate">{l.displayName}</p>
                        <p className="text-xs text-muted-foreground flex items-center gap-1">
                          <Heart className="w-3 h-3 fill-primary text-primary" /> {l.voteCount}
                        </p>
                      </div>
                    </li>
                  ))}
                </ol>
              )}
            </CardContent>
          </Card>
        </aside>
      </div>
    </div>
  );
}
