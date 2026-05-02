import { Link } from "wouter";
import { Flame, Trophy, Award, Search, Menu } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useGetMe } from "@workspace/api-client-react";

export function Navbar() {
  const { data: user } = useGetMe();

  return (
    <header className="sticky top-0 z-50 w-full border-b border-border/40 bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/60">
      <div className="container mx-auto px-4 h-16 flex items-center justify-between">
        <Link href="/" className="flex items-center gap-2 group">
          <div className="bg-primary p-1.5 rounded-md group-hover:scale-105 transition-transform duration-200">
            <Flame className="w-5 h-5 text-white" />
          </div>
          <span className="font-display font-bold text-xl tracking-wide uppercase text-foreground">
            FineFeud
          </span>
        </Link>

        <nav className="hidden md:flex items-center gap-6">
          <Link href="/" className="text-sm font-medium text-muted-foreground hover:text-primary transition-colors uppercase tracking-wider">
            Feed
          </Link>
          <Link href="/leaderboard" className="text-sm font-medium text-muted-foreground hover:text-primary transition-colors uppercase tracking-wider flex items-center gap-1">
            <Trophy className="w-4 h-4" /> Leaderboard
          </Link>
          <Link href="/winners" className="text-sm font-medium text-muted-foreground hover:text-primary transition-colors uppercase tracking-wider flex items-center gap-1">
            <Award className="w-4 h-4" /> Daily Winners
          </Link>
        </nav>

        <div className="flex items-center gap-4">
          <Button variant="ghost" size="icon" className="md:hidden">
            <Menu className="w-5 h-5" />
          </Button>
          {user ? (
            <div className="flex items-center gap-3">
              <div className="flex flex-col items-end hidden sm:flex">
                <span className="text-sm font-bold">{user.displayName}</span>
                <span className="text-xs text-primary font-bold">{user.points} PTS</span>
              </div>
              <div className="w-9 h-9 rounded-full bg-primary/10 border-2 border-primary flex items-center justify-center font-display font-bold text-primary">
                {user.displayName.charAt(0).toUpperCase()}
              </div>
            </div>
          ) : (
            <div className="w-8 h-8 rounded-full bg-muted animate-pulse" />
          )}
        </div>
      </div>
    </header>
  );
}
