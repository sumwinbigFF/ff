import { useEffect, useRef, useState } from "react";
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
import { Card } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Progress } from "@/components/ui/progress";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription,
} from "@/components/ui/dialog";
import { useToast } from "@/hooks/use-toast";
import {
  Heart, Trophy, ExternalLink, ChefHat, Music2, Instagram, Youtube, Globe,
  Crown, Medal, Award, ArrowLeft, Sparkles, ShoppingBag, Swords, Users, Lock,
  Gavel, Hand, Scissors, Camera, MessageSquareQuote, Check, Loader2,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { PhaseTimeline, type Phase } from "@/components/phase-timeline";
import { NextActionsCard } from "@/components/next-actions-card";
import { ArenaHeader } from "@/components/arena-header";
import { ArenaConvertWidget } from "@/components/arena-convert-widget";
import { useClaimGate } from "@/components/claim-gate";
import { TeamView } from "@/components/team-view";
import { SurveyCard } from "@/components/survey-card";
import { OfferSlab } from "@/components/offer-slab";
import { useMediaProbe } from "@/lib/media-validation";
import { ExpertBlurbs } from "@/components/expert-blurbs";
import { PlanCookButton } from "@/components/plan-cook-button";
import { BattleHud, BattleRecap, BattleStylePill } from "@/components/battle-mode";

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

/**
 * Re-derive the phase client-side every 30s so a user sitting on the page
 * across a phase boundary (e.g. prep → voting) sees the correct gating without
 * a full refetch. Safe to call with `undefined` so the hook can be lifted
 * above the conditional early-returns.
 */
function useLivePhase(c: {
  startAt: string; prepEndAt: string; voteEndAt: string; endAt: string;
  status: string;
  triRole: { triRoleCompleteAt: string | null };
} | undefined): Phase {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(id);
  }, []);
  if (!c) return "prep";
  // Tri-Role gate: until the third role joins, the lifecycle clock has not
  // started — server returns 'pending' and we mirror that here. The only way
  // out of pending is an /invites/:token/accept that triggers a refetch.
  if (c.triRole.triRoleCompleteAt == null) return "pending";
  if (c.status === "closed") return "closed";
  if (now >= new Date(c.endAt).getTime()) return "closed";
  if (now < new Date(c.prepEndAt).getTime()) return "prep";
  if (now < new Date(c.voteEndAt).getTime()) return "voting";
  return "outcome";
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
      onError: (err: unknown) => {
        const msg =
          (typeof err === "object" && err !== null && "message" in err && typeof err.message === "string")
            ? err.message : "Vote failed";
        toast({ title: msg, variant: "destructive" });
      },
    },
  });
}

/** Side of the head-to-head Duel. Large-touch vote button, image-first. */
function DuelSide({
  s, label, challengeId, isOwn, canVote, accentClass,
}: {
  s: SubmissionWithVotes;
  label: "A" | "B";
  challengeId: number;
  isOwn: boolean;
  canVote: boolean;
  accentClass: string;
}) {
  const vote = useVote(challengeId);
  const requireClaim = useClaimGate();
  const disabled = vote.isPending || isOwn || !canVote;
  return (
    <div className="flex flex-col bg-card rounded-2xl border border-border overflow-hidden recipe-shadow">
      <div className="relative aspect-square overflow-hidden bg-muted">
        {s.mediaUrl ? (
          <img src={s.mediaUrl} alt={s.caption} className="w-full h-full object-cover" />
        ) : (
          <div className="w-full h-full flex flex-col items-center justify-center gap-2 bg-secondary/40 text-muted-foreground p-4 text-center">
            <Gavel className="w-10 h-10 text-accent" />
            <p className="font-eyebrow text-[10px]">Judge Verdict</p>
            {s.expertBlurb && <p className="text-sm font-display font-semibold leading-snug">"{s.expertBlurb}"</p>}
          </div>
        )}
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
          onClick={() => requireClaim(() => vote.mutate({ submissionId: s.id }))}
          disabled={disabled}
          variant={s.hasVoted ? "default" : "outline"}
          size="lg"
          className={cn(
            "w-full font-bold gap-2 h-12 rounded-xl text-base",
            s.hasVoted && "bg-primary hover:bg-primary/90",
          )}
          title={isOwn ? "You can't vote on your own plate" : !canVote ? "Voting isn't open in this phase" : ""}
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
  s, challengeId, isOwn, canVote,
}: { s: SubmissionWithVotes; challengeId: number; isOwn: boolean; canVote: boolean }) {
  const vote = useVote(challengeId);
  const requireClaim = useClaimGate();
  return (
    <article className="overflow-hidden bg-card rounded-2xl border border-border group recipe-shadow">
      <div className="aspect-square overflow-hidden bg-muted">
        {s.mediaUrl ? (
          <img src={s.mediaUrl} alt={s.caption} className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500" />
        ) : (
          <div className="w-full h-full flex flex-col items-center justify-center gap-2 bg-secondary/40 text-muted-foreground p-4 text-center">
            <Gavel className="w-10 h-10 text-accent" />
            <p className="font-eyebrow text-[10px]">Judge Verdict</p>
            {s.expertBlurb && <p className="text-sm font-display font-semibold leading-snug">"{s.expertBlurb}"</p>}
          </div>
        )}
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
          onClick={() => requireClaim(() => vote.mutate({ submissionId: s.id }))}
          disabled={vote.isPending || isOwn || !canVote}
          variant={s.hasVoted ? "default" : "outline"}
          className={cn("w-full font-semibold gap-2 rounded-xl", s.hasVoted && "bg-primary hover:bg-primary/90")}
          title={isOwn ? "You can't vote on your own plate" : !canVote ? "Voting isn't open in this phase" : ""}
        >
          <Heart className={cn("w-4 h-4", s.hasVoted && "fill-current")} />
          <span>{s.voteCount}</span>
          <span>{isOwn ? "Your plate" : s.hasVoted ? "Voted" : "Vote"}</span>
        </Button>
      </div>
    </article>
  );
}

