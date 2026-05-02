import { useGetUserLeaderboard } from "@workspace/api-client-react";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Crown, Medal, Award, Trophy, Flame } from "lucide-react";
import { cn } from "@/lib/utils";

function rankBadge(rank: number) {
  if (rank === 1) return { icon: <Crown className="w-6 h-6" />, ring: "ring-yellow-500/60 bg-yellow-500/10 text-yellow-600" };
  if (rank === 2) return { icon: <Medal className="w-6 h-6" />, ring: "ring-slate-400/60 bg-slate-400/10 text-slate-500" };
  if (rank === 3) return { icon: <Award className="w-6 h-6" />, ring: "ring-orange-700/60 bg-orange-700/10 text-orange-700" };
  return null;
}

export default function Leaderboard() {
  const { data, isLoading } = useGetUserLeaderboard();

  return (
    <div className="container mx-auto px-4 py-12 max-w-3xl">
      <div className="text-center mb-10">
        <Trophy className="w-12 h-12 mx-auto text-primary mb-4" />
        <span className="text-xs font-bold uppercase tracking-widest text-primary">Hall of Flame</span>
        <h1 className="font-display font-bold text-4xl md:text-5xl uppercase tracking-tight mt-2">Global Leaderboard</h1>
        <p className="text-muted-foreground mt-3">The cooks who keep showing up — and winning.</p>
      </div>

      {isLoading ? (
        <div className="space-y-3">
          {[0, 1, 2, 3, 4].map((i) => <Skeleton key={i} className="h-20 w-full rounded-xl" />)}
        </div>
      ) : !data || data.length === 0 ? (
        <Card className="p-12 text-center border-dashed">
          <Flame className="w-12 h-12 mx-auto text-muted-foreground/40 mb-4" />
          <p className="text-muted-foreground">No cooks yet. Be the first to claim the throne.</p>
        </Card>
      ) : (
        <div className="space-y-3">
          {data.map((u) => {
            const badge = rankBadge(u.rank);
            const isPodium = u.rank <= 3;
            return (
              <Card key={u.userId} className={cn(
                "border-2 transition-all hover:shadow-md",
                isPodium && "border-primary/40 shadow-sm",
              )}>
                <CardContent className="p-4 flex items-center gap-4">
                  <div className={cn(
                    "w-14 h-14 rounded-xl flex items-center justify-center font-display font-bold text-xl shrink-0",
                    badge ? `ring-2 ${badge.ring}` : "bg-muted text-muted-foreground",
                  )}>
                    {badge ? badge.icon : `#${u.rank}`}
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="font-display font-bold text-lg uppercase tracking-wide truncate">{u.displayName}</p>
                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground mt-0.5">
                      <span><strong className="text-foreground">{u.winCount}</strong> wins</span>
                      <span><strong className="text-foreground">{u.submissionCount}</strong> plates</span>
                      {u.streakDays > 0 && (
                        <span className="inline-flex items-center gap-1 text-primary font-bold">
                          <Flame className="w-3 h-3" /> {u.streakDays}-day streak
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
                    <p className="font-display font-bold text-2xl text-primary">{u.points}</p>
                    <p className="text-[10px] uppercase tracking-widest text-muted-foreground font-bold">pts</p>
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
