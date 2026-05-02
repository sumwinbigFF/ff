import { useState } from "react";
import { Link } from "wouter";
import {
  useGetFeed, useGetMe,
  type Category, type GetFeedSort,
} from "@workspace/api-client-react";
import { Button } from "@/components/ui/button";
import {
  Flame, Vote, ChefHat, Trophy, ExternalLink, ArrowRight, Lock, PlayCircle,
  Sparkles, MessageSquareQuote, Clock,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { CategoryStrip } from "@/components/category-strip";
import { useI18n, type CategoryKey } from "@/lib/i18n";

const PHASE_PILL: Record<string, { label: string; tone: string }> = {
  pending: { label: "Awaiting team", tone: "bg-muted text-muted-foreground" },
  prep: { label: "Cooking", tone: "bg-amber-500/15 text-amber-700" },
  voting: { label: "Voting open", tone: "bg-primary/15 text-primary" },
  outcome: { label: "Crowning", tone: "bg-purple-500/15 text-purple-700" },
  closed: { label: "Closed", tone: "bg-secondary text-muted-foreground" },
};

const PLATFORM_ACCENT: Record<string, string> = {
  tiktok: "bg-black text-white",
  instagram: "bg-gradient-to-br from-pink-500 to-orange-400 text-white",
  youtube: "bg-red-600 text-white",
  other: "bg-secondary text-muted-foreground",
};

// Server emits Category as snake_case; UI strip uses the same set of keys
// so we can safely cast either direction.
function toCategory(k: CategoryKey | null): Category | undefined {
  return k ? (k as Category) : undefined;
}
function toCategoryKey(c: Category): CategoryKey {
  return c as CategoryKey;
}

export default function FeedPage() {
  const { t } = useI18n();
  const [category, setCategory] = useState<CategoryKey | null>(null);
  const [sort, setSort] = useState<GetFeedSort>("fresh");
  const { data: feed, isLoading } = useGetFeed({
    category: toCategory(category),
    sort,
  });
  const { data: me } = useGetMe();
  const ref = me?.id ? `?ref=${encodeURIComponent(me.id)}` : "";

  return (
    <div className="bg-background">
      <div className="container mx-auto px-4 py-8 max-w-2xl space-y-5">
        <header className="space-y-1">
          <p className="font-eyebrow text-[11px] text-muted-foreground inline-flex items-center gap-1.5">
            <Flame className="w-3 h-3 text-primary" /> {t("feed.eyebrow")}
          </p>
          <h1 className="font-display text-3xl sm:text-4xl font-bold">{t("feed.title")}</h1>
          <p className="text-muted-foreground text-sm max-w-xl">{t("feed.tagline")}</p>
        </header>

        <CategoryStrip value={category} onChange={setCategory} />

        <div className="flex items-center gap-2" data-testid="sort-toggle">
          {(["trending", "fresh"] as const).map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => setSort(s)}
              data-testid={`sort-${s}`}
              className={cn(
                "rounded-full px-3 py-1 text-xs font-semibold border inline-flex items-center gap-1",
                sort === s
                  ? "bg-foreground text-background border-foreground"
                  : "bg-card text-muted-foreground border-border hover:border-primary/40",
              )}
            >
              {s === "trending" ? <Flame className="w-3 h-3" /> : <Clock className="w-3 h-3" />}
              {t(`feed.sort.${s}`)}
            </button>
          ))}
        </div>

        {isLoading ? (
          <div className="rounded-2xl border border-border bg-card p-8 text-center text-muted-foreground">
            …
          </div>
        ) : !feed || feed.items.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-foreground/20 p-8 text-center text-muted-foreground">
            {t("feed.empty")}
          </div>
        ) : (
          <ul className="space-y-4" data-testid="feed-list">
            {feed.items.map((item) => {
              const pill = PHASE_PILL[item.phase] ?? PHASE_PILL.closed;
              const platformPill = PLATFORM_ACCENT[item.platform] ?? PLATFORM_ACCENT.other;
              const watchHref = `/challenges/${item.challengeId}${ref}`;
              const battleHref = `/${ref ? `${ref}&` : "?"}prefill=${encodeURIComponent(item.sourceUrl)}`;
              const flame = item.entryVelocity >= 3;

              return (
                <li
                  key={item.challengeId}
                  className="rounded-2xl border border-border bg-card overflow-hidden recipe-shadow hover:border-primary/40 transition-colors"
                  data-testid={`feed-card-${item.challengeId}`}
                >
                  <Link href={watchHref} className="block">
                    <div className="relative aspect-video bg-muted overflow-hidden">
                      {item.thumbnailUrl ? (
                        <img
                          src={item.thumbnailUrl}
                          alt={item.challengeTitle}
                          className="w-full h-full object-cover"
                          loading="lazy"
                        />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center text-muted-foreground">
                          <PlayCircle className="w-12 h-12 opacity-50" />
                        </div>
                      )}
                      <div className="absolute top-2 left-2 flex items-center gap-2">
                        <span className={cn("text-[10px] font-eyebrow px-2 py-0.5 rounded-full", platformPill)}>
                          {item.platform}
                        </span>
                        <span className={cn("text-[10px] font-eyebrow px-2 py-0.5 rounded-full", pill.tone)}>
                          {pill.label}
                        </span>
                      </div>
                      {flame && (
                        <div
                          data-testid={`feed-flame-${item.challengeId}`}
                          className="absolute top-2 right-2 inline-flex items-center gap-1 text-[10px] font-eyebrow px-2 py-0.5 rounded-full bg-orange-500 text-white shadow-md"
                          title={`Entry velocity ${item.entryVelocity.toFixed(1)} subs/hr`}
                        >
                          <Flame className="w-3 h-3" />
                          {t("feed.trending_flame", { n: item.entryVelocity.toFixed(1) })}
                        </div>
                      )}
                    </div>
                  </Link>

                  <div className="p-4 space-y-3">
                    <div>
                      <Link href={watchHref}>
                        <h3 className="font-display text-lg font-semibold leading-snug hover:text-primary transition-colors">
                          {item.challengeTitle}
                        </h3>
                      </Link>
                      <p className="text-xs text-muted-foreground mt-0.5">
                        Architect: <span className="font-semibold text-foreground/80">{item.founderName}</span>
                        {item.sponsorName && (
                          <> · sponsored by {item.sponsorName}</>
                        )}
                      </p>
                      <p className="text-[10px] font-eyebrow text-primary mt-1">
                        {t(`category.${toCategoryKey(item.category)}`)}
                      </p>
                    </div>

                    {item.topBlurbBody && (
                      <div
                        className="rounded-xl border border-amber-500/30 bg-amber-500/5 p-2.5 flex items-start gap-2"
                        data-testid={`feed-wisdom-${item.challengeId}`}
                      >
                        <MessageSquareQuote className="w-3.5 h-3.5 text-amber-600 shrink-0 mt-0.5" />
                        <div className="flex-1 min-w-0">
                          <p className="text-[10px] font-eyebrow text-amber-700 inline-flex items-center gap-1">
                            <Sparkles className="w-3 h-3" />
                            {t("feed.community_wisdom")}
                          </p>
                          <p className="text-xs italic leading-snug">"{item.topBlurbBody}"</p>
                        </div>
                      </div>
                    )}

                    <div className="flex items-center gap-3 text-[11px] font-eyebrow text-muted-foreground">
                      <span className="inline-flex items-center gap-1">
                        <ChefHat className="w-3 h-3" /> {item.submissionCount}
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <Vote className="w-3 h-3" /> {item.voteCount}
                      </span>
                      {item.phase === "closed" && (
                        <span className="inline-flex items-center gap-1">
                          <Trophy className="w-3 h-3 text-amber-500" /> crowned
                        </span>
                      )}
                    </div>

                    <div className="flex items-center gap-2 pt-1">
                      <Button asChild size="sm" variant="default" className="flex-1 rounded-xl gap-1.5">
                        <Link href={watchHref} data-testid={`button-watch-${item.challengeId}`}>
                          <Vote className="w-3.5 h-3.5" />
                          {item.phase === "voting" ? "Vote now" : "Watch Arena"}
                        </Link>
                      </Button>
                      <Button asChild size="sm" variant="outline" className="flex-1 rounded-xl gap-1.5">
                        <Link href={battleHref} data-testid={`button-battle-${item.challengeId}`}>
                          <Flame className="w-3.5 h-3.5" />
                          Battle this hack
                        </Link>
                      </Button>
                      <a
                        href={item.sourceUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="rounded-xl p-2 border border-border hover:border-primary/40 text-muted-foreground hover:text-primary transition-colors"
                        title="Open original video"
                        data-testid={`link-source-${item.challengeId}`}
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                      </a>
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        )}

        {!me?.proArchitect && (
          <div className="rounded-2xl border border-dashed border-foreground/20 bg-secondary/30 p-4 flex items-start gap-3 text-sm">
            <Lock className="w-4 h-4 text-muted-foreground mt-0.5" />
            <div className="flex-1">
              <p className="font-semibold">New here? Recruitment is one tap.</p>
              <p className="text-muted-foreground text-xs mt-0.5">
                Vote on any plate, or paste a hack of your own to start your first Arena. No signup required.
              </p>
            </div>
            <Button asChild size="sm" variant="default" className="rounded-xl">
              <Link href="/">
                Start <ArrowRight className="w-3.5 h-3.5 ml-1" />
              </Link>
            </Button>
          </div>
        )}
      </div>
    </div>
  );
}
