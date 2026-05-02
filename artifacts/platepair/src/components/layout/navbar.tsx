import { Link, useLocation } from "wouter";
import { Salad, Trophy, Award, Menu, Sparkles, Crown, LayoutDashboard, Flame } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useGetMe } from "@workspace/api-client-react";
import { cn } from "@/lib/utils";

export function Navbar() {
  const { data: user } = useGetMe();
  const [location] = useLocation();
  const showArchitectLink = !!user && (user.proArchitect || user.referralCount > 0);

  function navLinkClass(path: string) {
    return cn(
      "text-sm font-semibold transition-colors flex items-center gap-1.5",
      location === path ? "text-primary" : "text-muted-foreground hover:text-primary",
    );
  }

  return (
    <header className="sticky top-0 z-50 w-full border-b border-border bg-background/90 backdrop-blur supports-[backdrop-filter]:bg-background/75">
      <div className="container mx-auto px-4 h-16 flex items-center justify-between">
        <Link href="/" className="flex items-center gap-2.5 group">
          <div className="bg-primary p-2 rounded-lg group-hover:scale-105 transition-transform duration-200 shadow-sm">
            <Salad className="w-4 h-4 text-white" strokeWidth={2.5} />
          </div>
          <span className="font-display font-bold text-xl tracking-tight text-foreground">
            FineFeud
          </span>
        </Link>

        <nav className="hidden md:flex items-center gap-7">
          <Link href="/feed" className={navLinkClass("/feed")} data-testid="nav-feed">
            <Flame className="w-4 h-4" /> Feed
          </Link>
          <Link href="/leaderboard" className={navLinkClass("/leaderboard")}>
            <Trophy className="w-4 h-4" /> Leaderboard
          </Link>
          <Link href="/winners" className={navLinkClass("/winners")}>
            <Award className="w-4 h-4" /> Daily Winners
          </Link>
          {showArchitectLink && (
            <Link href="/architect" className={navLinkClass("/architect")} data-testid="nav-architect">
              <LayoutDashboard className="w-4 h-4" /> Architect
            </Link>
          )}
        </nav>

        <div className="flex items-center gap-3">
          <Button variant="ghost" size="icon" className="md:hidden">
            <Menu className="w-5 h-5" />
          </Button>
          {user ? (
            <div className="flex items-center gap-3">
              {user.masterArchitect ? (
                <span
                  data-testid="badge-master-architect"
                  title="Master Architect — Hosted Menu unlocked"
                  className="hidden sm:inline-flex items-center gap-1 px-2 py-1 rounded-full bg-amber-500/15 text-amber-700 border border-amber-500/40 font-eyebrow text-[10px]"
                >
                  <Crown className="w-3 h-3" />
                  Master Architect
                </span>
              ) : user.proArchitect && (
                <span
                  data-testid="badge-pro-architect"
                  title="Pro Architect — your Arena reached the Tri-Role"
                  className="hidden sm:inline-flex items-center gap-1 px-2 py-1 rounded-full bg-amber-500/15 text-amber-700 border border-amber-500/40 font-eyebrow text-[10px]"
                >
                  <Sparkles className="w-3 h-3" />
                  Pro Architect
                </span>
              )}
              {/* Only architects (proArchitect or any referrals) get the
                  chip-as-link to their dashboard. Brand-new users see a plain
                  identity chip to avoid pointing them at a mostly-empty
                  surface. */}
              {showArchitectLink ? (
                <Link
                  href="/architect"
                  className="hidden sm:flex flex-col items-end leading-tight hover:text-primary transition-colors"
                  data-testid="user-chip-link"
                >
                  <span className="text-sm font-semibold">{user.displayName}</span>
                  <span className="text-[11px] text-primary font-bold tracking-wider">{user.points} PTS</span>
                </Link>
              ) : (
                <div
                  className="hidden sm:flex flex-col items-end leading-tight"
                  data-testid="user-chip"
                >
                  <span className="text-sm font-semibold">{user.displayName}</span>
                  <span className="text-[11px] text-primary font-bold tracking-wider">{user.points} PTS</span>
                </div>
              )}
              <div className="w-9 h-9 rounded-full bg-primary/10 border-2 border-primary/30 flex items-center justify-center font-display font-bold text-primary">
                {user.displayName.charAt(0).toUpperCase()}
              </div>
            </div>
          ) : (
            <div className="w-9 h-9 rounded-full bg-muted animate-pulse" />
          )}
        </div>
      </div>
    </header>
  );
}
