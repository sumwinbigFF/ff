import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import {
  useListBlurbs,
  useCreateBlurb,
  useVoteBlurb,
  useUnvoteBlurb,
  getListBlurbsQueryKey,
  getGetChallengeQueryKey,
  useGetMe,
} from "@workspace/api-client-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useI18n } from "@/lib/i18n";
import { useToast } from "@/hooks/use-toast";
import { Sparkles, ThumbsUp, MessageSquareQuote } from "lucide-react";
import { cn } from "@/lib/utils";

// PDF#4 §2 — Expert Blurbs. 7-word "Community Wisdom" attached to an
// Arena. List sorted server-side by vote_count DESC; we add an inline
// composer + per-blurb upvote toggle. Live polling on the parent
// challenge query (refetchInterval) keeps the count synced; we also
// invalidate the dedicated blurbs query on mutate so the local card
// updates instantly without waiting for the next poll.
export function ExpertBlurbs({ challengeId }: { challengeId: number }) {
  const { t } = useI18n();
  const { toast } = useToast();
  const qc = useQueryClient();
  const { data: me } = useGetMe();
  const { data, isLoading } = useListBlurbs(challengeId, {
    query: {
      queryKey: getListBlurbsQueryKey(challengeId),
      refetchInterval: 5000,
    },
  });
  const [body, setBody] = useState("");

  const invalidate = () => {
    qc.invalidateQueries({ queryKey: getListBlurbsQueryKey(challengeId) });
    qc.invalidateQueries({ queryKey: getGetChallengeQueryKey(challengeId) });
  };

  const create = useCreateBlurb({
    mutation: {
      onSuccess: () => {
        setBody("");
        invalidate();
      },
      onError: (err: unknown) => {
        const msg =
          (typeof err === "object" && err !== null && "message" in err && typeof err.message === "string")
            ? err.message
            : "Could not post blurb";
        toast({ title: msg, variant: "destructive" });
      },
    },
  });
  const vote = useVoteBlurb({ mutation: { onSuccess: invalidate } });
  const unvote = useUnvoteBlurb({ mutation: { onSuccess: invalidate } });

  // Cap to 7 words client-side too so we don't even send the request.
  const words = body.trim().split(/\s+/).filter(Boolean).length;
  const overLimit = words > 7;
  const canSubmit = words > 0 && !overLimit && !create.isPending;

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!canSubmit) return;
    create.mutate({ id: challengeId, data: { body: body.trim() } });
  }

  return (
    <section
      className="rounded-2xl border border-border bg-card p-5 space-y-4"
      data-testid="expert-blurbs"
    >
      <div className="flex items-center gap-2">
        <div className="w-8 h-8 rounded-lg bg-primary/10 flex items-center justify-center">
          <MessageSquareQuote className="w-4 h-4 text-primary" />
        </div>
        <div className="flex-1 min-w-0">
          <h3 className="font-display font-semibold text-base leading-tight">{t("blurbs.title")}</h3>
          <p className="text-xs text-muted-foreground">{t("blurbs.subtitle")}</p>
        </div>
      </div>

      <form onSubmit={handleSubmit} className="flex gap-2">
        <Input
          value={body}
          onChange={(e) => setBody(e.target.value)}
          placeholder={t("blurbs.placeholder")}
          maxLength={80}
          data-testid="blurb-input"
        />
        <Button
          type="submit"
          disabled={!canSubmit}
          size="sm"
          className="rounded-xl shrink-0"
          data-testid="blurb-submit"
        >
          {t("blurbs.submit")}
        </Button>
      </form>
      <div className="text-[11px] flex items-center justify-between -mt-2">
        <span className={cn("text-muted-foreground", overLimit && "text-destructive font-semibold")}>
          {words}/7
        </span>
        {me?.isElite && (
          <span className="inline-flex items-center gap-1 text-amber-600 font-semibold">
            <Sparkles className="w-3 h-3" /> {t("blurbs.elite_hint")}
          </span>
        )}
      </div>

      {isLoading ? (
        <p className="text-sm text-muted-foreground">…</p>
      ) : !data || data.items.length === 0 ? (
        <p className="text-sm text-muted-foreground" data-testid="blurbs-empty">
          {t("blurbs.empty")}
        </p>
      ) : (
        <ul className="space-y-2" data-testid="blurbs-list">
          {data.items.map((b, i) => {
            const isTop = i === 0 && b.voteCount > 0;
            return (
              <li
                key={b.id}
                data-testid={`blurb-${b.id}`}
                className={cn(
                  "flex items-center gap-3 rounded-xl border p-3",
                  isTop ? "border-amber-500/50 bg-amber-500/5" : "border-border bg-background",
                )}
              >
                <div className="flex-1 min-w-0">
                  <p className="text-sm leading-snug">
                    {isTop && (
                      <span className="inline-flex items-center gap-1 mr-1.5 text-[10px] font-eyebrow text-amber-700">
                        <Sparkles className="w-3 h-3" /> {t("feed.community_wisdom")}
                      </span>
                    )}
                    <span className="font-medium">{b.body}</span>
                  </p>
                  <p className="text-[11px] text-muted-foreground mt-0.5">— {b.authorDisplayName}</p>
                </div>
                <Button
                  size="sm"
                  variant={b.hasVoted ? "default" : "outline"}
                  onClick={() =>
                    b.hasVoted
                      ? unvote.mutate({ id: b.id })
                      : vote.mutate({ id: b.id })
                  }
                  disabled={vote.isPending || unvote.isPending}
                  data-testid={`blurb-vote-${b.id}`}
                  className="rounded-xl gap-1.5 shrink-0"
                >
                  <ThumbsUp className={cn("w-3.5 h-3.5", b.hasVoted && "fill-current")} />
                  {b.voteCount}
                </Button>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
