import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import {
  useGetArenaSurvey,
  useSubmitArenaSurvey,
  getGetArenaSurveyQueryKey,
  getGetMeQueryKey,
} from "@workspace/api-client-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/hooks/use-toast";
import { ClipboardCheck, Sparkles, Star } from "lucide-react";
import { cn } from "@/lib/utils";
import { useClaimGate } from "@/components/claim-gate";

// PDF#2 spec §2 + §5: post-Arena survey + +50 Architect bonus. Only rendered
// for Tri-Role participants (founder/partner/judge) once the Arena reaches
// the outcome or closed phase. Server enforces the same gate.
export function SurveyCard({ challengeId }: { challengeId: number }) {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const requireClaim = useClaimGate();
  const { data: state } = useGetArenaSurvey(challengeId);
  const [q1, setQ1] = useState("");
  const [rating, setRating] = useState<number | null>(null);
  const [q3, setQ3] = useState("");
  const [justAwarded, setJustAwarded] = useState(false);

  const submit = useSubmitArenaSurvey({
    mutation: {
      onSuccess: (resp) => {
        if (resp.awarded) setJustAwarded(true);
        queryClient.invalidateQueries({ queryKey: getGetArenaSurveyQueryKey(challengeId) });
        queryClient.invalidateQueries({ queryKey: getGetMeQueryKey() });
        toast({
          title: resp.awarded ? "+50 points claimed" : "Survey already submitted",
          description: resp.awarded
            ? "Thanks Architect — your feedback shapes the next Arena."
            : "Your feedback was already recorded.",
        });
      },
      onError: () => {
        toast({
          title: "Could not submit survey",
          description: "Please try again in a moment.",
          variant: "destructive",
        });
      },
    },
  });

  // Already-submitted state — show a calm receipt card rather than the form,
  // so participants get visual confirmation that the +50 has been banked.
  if (state?.submitted) {
    return (
      <section
        data-testid="survey-card-done"
        className="rounded-3xl border border-primary/30 bg-primary/5 p-6 sm:p-8"
      >
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-primary/15 text-primary flex items-center justify-center">
            <ClipboardCheck className="w-5 h-5" />
          </div>
          <div>
            <p className="font-eyebrow text-[11px] text-primary">Survey complete</p>
            <h3 className="font-display font-semibold text-xl">
              {justAwarded ? "+50 banked. Thanks, Architect." : "Survey already submitted."}
            </h3>
            <p className="text-sm text-muted-foreground mt-1">
              Your take is part of the next Arena&rsquo;s recipe.
            </p>
          </div>
        </div>
      </section>
    );
  }

  return (
    <section
      data-testid="survey-card"
      className="rounded-3xl border-2 border-amber-500/30 bg-gradient-to-br from-amber-50/70 to-card p-6 sm:p-8"
    >
      <div className="flex items-start gap-3 mb-5">
        <div className="w-10 h-10 rounded-xl bg-amber-500/15 text-amber-700 flex items-center justify-center shrink-0">
          <Sparkles className="w-5 h-5" />
        </div>
        <div>
          <p className="font-eyebrow text-[11px] text-amber-700">Final step · required to claim</p>
          <h3 className="font-display font-semibold text-2xl tracking-tight">
            Claim your final <span className="text-amber-700">+50</span> battle points
          </h3>
          <p className="text-sm text-muted-foreground mt-1 max-w-prose">
            Three quick questions stand between you and your Architect bonus.
            Your answers shape which ingredient FineFeud sources next — and
            which dish we feature on the front page tomorrow.
          </p>
        </div>
      </div>

      <form
        className="space-y-5"
        onSubmit={(e) => {
          e.preventDefault();
          if (rating == null) {
            toast({
              title: "Rating required",
              description: "Pick 1-5 stars to claim the bonus.",
              variant: "destructive",
            });
            return;
          }
          requireClaim(() =>
            submit.mutate({
              id: challengeId,
              data: {
                q1: q1.trim() || undefined,
                q2: String(rating),
                q3: q3.trim() || undefined,
              },
            }),
          );
        }}
      >
        <div className="space-y-1.5">
          <label className="font-eyebrow text-[10px] text-muted-foreground" htmlFor="survey-q1">
            Whose plate would you actually cook?
          </label>
          <Textarea
            id="survey-q1"
            data-testid="survey-q1"
            placeholder="The bbq glaze one, hands down…"
            value={q1}
            onChange={(e) => setQ1(e.target.value.slice(0, 500))}
            rows={2}
            className="bg-card/60"
          />
        </div>

        <div className="space-y-1.5">
          <span className="font-eyebrow text-[10px] text-muted-foreground block">
            Rate this battle
          </span>
          <div className="flex gap-1" role="radiogroup" aria-label="Battle rating">
            {[1, 2, 3, 4, 5].map((n) => {
              const active = rating != null && n <= rating;
              return (
                <button
                  key={n}
                  type="button"
                  data-testid={`survey-rating-${n}`}
                  aria-checked={rating === n}
                  role="radio"
                  onClick={() => setRating(n)}
                  className={cn(
                    "w-10 h-10 rounded-xl flex items-center justify-center transition-colors",
                    active ? "bg-amber-500 text-white" : "bg-muted text-muted-foreground hover:bg-muted/80",
                  )}
                >
                  <Star className={cn("w-5 h-5", active && "fill-current")} />
                </button>
              );
            })}
          </div>
        </div>

        <div className="space-y-1.5">
          <label className="font-eyebrow text-[10px] text-muted-foreground" htmlFor="survey-q3">
            What dish should we feature next?
          </label>
          <Textarea
            id="survey-q3"
            data-testid="survey-q3"
            placeholder="Smash burger sliders 🍔"
            value={q3}
            onChange={(e) => setQ3(e.target.value.slice(0, 500))}
            rows={2}
            className="bg-card/60"
          />
        </div>

        <Button
          type="submit"
          size="lg"
          disabled={submit.isPending}
          data-testid="survey-claim"
          className="w-full sm:w-auto rounded-xl bg-amber-500 hover:bg-amber-500/90 text-white font-semibold gap-2"
        >
          <Sparkles className="w-4 h-4" />
          {submit.isPending ? "Claiming…" : "Claim final +50"}
        </Button>
      </form>
    </section>
  );
}
