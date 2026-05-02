import { Link } from "wouter";
import { useGetFeed, useGetMe } from "@workspace/api-client-react";
import { Button } from "@/components/ui/button";
import {
  Flame, Vote, ChefHat, Trophy, ExternalLink, ArrowRight, Lock, PlayCircle,
} from "lucide-react";
import { cn } from "@/lib/utils";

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

// PDF#3 + user spec — "food content scrolling" discovery surface. Vertical
// scroll of the freshest public Arenas with their video source as the
// hook. Two CTAs per card: "Watch the Arena" (joins the existing battle as
// a voter) and "Battle this hack" (opens a fresh Arena from the same
// source link, pre-filled). All outbound links carry `?ref=<myUserId>` so
// any conversion attributes back to the scroller.
export default function FeedPage() {
  const { data: feed, isLoading } = useGetFeed();
  const { data: me } = useGetMe();
  const ref = me?.id ? `?ref=${encodeURIComponent(me.id)}` : "";

  return (
    <div className="bg-background">
      <div className="container mx-auto px-4 py-8 max-w-2xl space-y-5">
        <header className="space-y-1">
          <p className="font-eyebrow text-[11px] text-muted-foreground inline-flex items-center gap-1.5">
            <Flame className="w-3 h-3 text-primary" /> Live food hacks
          </p>
          <h1 className="font-display text-3xl sm:text-4xl font-bold">The Feed</h1>
          <p className="text-muted-foreground text-sm max-w-xl">
            Scroll the freshest food-hack Arenas. Vote on what's cooking, or
            grab any link and spin up your own battle.
          </p>
        </header>

        {isLoading ? (
          <div className="rounded-2xl border border-border bg-card p-8 text-center text-muted-foreground">
            Loading the feed…
          </div>
        ) : !feed || feed.items.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-foreground/20 p-8 text-center text-muted-foreground">
            No live Arenas yet. Be the first — paste a food-hack on the home page.
          </div>
        ) : (
          <ul className="space-y-4" data-testid="feed-list">
            {feed.items.map((item) => {
              const pill = PHASE_PILL[item.phase] ?? PHASE_PILL.closed;
              const platformPill = PLATFORM_ACCENT[item.platform] ?? PLATFORM_ACCENT.other;
              const watchHref = `/challenges/${item.challengeId}${ref}`;
              const battleHref = `/${ref ? `${ref}&` : "?"}prefill=${encodeURIComponent(item.sourceUrl)}`;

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
                    </div>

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