/**
 * SubmitDialog — controlled, role-aware (PDF "Scoring & Submission Engine").
 *
 * COOK MODE (founder + partner):
 *   - Photo URL required, plus the Creation Assistant checklist
 *     (hands + 3 process cuts, final result) and an optional 7-word
 *     Expert Blurb. Each ticked box fills the Submission Quality bar
 *     and converts directly to scoring (50 base / +25 blurb / +25 cuts).
 *
 * JUDGE MODE (judge_a + judge_b):
 *   - Verdict-first. Photo is optional, the 7-word Expert Blurb is the
 *     primary artifact (and unlocks the vote gate for the team they
 *     judge).
 */
function SubmitDialog({
  challengeId, open, onOpenChange, isJudge,
}: {
  challengeId: number;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  isJudge: boolean;
}) {
  const [mediaUrl, setMediaUrl] = useState("");
  const [caption, setCaption] = useState("");
  const [cost, setCost] = useState("");
  const [ingredients, setIngredients] = useState("");
  const [hasProcessCuts, setHasProcessCuts] = useState(false);
  const [hasFinalResult, setHasFinalResult] = useState(false);
  const [expertBlurb, setExpertBlurb] = useState("");
  const queryClient = useQueryClient();
  const { toast } = useToast();

  const requireClaim = useClaimGate();

  function reset() {
    setMediaUrl(""); setCaption(""); setCost(""); setIngredients("");
    setHasProcessCuts(false); setHasFinalResult(false); setExpertBlurb("");
  }

  const create = useCreateSubmission({
    mutation: {
      onSuccess: () => {
        queryClient.invalidateQueries({ queryKey: getGetChallengeQueryKey(challengeId) });
        toast({
          title: isJudge ? "Verdict in" : "Plate submitted",
          description: isJudge ? "Your judgment is recorded." : "Good luck out there.",
        });
        onOpenChange(false);
        reset();
      },
      onError: (err: unknown) => {
        const msg =
          (typeof err === "object" && err !== null && "message" in err && typeof err.message === "string")
            ? err.message : "Submission failed";
        toast({ title: msg, variant: "destructive" });
      },
    },
  });

  // 7-word cap on the Expert Blurb (PDF §1).
  const blurbWordCount = expertBlurb.trim() ? expertBlurb.trim().split(/\s+/).filter(Boolean).length : 0;
  const blurbValid = blurbWordCount >= 1 && blurbWordCount <= 7;
  const blurbOver = blurbWordCount > 7;

  // Submission Quality (0–100) mirrors the server scoring formula exactly
  // so the user sees the score they'll bank in real time.
  const quality =
    50 +
    (blurbValid ? 25 : 0) +
    (hasProcessCuts && hasFinalResult ? 25 : 0);

  // Probe the pasted media URL for size + (if video) duration. Soft-warn
  // status still allows submit (CORS often hides headers); hard "error"
  // blocks because we *did* read the metadata and it failed the cap.
  // We do NOT block on "checking" — the probe has its own 6 s timeout, so
  // a slow/hanging host shouldn't be able to deadlock the submit button.
  const mediaProbe = useMediaProbe(mediaUrl);
  const mediaBlocked = mediaProbe.status === "error";

  // Cooks must include a photo + caption. Judges need *something* (caption
  // and/or blurb) but no photo required.
  const canSubmit = (isJudge
    ? caption.trim().length > 0 && (mediaUrl.trim().length > 0 || expertBlurb.trim().length > 0) && !blurbOver
    : mediaUrl.trim().length > 0 && caption.trim().length > 0 && !blurbOver)
    && !mediaBlocked;

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!canSubmit) return;
    requireClaim(() =>
      create.mutate({
        challengeId,
        data: {
          mediaUrl: mediaUrl.trim() || null,
          caption: caption.trim(),
          cost: cost ? Number(cost) : undefined,
          ingredients: ingredients.trim() || undefined,
          hasProcessCuts,
          hasFinalResult,
          expertBlurb: expertBlurb.trim() || null,
        },
      }),
    );
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        className={cn(
          "p-0 gap-0 overflow-hidden",
          // Mobile-first: bottom-sheet pattern (one-handed thumb reach).
          // The form scrolls inside the body section; the footer is fixed.
          "max-w-full sm:max-w-lg",
          "h-[92dvh] sm:h-auto sm:max-h-[90vh]",
          "rounded-t-3xl sm:rounded-2xl rounded-b-none sm:rounded-b-2xl",
          "fixed bottom-0 left-0 right-0 translate-y-0 translate-x-0 top-auto",
          "sm:fixed sm:left-[50%] sm:top-[50%] sm:bottom-auto sm:right-auto sm:translate-x-[-50%] sm:translate-y-[-50%]",
          // Neutralize base DialogContent's center-zoom animation on mobile,
          // run pure bottom-sheet slide; restore center motion on sm+.
          "max-sm:!zoom-in-100 max-sm:!zoom-out-100 max-sm:data-[state=open]:!slide-in-from-left-0 max-sm:data-[state=open]:!slide-in-from-top-0 max-sm:data-[state=closed]:!slide-out-to-left-0 max-sm:data-[state=closed]:!slide-out-to-top-0",
          "max-sm:data-[state=open]:!slide-in-from-bottom max-sm:data-[state=closed]:!slide-out-to-bottom",
          "flex flex-col",
        )}
      >
        {/* Mobile drag-handle affordance (purely visual). */}
        <div className="sm:hidden mx-auto mt-2 h-1.5 w-12 rounded-full bg-muted-foreground/20" aria-hidden="true" />
        <DialogHeader className="px-5 sm:px-6 pt-3 sm:pt-6 pb-2 text-left">
          <DialogTitle className="font-display flex items-center gap-2 text-xl">
            {isJudge ? <><Gavel className="w-5 h-5 text-accent" /> Submit your verdict</> : "Submit your plate"}
          </DialogTitle>
          <DialogDescription>
            {isJudge
              ? "Judge the opposing team's plate. A 7-word verdict unlocks voting."
              : "No production value needed — just hands, process cuts, and final result."}
          </DialogDescription>
        </DialogHeader>

        <form
          onSubmit={handleSubmit}
          className="flex-1 flex flex-col min-h-0"
        >
          <div className="flex-1 min-h-0 overflow-y-auto px-5 sm:px-6 pb-4 space-y-5">
          {/* "How Scoring Works" — full transparency per PDF#1 §3 (scoring
              for hands/process cuts + 7-word Expert Blurb). Each line shows
              its weight and lights up live as the user fills it in, so
              there's zero mystery about how the 100-pt score is built. */}
          <div className="rounded-xl border border-border bg-secondary/30 p-4 space-y-3">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <Trophy className="w-3.5 h-3.5 text-primary" />
                <span className="font-eyebrow text-[10px] text-muted-foreground">How Scoring Works</span>
              </div>
              <span className="font-mono font-semibold tabular-nums text-primary">{quality} / 100</span>
            </div>
            <Progress value={quality} className="h-2" />
            <ul className="space-y-1.5 pt-1">
              {[
                { label: "Submitted", weight: 50, met: true, hint: "Auto-credited the moment you submit." },
                { label: "Expert Blurb (7 words)", weight: 25, met: blurbValid, hint: blurbOver ? "Trim to 7 words to claim this." : "1–7 words unlocks the bonus." },
                { label: "Process cuts + Final result", weight: 25, met: !isJudge && hasProcessCuts && hasFinalResult, hint: isJudge ? "Cooks-only bonus." : "Check both boxes below." },
              ].map((row) => (
                <li key={row.label} className="flex items-center gap-2.5 text-[11px]">
                  <span
                    className={cn(
                      "w-4 h-4 rounded-full flex items-center justify-center shrink-0 border",
                      row.met
                        ? "bg-primary/15 border-primary/40 text-primary"
                        : "bg-muted border-border text-muted-foreground/60",
                    )}
                  >
                    {row.met ? <Check className="w-2.5 h-2.5" /> : <span className="w-1.5 h-1.5 rounded-full bg-muted-foreground/40" />}
                  </span>
                  <span className={cn("flex-1 leading-tight", row.met ? "text-foreground" : "text-muted-foreground")}>
                    {row.label}
                  </span>
                  <span className={cn("font-mono tabular-nums", row.met ? "text-primary font-semibold" : "text-muted-foreground")}>
                    +{row.weight}
                  </span>
                </li>
              ))}
            </ul>
          </div>

          <div className="space-y-2">
            <Label htmlFor="mediaUrl">
              {isJudge ? "Photo or video URL (optional)" : <>Photo or video URL <span className="text-destructive">*</span></>}
            </Label>
            <Input
              id="mediaUrl" type="url" required={!isJudge}
              placeholder={isJudge ? "Optional — screenshot or clip of the dish you judged" : "https://…"}
              value={mediaUrl} onChange={(e) => setMediaUrl(e.target.value)}
              className={cn(mediaProbe.status === "error" && "border-destructive")}
              aria-invalid={mediaProbe.status === "error"}
              aria-describedby="mediaUrl-status"
            />
            {mediaProbe.status !== "idle" && (
              <p
                id="mediaUrl-status"
                className={cn(
                  "text-[11px] flex items-center gap-1.5 leading-tight",
                  mediaProbe.status === "error" && "text-destructive font-semibold",
                  mediaProbe.status === "warn" && "text-amber-600 dark:text-amber-400",
                  mediaProbe.status === "ok" && "text-primary",
                  mediaProbe.status === "checking" && "text-muted-foreground",
                )}
              >
                {mediaProbe.status === "checking" && <Loader2 className="w-3 h-3 animate-spin" />}
                {mediaProbe.status === "ok" && <Check className="w-3 h-3" />}
                {mediaProbe.message}
              </p>
            )}
            <p className="text-[11px] text-muted-foreground">
              Max 100 MB / 60 s for video, 25 MB for photos. Paste a public link from Imgur, Discord, Drive, etc.
            </p>
          </div>

          <div className="space-y-2">
            <Label htmlFor="caption">
              {isJudge ? "Verdict notes" : "Caption"} <span className="text-destructive">*</span>
            </Label>
            <Textarea
              id="caption" required rows={3}
              placeholder={isJudge ? "What worked, what didn't, and why?" : "What did you make? Any twists?"}
              value={caption} onChange={(e) => setCaption(e.target.value)}
            />
          </div>

          {/* Creation Assistant checklist (PDF §4) — cooks only */}
          {!isJudge && (
            <div className="rounded-xl border border-border p-4 space-y-3">
              <p className="font-eyebrow text-[10px] text-muted-foreground">Creation Assistant</p>
              <label className="flex items-start gap-3 cursor-pointer">
                <Checkbox
                  id="cuts" checked={hasProcessCuts}
                  onCheckedChange={(v) => setHasProcessCuts(v === true)}
                />
                <div className="flex-1 -mt-0.5">
                  <div className="flex items-center gap-2 text-sm font-semibold">
                    <Scissors className="w-3.5 h-3.5 text-muted-foreground" /> Showed hands + 3 process cuts
                  </div>
                  <p className="text-[11px] text-muted-foreground">Quick prep / cooking / plating cuts.</p>
                </div>
              </label>
              <label className="flex items-start gap-3 cursor-pointer">
                <Checkbox
                  id="final" checked={hasFinalResult}
                  onCheckedChange={(v) => setHasFinalResult(v === true)}
                />
                <div className="flex-1 -mt-0.5">
                  <div className="flex items-center gap-2 text-sm font-semibold">
                    <Camera className="w-3.5 h-3.5 text-muted-foreground" /> Showed the final plated result
                  </div>
                  <p className="text-[11px] text-muted-foreground">A clear shot of the finished dish.</p>
                </div>
              </label>
              <p className="text-[11px] text-muted-foreground pt-1">
                Both checked → <span className="font-semibold text-foreground">+25 Creation Bonus</span>.
              </p>
            </div>
          )}

          {/* Expert Blurb — required-ish for judges, optional bonus for cooks */}
          <div className="space-y-2">
            <Label htmlFor="blurb" className="flex items-center gap-2">
              <MessageSquareQuote className="w-3.5 h-3.5 text-muted-foreground" />
              {isJudge ? "Verdict blurb (7 words)" : "Expert Blurb (7 words)"}
              {!isJudge && <span className="text-[10px] font-normal text-muted-foreground">— optional, +25 pts</span>}
            </Label>
            <Input
              id="blurb"
              placeholder={isJudge ? "e.g. Bold flavor, sloppy plating, still wins." : "e.g. Crispy outside, juicy inside, perfect bite."}
              value={expertBlurb}
              onChange={(e) => setExpertBlurb(e.target.value)}
              className={cn(blurbOver && "border-destructive")}
            />
            <div className="flex items-center justify-between text-[11px]">
              <span className={cn(
                "text-muted-foreground",
                blurbOver && "text-destructive font-semibold",
                blurbValid && "text-primary",
              )}>
                {blurbWordCount} / 7 words
              </span>
              {blurbOver && <span className="text-destructive">Trim it — over the 7-word cap.</span>}
            </div>
          </div>

          {!isJudge && (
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
          )}

          </div>
          {/* Sticky footer — thumb-reachable on mobile, full-width CTA. */}
          <div className="border-t border-border bg-background/95 backdrop-blur px-5 sm:px-6 py-3 pb-[max(env(safe-area-inset-bottom),0.75rem)]">
            <Button
              type="submit"
              disabled={create.isPending || !canSubmit}
              className="w-full h-12 font-semibold rounded-xl gap-2"
              data-testid="button-submit-plate"
            >
              {create.isPending
                ? "Submitting…"
                : isJudge
                  ? <><Gavel className="w-4 h-4" /> Lock in verdict ({quality} pts)</>
                  : <><Hand className="w-4 h-4" /> Submit plate ({quality} pts)</>}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export default function ChallengeDetail() {
  const [, params] = useRoute("/challenges/:id");
  const id = params ? Number(params.id) : NaN;
  const { data: challenge, isLoading, error } = useGetChallenge(
    Number.isFinite(id) ? id : 0,
    undefined,
    {
      query: {
        enabled: Number.isFinite(id) && id > 0,
        queryKey: getGetChallengeQueryKey(id),
        // PDF#4 §2 — live polling while the Arena is in motion. We
        // re-derive phase client-side, but keep the server data fresh
        // so vote counts, blurbs, and entry velocity update without a
        // user refresh. Disabled (false) when the data is missing or
        // the Arena has closed — no need to keep hitting the server.
        refetchInterval: (q) => {
          const data = q.state.data;
          if (!data) return false;
          if (data.status === "closed") return false;
          return 5000;
        },
      },
    },
  );
  const { data: me } = useGetMe();
  const { toast } = useToast();
  const [submitOpen, setSubmitOpen] = useState(false);
  const duelRef = useRef<HTMLDivElement>(null);

  // Hooks must be called unconditionally — derive live phase up here, before
  // any early returns. `useLivePhase` accepts undefined safely.
  const livePhase = useLivePhase(
    challenge
      ? {
          startAt: String(challenge.startAt),
          prepEndAt: String(challenge.prepEndAt),
          voteEndAt: String(challenge.voteEndAt),
          endAt: String(challenge.endAt),
          status: challenge.status,
          triRole: {
            triRoleCompleteAt: challenge.triRole.triRoleCompleteAt
              ? String(challenge.triRole.triRoleCompleteAt)
              : null,
          },
        }
      : undefined,
  );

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

  // PDF "Scoring & Submission Engine" §3 — voting unlocks ONLY when the
  // phase is "voting" AND every filled role-slot has submitted. Server is
  // authoritative; we mirror the same rule here so the UI never lights up
  // a button that the API would reject.
  const submissionStatus = challenge.submissionStatus;
  const canVote = livePhase === "voting" && submissionStatus.allSubmitted;
  const myUserId = me?.id;
  const isJudgeRole = challenge.triRole.isJudge || challenge.triRole.isJudgeB;
  const ROLE_LABEL_FULL: Record<"founder" | "partner" | "judge" | "judge_b", string> = {
    founder: "Founder",
    partner: "Competitor",
    judge: "Judge A",
    judge_b: "Judge B",
  };
  const missingRoleLabel =
    submissionStatus.missingRoles.map((r) => ROLE_LABEL_FULL[r]).join(", ");

  // Use the server's authoritative leaderboard ranking so the Duel and the
  // "Top Chef" panel never disagree on tie-breaks.
  const submissionsById = new Map(challenge.submissions.map((s) => [s.id, s]));
  const rankedIds = challenge.leaderboard.map((l) => l.submissionId);
  const rankedSubs: SubmissionWithVotes[] = rankedIds
    .map((sid) => submissionsById.get(sid))
    .filter((s): s is SubmissionWithVotes => !!s);
  const seen = new Set(rankedIds);
  for (const s of challenge.submissions) {
    if (!seen.has(s.id)) rankedSubs.push(s);
  }
  const hasDuel = rankedSubs.length >= 2;
  const duelA = hasDuel ? rankedSubs[0] : null;
  const duelB = hasDuel ? rankedSubs[1] : null;
  const restPlates = hasDuel ? rankedSubs.slice(2) : rankedSubs;

  const winner =
    (livePhase === "outcome" || livePhase === "closed") && challenge.leaderboard[0]
      ? challenge.leaderboard[0]
      : null;

  const showPantryBar = !!(challenge.sponsorUrl && challenge.sponsorName);

  const handleCookCompete = () => {
    if (livePhase === "prep") {
      setSubmitOpen(true);
    } else {
      toast({
        title: isJudgeRole ? "Judging is closed" : "Cooking is closed",
        description:
          livePhase === "pending" ? "Lock in the Competitor and both Judges before submissions open."
          : livePhase === "voting" ? "This arena is in the Voting phase."
          : livePhase === "outcome" ? "This arena is in the Outcome phase."
          : "This arena has closed.",
      });
    }
  };

  const handleScrollToVote = () => {
    duelRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  // For private feuds, share the invite-token URL (so non-founders can unlock
  // the cookie); for public feuds, share the canonical challenge URL.
  // Server only sets `inviteToken` for the founder, so this is naturally null
  // for everyone else.
  const inviteUrl =
    challenge.visibility === "private" && challenge.inviteToken && typeof window !== "undefined"
      ? `${window.location.origin}${import.meta.env.BASE_URL}invite/${challenge.inviteToken}`
      : null;
  // Trust the server-computed flags — never compare user IDs on the client
  // (the `me` query and the `challenge` query can race or use stale data).
  const isFounder = challenge.triRole.isFounder;

  const handleShare = async () => {
    const url =
      inviteUrl ?? (typeof window !== "undefined" ? window.location.href : "");
    const description = inviteUrl
      ? "Anyone with this link can join your private feud."
      : "Send it to your kitchen crew.";
    try {
      if (typeof navigator !== "undefined" && navigator.share) {
        await navigator.share({ title: challenge.title, url });
        return;
      }
      if (typeof navigator !== "undefined" && navigator.clipboard) {
        await navigator.clipboard.writeText(url);
        toast({ title: "Invite link copied", description });
        return;
      }
    } catch {
      // user cancelled share — silent
      return;
    }
    toast({ title: "Copy this link", description: url });
  };

  const handleCopyInvite = async () => {
    if (!inviteUrl) return;
    try {
      if (typeof navigator !== "undefined" && navigator.clipboard) {
        await navigator.clipboard.writeText(inviteUrl);
        toast({ title: "Invite link copied", description: "Anyone with this link can join." });
        return;
      }
    } catch {
      // ignore
    }
    toast({ title: "Copy this link", description: inviteUrl });
  };

  return (
    <div className={cn("min-h-[calc(100dvh-4rem)] bg-background", showPantryBar && "pb-24")}>
      {/* PDF#6 — Unified Integration Hub header strip. Renders on every Arena. */}
      <ArenaHeader phase={livePhase} />
      <ArenaConvertWidget />

      {/* OUTCOME WINNER BANNER */}
      {winner && (
        <div className="bg-gradient-to-r from-amber-500/15 via-amber-500/5 to-transparent border-b border-amber-500/30">
          <div className="container mx-auto px-4 py-4 flex items-center gap-4">
            <div className="w-12 h-12 rounded-full bg-amber-500/20 flex items-center justify-center shrink-0">
              <Crown className="w-6 h-6 text-amber-600" />
            </div>
            <div className="flex-1 min-w-0">
              <p className="font-eyebrow text-[10px] text-amber-700">
                {livePhase === "closed" ? "Arena closed · winner" : "Outcome phase · current leader"}
              </p>
              <p className="font-display font-semibold text-base sm:text-lg truncate">
                {winner.displayName} leads with {winner.voteCount} vote{winner.voteCount === 1 ? "" : "s"}
              </p>
            </div>
            {winner.mediaUrl ? (
              <img src={winner.mediaUrl} alt="" className="w-12 h-12 rounded-lg object-cover hidden sm:block border border-amber-500/30" />
            ) : (
              <div className="w-12 h-12 rounded-lg hidden sm:flex items-center justify-center bg-amber-500/20 border border-amber-500/30">
                <Gavel className="w-5 h-5 text-amber-700" />
              </div>
            )}
          </div>
        </div>
      )}

      {/* HEADER — Recipe-card style */}
      <section className="bg-card border-b border-border">
        <div className="container mx-auto px-4 py-10">
          <Link href="/" className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-primary mb-6 font-medium">
            <ArrowLeft className="w-4 h-4" /> All battles
          </Link>
          <div className="grid lg:grid-cols-[1fr_360px] gap-10 items-start">
            <div className="space-y-5 min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-secondary text-secondary-foreground font-eyebrow text-[10px]">
                  {platformIcon(challenge.sourceLink.platform)} {challenge.sourceLink.platform}
                </span>
                <PhaseBadge phase={livePhase} />
                <BattleStylePill style={challenge.battleStyle} />
                {challenge.visibility === "private" && (
                  <span
                    data-testid="badge-private"
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-foreground/85 text-background font-eyebrow text-[10px]"
                  >
                    <Lock className="w-3 h-3" /> Private
                  </span>
                )}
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

              {/* Inline sponsor brand mention (CTA lives in Pantry Bar + Get Ingredients tile) */}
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

              {/* Founder-only one-tap "share invite token" for private feuds.
                  Per-role share buttons live in the Team View below. */}
              {isFounder && inviteUrl && (
                <div
                  data-testid="banner-invite"
                  className="rounded-2xl border border-foreground/15 bg-foreground/[0.03] p-4 max-w-xl space-y-3"
                >
                  <div className="flex items-start gap-3">
                    <div className="w-9 h-9 rounded-full bg-foreground/10 flex items-center justify-center shrink-0">
                      <Lock className="w-4 h-4 text-foreground" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="font-eyebrow text-[10px] text-foreground/60">Your private feud</p>
                      <p className="font-display font-semibold text-base">General invite link</p>
                      <p className="text-xs text-muted-foreground mt-0.5">
                        Use this link for anyone outside the Tri-Role. They&rsquo;ll be able to view and vote.
                      </p>
                    </div>
                  </div>
                  <div className="flex gap-2">
                    <Input
                      readOnly
                      value={inviteUrl}
                      onFocus={(e) => e.currentTarget.select()}
                      className="font-mono text-xs bg-card"
                      data-testid="input-invite-url"
                    />
                    <Button
                      type="button"
                      onClick={handleCopyInvite}
                      variant="outline"
                      className="shrink-0 rounded-xl font-semibold"
                      data-testid="button-copy-invite"
                    >
                      Copy
                    </Button>
                  </div>
                </div>
              )}
            </div>

            {/* Right column: phase timeline + 3 curated next steps */}
            <div className="space-y-4">
              <div className="bg-secondary/40 rounded-2xl border border-border p-5">
                <PhaseTimeline
                  startAt={String(challenge.startAt)}
                  prepEndAt={String(challenge.prepEndAt)}
                  voteEndAt={String(challenge.voteEndAt)}
                  endAt={String(challenge.endAt)}
                  phase={livePhase}
                />
                <div className="grid grid-cols-2 gap-4 pt-4 mt-4 border-t border-border/60">
                  <div>
                    <div className="font-display font-semibold text-2xl" data-testid="cook-count">
                      {challenge.submissionCount}
                      <span className="text-sm text-muted-foreground font-normal"> / 99</span>
                    </div>
                    <div className="font-eyebrow text-[10px] text-muted-foreground mt-0.5">
                      Cooks {challenge.submissionCount >= 99 ? "— Arena full" : "in Global Arena"}
                    </div>
                  </div>
                  <div>
                    <div className="font-display font-semibold text-2xl text-primary">{challenge.voteCount}</div>
                    <div className="font-eyebrow text-[10px] text-muted-foreground mt-0.5">Votes</div>
                  </div>
                </div>
              </div>
              <NextActionsCard
                phase={livePhase}
                sponsorName={challenge.sponsorName}
                sponsorUrl={challenge.sponsorUrl}
                challengeTitle={challenge.title}
                challengeId={challenge.id}
                triRole={challenge.triRole}
                inviteToken={challenge.inviteToken}
                onCookCompete={handleCookCompete}
                onShare={handleShare}
                onScrollToVote={handleScrollToVote}
              />
            </div>
          </div>
        </div>
      </section>

      <div className="container mx-auto px-4 py-12 space-y-12" ref={duelRef}>
        {/* Battle Mode §2.3 — Recap card sits at the very top of the
            outcome/closed phase so the headline is the FIRST thing readers
            see when they scroll into the conclusion. */}
        {(livePhase === "outcome" || livePhase === "closed") && (
          <BattleRecap
            triRole={challenge.triRole}
            submissions={challenge.submissions}
            battleStyle={challenge.battleStyle}
            challengeTitle={challenge.title}
          />
        )}

        {/* Battle Mode §2.2 — Live HUD. Renders only once voting actually
            opens (Tri-Role complete + plates submitted) so it doesn't
            mislead during prep. Carries through outcome as the "final tally"
            view, then disappears in closed once Recap above subsumes it. */}
        {livePhase === "voting" && (
          <BattleHud
            triRole={challenge.triRole}
            submissions={challenge.submissions}
            battleStyle={challenge.battleStyle}
            phase={livePhase}
          />
        )}

        {/* TEAM VIEW — Tri-Role recruitment / status. Always rendered, but
            stands alone when the Arena is still pending (clock hasn't started). */}
        <TeamView
          triRole={challenge.triRole}
          inviteToken={challenge.inviteToken}
          arenaTitle={challenge.title}
        />

        {/* PDF#2 spec §2+§5: post-Arena survey for the +50 Architect bonus.
            Server gates by phase + participant; mirror the same gate here so
            the form only renders for the people who can act on it. */}
        {(livePhase === "outcome" || livePhase === "closed") &&
          (challenge.triRole.isFounder || challenge.triRole.isPartner || challenge.triRole.isJudge) && (
            <SurveyCard challengeId={id} />
          )}

        {/* PDF#3 §4 — Offer Slab. The founder's Hosted Menu rides on every
            Arena they architect, turning each viewer into a potential
            customer. Read-only for non-founders; the slab itself returns
            null when there are no offers and the requester isn't editing. */}
        {challenge.triRole.founderId && (
          <OfferSlab
            architectUserId={challenge.triRole.founderId}
            // UI parity with server policy: only the founder AND only when
            // they've reached Master Architect tier may edit the slab.
            // Non-master founders see the public read-only view (which
            // returns null when empty), so the dead "Add offer" surface
            // never appears.
            editable={isFounder && !!me?.masterArchitect}
          />
        )}

        {/* The duel/plates/leaderboard surfaces only make sense once the
            Arena is activated — hide them while pending. */}
        {livePhase !== "pending" && (
          <>
        {/* PDF#5 §1 — "Plan this cook" CTA. Bridges discovery → action
            without ever leaving the arena. We render a single button
            that opens an inline vibe report; nothing else changes on
            the page so this stays minimal. */}
        {livePhase !== "closed" && (
          <div className="flex items-center justify-end -mt-2">
            <PlanCookButton challengeId={id} />
          </div>
        )}

        {/* PDF#4 §2 — Expert Blurbs ("Community Wisdom"). Mounted once
            cooking opens so the audience can react in 7-word hot-takes
            even before plates land. */}
        <ExpertBlurbs challengeId={id} />

        {/* DUEL — top 2 head-to-head */}
        {hasDuel && duelA && duelB && (
          <section>
            <div className="flex items-center justify-between mb-6 gap-4 flex-wrap">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-accent/10 flex items-center justify-center">
                  <Swords className="w-5 h-5 text-accent" />
                </div>
                <div>
                  <div className="font-eyebrow text-[11px] text-accent">The Duel</div>
                  <h2 className="font-display font-semibold text-2xl tracking-tight">Top 2 — pick a side</h2>
                </div>
              </div>
              {!canVote && (
                <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-muted text-muted-foreground text-[11px] font-eyebrow">
                  <Lock className="w-3 h-3" />
                  {livePhase !== "voting"
                    ? "Voting locked in this phase"
                    : `Voting locked — awaiting ${missingRoleLabel || "all 4 nodes"}`}
                </span>
              )}
            </div>
            {livePhase === "voting" && !submissionStatus.allSubmitted && (
              <div className="mb-5 rounded-2xl border border-amber-500/40 bg-amber-500/10 p-4 flex items-start gap-3">
                <Lock className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" />
                <div className="flex-1 text-sm">
                  <p className="font-semibold text-amber-900">
                    Voting locked — {submissionStatus.submittedCount}/{submissionStatus.requiredCount} nodes have submitted.
                  </p>
                  <p className="text-amber-800/90 text-[13px] mt-0.5">
                    Per the PDF, voting opens once all 4 nodes (Founder + Competitor + both Judges) submit.
                    Still waiting on <span className="font-semibold">{missingRoleLabel}</span>.
                  </p>
                </div>
              </div>
            )}
            <div className="relative grid sm:grid-cols-2 gap-5 max-w-5xl">
              <DuelSide
                s={duelA} label="A" challengeId={id}
                isOwn={!!myUserId && duelA.userId === myUserId}
                canVote={canVote}
                accentClass="bg-primary"
              />
              <DuelSide
                s={duelB} label="B" challengeId={id}
                isOwn={!!myUserId && duelB.userId === myUserId}
                canVote={canVote}
                accentClass="bg-accent"
              />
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
                    key={s.id} s={s} challengeId={id}
                    isOwn={!!myUserId && s.userId === myUserId}
                    canVote={canVote}
                  />
                ))}
              </div>
            )}
          </div>

          {/* TOP CHEF — only meaningful once submissions exist */}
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
                        {l.mediaUrl ? (
                          <img src={l.mediaUrl} alt="" className="w-12 h-12 rounded-lg object-cover border border-border" />
                        ) : (
                          <div className="w-12 h-12 rounded-lg flex items-center justify-center bg-secondary border border-border">
                            <Gavel className="w-5 h-5 text-accent" />
                          </div>
                        )}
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
          </>
        )}
      </div>

      <SubmitDialog
        challengeId={id}
        open={submitOpen}
        onOpenChange={setSubmitOpen}
        isJudge={isJudgeRole}
      />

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

function PhaseBadge({ phase }: { phase: Phase }) {
  const cfg =
    phase === "pending" ? { label: "Awaiting Tri-Role", cls: "bg-foreground/10 text-foreground/80" }
    : phase === "prep" ? { label: "Prep & Cook", cls: "bg-primary/10 text-primary" }
    : phase === "voting" ? { label: "Voting open", cls: "bg-accent/15 text-accent" }
    : phase === "outcome" ? { label: "Outcome", cls: "bg-amber-500/15 text-amber-700" }
    : { label: "Closed", cls: "bg-muted text-muted-foreground" };
  return (
    <span className={cn("inline-flex items-center px-2.5 py-1 rounded-full font-eyebrow text-[10px]", cfg.cls)}>
      {cfg.label}
    </span>
  );
}
