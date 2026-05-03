import { Link, useLocation } from "wouter";
import {
  Salad, Sparkles, Crown, LayoutDashboard, Flame, Globe, Swords, Home as HomeIcon,
  LogIn, LogOut, Calendar,
} from "lucide-react";
import { useClerk, useUser } from "@clerk/react";
import { Button } from "@/components/ui/button";
import { useGetMe } from "@workspace/api-client-react";
import { cn } from "@/lib/utils";
import { useI18n, LOCALES, type Locale } from "@/lib/i18n";
import {
  Popover, PopoverContent, PopoverTrigger,
} from "@/components/ui/popover";

// Each label written in its own language so the picker is instantly
// recognizable to a speaker even before they switch.
const LOCALE_LABEL: Record<Locale, string> = {
  en: "English",
  es: "Español",
  fr: "Français",
  it: "Italiano",
  zh: "中文",
  ja: "日本語",
  hi: "हिन्दी",
  ar: "العربية",
  pt: "Português",
};

export function Navbar() {
  const { data: user } = useGetMe();
  const [location] = useLocation();
  const { t, locale, setLocale } = useI18n();
  const { signOut } = useClerk();
  const { isSignedIn } = useUser();
  const showArchitectLink = !!user && (user.proArchitect || user.referralCount > 0);
  const basePath = import.meta.env.BASE_URL.replace(/\/$/, "");

  function navLinkClass(path: string) {
    const active = path === "/" ? location === "/" : location === path || location.startsWith(path + "/");
    return cn(
      "text-sm font-semibold transition-colors flex items-center gap-1.5",
      active ? "text-primary" : "text-muted-foreground hover:text-primary",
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

        {/* PDF spec §1-§4: navbar reduced to exactly 4 destinations —
            Arena Hub (paste a link), My Battles (Tri-Role dashboard),
            Voting Feed (community-judged), Pro Status (architect dashboard).
            Leaderboard / Winners / Planner are still mounted as routes and
            reachable from in-page CTAs and the user chip. */}
        <nav className="hidden md:flex items-center gap-7">
          <Link href="/" className={navLinkClass("/")} data-testid="nav-arena-hub">
            <HomeIcon className="w-4 h-4" /> Arena Hub
          </Link>
          {/* Always visible per spec's strict 4-destination IA. When signed
              out, /battles itself shows a "Sign in" CTA — the route is the
              gate, not the nav link. */}
          <Link href="/battles" className={navLinkClass("/battles")} data-testid="nav-battles">
            <Swords className="w-4 h-4" /> My Battles
          </Link>
          <Link href="/feed" className={navLinkClass("/feed")} data-testid="nav-feed">
            <Flame className="w-4 h-4" /> Voting Feed
          </Link>
          <Link href="/outings" className={navLinkClass("/outings")} data-testid="nav-outings">
            <Calendar className="w-4 h-4" /> Outings
          </Link>
          <Link href="/architect" className={navLinkClass("/architect")} data-testid="nav-pro-status">
            <LayoutDashboard className="w-4 h-4" /> Dashboard
          </Link>
        </nav>

        <div className="flex items-center gap-3">
          {/* PDF#4 §6 — Globe i18n toggle. Popover keeps the nav clean
              while still being a one-click change. */}
          <Popover>
            <PopoverTrigger asChild>
              <Button
                variant="ghost"
                size="icon"
                className="rounded-full"
                aria-label={t("locale.label")}
                data-testid="locale-toggle"
              >
                <Globe className="w-4 h-4" />
              </Button>
            </PopoverTrigger>
            <PopoverContent align="end" className="w-48 p-1.5 max-h-80 overflow-y-auto">
              <p className="px-2 py-1 text-[10px] font-eyebrow text-muted-foreground">
                {t("locale.label")}
              </p>
              {LOCALES.map((l) => (
                <button
                  key={l}
                  type="button"
                  onClick={() => setLocale(l)}
                  data-testid={`locale-${l}`}
                  className={cn(
                    "w-full text-left rounded-md px-2 py-1.5 text-sm flex items-center justify-between hover:bg-secondary",
                    locale === l && "bg-secondary font-semibold",
                  )}
                >
                  <span>{LOCALE_LABEL[l]}</span>
                  <span className="font-mono text-[10px] text-muted-foreground uppercase">{l}</span>
                </button>
              ))}
            </PopoverContent>
          </Popover>
          {isSignedIn === false && (
            <Link href="/sign-in">
              <Button variant="outline" size="sm" className="rounded-xl gap-1.5" data-testid="nav-sign-in">
                <LogIn className="w-3.5 h-3.5" /> Sign in
              </Button>
            </Link>
          )}
          {isSignedIn === true && (
            <Button
              variant="ghost"
              size="sm"
              className="rounded-xl gap-1.5"
              data-testid="nav-sign-out"
              onClick={() => signOut({ redirectUrl: basePath || "/" })}
            >
              <LogOut className="w-3.5 h-3.5" /> Sign out
            </Button>
          )}
          {user ? (
            <div className="flex items-center gap-3">
              {user.isElite && (
                <span
                  data-testid="badge-elite"
                  title={t("elite.badge")}
                  className="hidden sm:inline-flex items-center gap-1 px-2 py-1 rounded-full bg-gradient-to-r from-amber-500/20 to-orange-500/20 text-amber-700 border border-amber-500/40 font-eyebrow text-[10px]"
                >
                  <Sparkles className="w-3 h-3" /> {t("elite.badge")}
                </span>
              )}
              {!user.isElite && user.masterArchitect ? (
                <span
                  data-testid="badge-master-architect"
                  title="Master Architect — Hosted Menu unlocked"
                  className="hidden sm:inline-flex items-center gap-1 px-2 py-1 rounded-full bg-amber-500/15 text-amber-700 border border-amber-500/40 font-eyebrow text-[10px]"
                >
                  <Crown className="w-3 h-3" />
                  Master Architect
                </span>
              ) : !user.isElite && user.proArchitect ? (
                <span
                  data-testid="badge-pro-architect"
                  title="Pro Architect — your Arena reached the Tri-Role"
                  className="hidden sm:inline-flex items-center gap-1 px-2 py-1 rounded-full bg-amber-500/15 text-amber-700 border border-amber-500/40 font-eyebrow text-[10px]"
                >
                  <Sparkles className="w-3 h-3" />
                  Pro Architect
                </span>
              ) : null}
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
