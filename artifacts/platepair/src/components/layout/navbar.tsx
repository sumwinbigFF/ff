import { Link } from "wouter";
import { Salad, Trophy, Award, Menu, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useGetMe } from "@workspace/api-client-react";

export function Navbar() {
  const { data: user } = useGetMe();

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
          <Link href="/" className="text-sm font-semibold text-muted-foreground hover:text-primary transition-colors">
            Feed
          </Link>
          <Link href="/leaderboard" className="text-sm font-semibold text-muted-foreground hover:text-primary transition-colors flex items-center gap-1.5">
            <Trophy className="w-4 h-4" /> Leaderboard
          </Link>
          <Link href="/winners" className="text-sm font-semibold text-muted-foreground hover:text-primary transition-colors flex items-center gap-1.5">
            <Award className="w-4 h-4" /> Daily Winners
          </Link>
        </nav>

        <div className="flex items-center gap-3">
          <Button variant="ghost" size="icon" className="md:hidden">
            <Menu className="w-5 h-5" />
          </Button>
          {user ? (
            <div className="flex items-center gap-3">
              {user.proArchitect && (
                <span
                  data-testid="badge-pro-architect"
                  title="Pro Architect — your Arena reached the Tri-Role"
                  className="hidden sm:inline-flex items-center gap-1 px-2 py-1 rounded-full bg-amber-500/15 text-amber-700 border border-amber-500/40 font-eyebrow text-[10px]"
                >
                  <Sparkles className="w-3 h-3" />
                  Pro Architect
                </span>
              )}
              <div className="hidden sm:flex flex-col items-end leading-tight">
                <span className="text-sm font-semibold">{user.displayName}</span>
                <span className="text-[11px] text-primary font-bold tracking-wider">{user.points} PTS</span>
              </div>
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
