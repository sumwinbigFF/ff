import { Link } from "wouter";
import { useGetDailyWinners, useGetMe } from "@workspace/api-client-react";
import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Badge } from "@/components/ui/badge";
import { Award, Crown, Heart, ChefHat } from "lucide-react";
import { LockedTease } from "@/components/locked-tease";

// PDF#6 — Embedded conversion surface. Match the leaderboard pattern: top
// 3 winners are public, the rest are blurred behind an Unlock Elite tease
// for non-Elite users. Daily winners are inherently public info, so the
// gate is purely a conversion lever — Elite users see the full list.
const FREE_LIMIT = 3;

export default function Winners() {
  const { data, isLoading } = useGetDailyWinners();
  const { data: me } = useGetMe();
  const isElite = !!me?.isElite;

  const all = data ?? [];
  const visible = isElite ? all : all.slice(0, FREE_LIMIT);
  const teasedCount = isElite ? 0 : Math.max(0, all.length - FREE_LIMIT);

  return (
    <div className="container mx-auto px-4 py-12 max-w-6xl">
      <div className="text-center mb-10">
        <Award className="w-12 h-12 mx-auto text-primary mb-4" />
        <span className="text-xs font-bold uppercase tracking-widest text-primary">Today's Champions</span>
        <h1 className="font-display font-bold text-4xl md:text-5xl uppercase tracking-tight mt-2">Daily Winners</h1>
        <p className="text-muted-foreground mt-3">The plates that beat every other plate today.</p>
      </div>

      {isLoading ? (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-6">
          {[0, 1, 2].map((i) => <Skeleton key={i} className="aspect-[4/5] rounded-xl" />)}
        </div>
      ) : all.length === 0 ? (
        <Card className="p-12 text-center border-dashed">
          <ChefHat className="w-12 h-12 mx-auto text-muted-foreground/40 mb-4" />
          <p className="text-muted-foreground">No winners crowned yet today. Battles still cooking.</p>
        </Card>
      ) : (
        <div className="space-y-6" data-testid="winners-list">
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {visible.map((w) => (
              <Link key={`${w.challengeId}-${w.submissionId}`} href={`/challenges/${w.challengeId}`}>
                <Card className="overflow-hidden border-2 cursor-pointer hover:shadow-2xl hover:-translate-y-1 transition-all duration-200 group">
                  <div className="aspect-square bg-muted overflow-hidden relative">
                    <img src={w.mediaUrl} alt={w.caption} className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500" />
                    <div className="absolute top-3 left-3">
                      <Badge className="gap-1 bg-yellow-500 text-yellow-950 hover:bg-yellow-500 uppercase font-bold tracking-wider text-[10px] border-0">
                        <Crown className="w-3 h-3" /> Winner
                      </Badge>
                    </div>
                    <div className="absolute top-3 right-3">
                      <Badge className="gap-1 backdrop-blur bg-background/90 text-foreground border border-border font-bold">
                        <Heart className="w-3 h-3 fill-primary text-primary" /> {w.voteCount}
                      </Badge>
                    </div>
                  </div>
                  <CardContent className="p-5 space-y-2">
                    <p className="text-xs font-bold uppercase tracking-widest text-primary truncate">{w.challengeTitle}</p>
                    <p className="font-display font-bold text-lg uppercase tracking-wide">{w.displayName}</p>
                    <p className="text-sm text-muted-foreground line-clamp-2">{w.caption}</p>
                  </CardContent>
                </Card>
              </Link>
            ))}
          </div>

          {teasedCount > 0 && (
            <div data-testid="winners-locked-tease">
              <LockedTease count={teasedCount} />
            </div>
          )}
        </div>
      )}
    </div>
  );
}
