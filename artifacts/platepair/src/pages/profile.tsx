import { useRoute, Link } from "wouter";
import { useGetUserProfile } from "@workspace/api-client-react";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Trophy, Flame, ChefHat, Heart, ImageOff, Crown,
} from "lucide-react";
import { cn } from "@/lib/utils";

// Public profile (Outings & Community spec §3). Visible to anyone — no
// auth check. Shows the same numbers the leaderboard renders, plus the
// last 6 plates so the visitor can taste-test someone's portfolio before
// challenging them. Intentionally excludes anything tier/credit-bearing
// (proCreditsCents, weeklyArenasFounded) so it's safe for guests.
export default function Profile() {
  const [, params] = useRoute("/u/:userId");
  const userId = params?.userId ?? "";
  const { data, isLoading, isError } = useGetUserProfile(userId);

  if (isLoading) {
    return (
      <div className="container mx-auto px-4 py-12 max-w-3xl space-y-4">
        <Skeleton className="h-32 w-full rounded-2xl" />
        <Skeleton className="h-24 w-full rounded-2xl" />
        <Skeleton className="h-64 w-full rounded-2xl" />
      </div>
    );
  }

  if (isError || !data) {
    return (
      <div className="container mx-auto px-4 py-16 max-w-2xl text-center">
        <ChefHat className="w-12 h-12 mx-auto text-muted-foreground/40 mb-4" />
        <h1 className="font-display text-2xl font-semibold">Cook not found</h1>
        <p className="text-muted-foreground mt-2">This profile doesn't exist or hasn't cooked yet.</p>
        <Link href="/leaderboard" className="text-primary text-sm font-semibold mt-4 inline-block">
          ← Back to leaderboard
        </Link>
      </div>
    );
  }

  return (
    <div className="container mx-auto px-4 py-10 max-w-3xl space-y-6">
      {/* Identity card */}
      <Card className="overflow-hidden border-border" data-testid="profile-card">
        <CardContent className="p-6 sm:p-8 flex flex-col sm:flex-row gap-6 items-start sm:items-center">
          <div className="w-20 h-20 rounded-2xl bg-primary/10 border-2 border-primary/30 flex items-center justify-center font-display font-bold text-3xl text-primary shrink-0">
            {data.displayName.charAt(0).toUpperCase()}
          </div>
          <div className="flex-1 min-w-0 space-y-1.5">
            <p className="font-eyebrow text-[10px] text-muted-foreground">Cook profile</p>
            <h1 className="font-display font-bold text-3xl tracking-tight truncate">{data.displayName}</h1>
            {data.bio && (
              <p
                className="text-sm text-muted-foreground whitespace-pre-line"
                data-testid="profile-bio"
              >
                {data.bio}
              </p>
            )}
            {data.foodInterests.length > 0 && (
              <div className="flex flex-wrap gap-1 pt-1" data-testid="profile-interests">
                {data.foodInterests.map((tag) => (
                  <Badge
                    key={tag}
                    variant="outline"
                    className="text-[10px] uppercase tracking-wider"
                  >
                    {tag}
                  </Badge>
                ))}
              </div>
            )}
            <div className="flex flex-wrap items-center gap-2 text-xs pt-1">
              {data.referralCount > 0 && (
                <span className="inline-flex items-center gap-1 text-muted-foreground">
                  <Heart className="w-3 h-3" /> {data.referralCount} recruited
                </span>
              )}
              {data.streakDays > 0 && (
                <span className="inline-flex items-center gap-1 text-muted-foreground">
                  <Flame className="w-3 h-3 text-primary" /> {data.streakDays}-day streak
                </span>
              )}
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Stats row */}
      <section className="grid grid-cols-2 sm:grid-cols-4 gap-3" data-testid="profile-stats">
        <Stat icon={<Trophy className="w-4 h-4" />} value={data.points} label="Points" tone="primary" />
        <Stat icon={<ChefHat className="w-4 h-4" />} value={data.submissionCount} label="Plates" />
        <Stat icon={<Crown className="w-4 h-4" />} value={data.winCount} label="Wins" />
        <Stat icon={<Flame className="w-4 h-4" />} value={data.streakDays} label="Streak" tone={data.streakDays > 0 ? "primary" : undefined} />
      </section>

      {/* Badges */}
      {data.badges.length > 0 && (
        <section className="space-y-2">
          <p className="font-eyebrow text-[10px] text-muted-foreground">Badges</p>
          <div className="flex flex-wrap gap-1.5">
            {data.badges.map((b) => (
              <Badge
                key={b.id}
                variant="secondary"
                title={b.description}
                className="text-[10px] uppercase tracking-wider font-bold"
              >
                {b.name}
              </Badge>
            ))}
          </div>
        </section>
      )}

      {/* Recent plates */}
      <section className="space-y-3">
        <h2 className="font-display font-semibold text-xl">Recent plates</h2>
        {data.recentPlates.length === 0 ? (
          <Card className="p-10 border-dashed text-center">
            <ChefHat className="w-10 h-10 mx-auto text-muted-foreground/40 mb-3" />
            <p className="text-sm text-muted-foreground">No plates posted yet.</p>
          </Card>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3" data-testid="profile-plates">
            {data.recentPlates.map((p) => (
              <Link
                key={p.submissionId}
                href={`/challenges/${p.challengeId}`}
                className="block group"
                data-testid={`plate-${p.submissionId}`}
              >
                <Card className="overflow-hidden hover:recipe-shadow transition-all border-border group-hover:border-primary/40">
                  <div className="aspect-video bg-muted flex items-center justify-center overflow-hidden">
                    {p.mediaUrl ? (
                      <img
                        src={p.mediaUrl}
                        alt={p.caption}
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                        loading="lazy"
                      />
                    ) : (
                      <ImageOff className="w-8 h-8 text-muted-foreground/40" />
                    )}
                  </div>
                  <CardContent className="p-3 space-y-1">
                    <p className="font-eyebrow text-[10px] text-primary truncate">{p.challengeTitle}</p>
                    <p className="text-sm font-medium line-clamp-2 leading-snug">{p.caption || "—"}</p>
                    <p className="text-xs text-muted-foreground inline-flex items-center gap-1">
                      <Heart className="w-3 h-3" /> {p.voteCount}
                    </p>
                  </CardContent>
                </Card>
              </Link>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}

function Stat({
  icon, value, label, tone,
}: { icon: React.ReactNode; value: number; label: string; tone?: "primary" }) {
  return (
    <Card className="border-border">
      <CardContent className="p-3 text-center space-y-0.5">
        <div className={cn(
          "w-8 h-8 rounded-lg mx-auto flex items-center justify-center",
          tone === "primary" ? "bg-primary/10 text-primary" : "bg-muted text-muted-foreground",
        )}>
          {icon}
        </div>
        <p className={cn(
          "font-display font-semibold text-2xl leading-none",
          tone === "primary" && "text-primary",
        )}>{value}</p>
        <p className="font-eyebrow text-[9px] text-muted-foreground">{label}</p>
      </CardContent>
    </Card>
  );
}
