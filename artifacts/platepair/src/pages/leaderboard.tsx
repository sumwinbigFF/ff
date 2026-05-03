import { Link } from "wouter";
import { useGetUserLeaderboard, useGetMe } from "@workspace/api-client-react";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Crown, Medal, Award, Trophy, Sparkles, ChefHat } from "lucide-react";
import { cn } from "@/lib/utils";
import { useI18n } from "@/lib/i18n";
import { LockedTease } from "@/components/locked-tease";

function rankBadge(rank: number) {
  if (rank === 1) return { icon: <Crown className="w-6 h-6" />, ring: "ring-amber-500/50 bg-amber-500/10 text-amber-600" };
  if (rank === 2) return { icon: <Medal className="w-6 h-6" />, ring: "ring-slate-400/50 bg-slate-400/10 text-slate-500" };
  if (rank === 3) return { icon: <Award className="w-6 h-6" />, ring: "ring-accent/50 bg-accent/10 text-accent" };
  return null;
}

// PDF#4 §4 — Top-100 conversion engine. Non-Elite users see the top 3
// in full, then a blurred LockedTease that signals "the rest is behind
// FineFeud Elite". Elite users see all rows.
export default function Leaderboard() {
  const { t } = useI18n();
  const { data, isLoading } = useGetUserLeaderboard();
  const { data: me } = useGetMe();
  const isElite = !!me?.isElite;

  const visible = data ?? [];
  const unlocked = isElite ? visible.slice(0, 100) : visible.slice(0, 3);
  const teasedCount = isElite ? 0 : Math.max(0, visible.length - 3);

  return (
    <div className="container mx-auto px-4 py-12 max-w-3xl">
      <div className="text-center mb-10">
        <div className="inline-flex w-14 h-14 rounded-2xl bg-primary/10 items-center justify-center mb-4">
          <Trophy className="w-7 h-7 text-primary" />
        </div>
        <span className="font-eyebrow text-[11px] text-primary">{t("leaderboard.title")}</span>
        <h1 className="font-display font-semibold text-4xl md:text-5xl tracking-tight mt-2">
          Global Leaderboard
        </h1>
        <p className="text-muted-foreground mt-3">{t("leaderboard.subtitle")}</p>
      </div>

      {isLoading ? (
        <div className="space-y-3">
          {[0, 1, 2, 3, 4].map((i) => <Skeleton key={i} className="h-20 w-full rounded-2xl" />)}
        </div>
      ) : !data || data.length === 0 ? (
        <Card className="p-12 text-center border-dashed">
          <ChefHat className="w-12 h-12 mx-auto text-muted-foreground/40 mb-4" />
          <p className="text-muted-foreground">No cooks yet. Be the first to claim the throne.</p>
        </Card>
      ) : (
        <div className="space-y-3" data-testid="leaderboard-list">
          {unlocked.map((u) => {
            const badge = rankBadge(u.rank);
            const isPodium = u.rank <= 3;
            return (
              <Link key={u.userId} href={`/u/${u.userId}`} className="block group">
              <Card className={cn(
                "border transition-all hover:recipe-shadow group-hover:border-primary/40",
                isPodium && "border-primary/30 recipe-shadow",
              )} data-testid={`leaderboard-row-${u.rank}`}>
                <CardContent className="p-4 flex items-center gap-4">
                  <div className={cn(
                    "w-14 h-14 rounded-2xl flex items-center justify-center font-display font-semibold text-xl shrink-0",
                    badge ? `ring-2 ${badge.ring}` : "bg-muted text-muted-foreground",
                  )}>
                    {badge ? badge.icon : `#${u.rank}`}
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="font-display font-semibold text-lg truncate">{u.displayName}</p>
                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground mt-0.5">
                      <span><strong className="text-foreground">{u.winCount}</strong> wins</span>
                      <span><strong className="text-foreground">{u.submissionCount}</strong> plates</span>
                      {u.streakDays > 0 && (
                        <span className="inline-flex items-center gap-1 text-primary font-semibold">
                          <Sparkles className="w-3 h-3" /> {u.streakDays}-day streak
                        </span>
                      )}
                    </div>
                    {u.badges.length > 0 && (
                      <div className="flex flex-wrap gap-1 mt-2">
                        {u.badges.map((b) => (
                          <Badge key={b} variant="secondary" className="text-[10px] uppercase tracking-wider font-bold">
                            {b}
                          </Badge>
                        ))}
                      </div>
                    )}
                  </div>
                  <div className="text-right shrink-0">
                    <p className="font-display font-semibold text-2xl text-primary">{u.points}</p>
                    <p className="font-eyebrow text-[10px] text-muted-foreground">pts</p>
                  </div>
                </CardContent>
              </Card>
              </Link>
            );
          })}

          {teasedCount > 0 && <LockedTease count={teasedCount} />}
        </div>
      )}
    </div>
  );
}
