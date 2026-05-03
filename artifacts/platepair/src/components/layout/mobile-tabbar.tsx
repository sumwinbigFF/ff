import { Link, useLocation } from "wouter";
import { Home as HomeIcon, Swords, Flame, LayoutDashboard } from "lucide-react";
import { cn } from "@/lib/utils";

/**
 * PDF#1 §2 + "Mobile MOST IMPORTANT" — fixed bottom tab bar mirroring
 * the 4-destination IA from the desktop navbar. Without this, mobile
 * users had no way to navigate between Hub / Battles / Feed / Architect
 * without using the browser back button (a major dead-end per PDF#2 §2).
 *
 * Hidden on `md+` since the desktop navbar already covers it. Sits
 * above the iOS safe-area inset and uses 56px+ tap targets.
 */
const TABS: Array<{
  href: string;
  label: string;
  testId: string;
  Icon: typeof HomeIcon;
  match: (path: string) => boolean;
}> = [
  { href: "/", label: "Hub", testId: "tab-arena-hub", Icon: HomeIcon, match: (p) => p === "/" },
  { href: "/battles", label: "Battles", testId: "tab-battles", Icon: Swords, match: (p) => p === "/battles" || p.startsWith("/battles/") || p.startsWith("/challenges/") },
  { href: "/feed", label: "Feed", testId: "tab-feed", Icon: Flame, match: (p) => p === "/feed" || p === "/winners" || p === "/leaderboard" },
  { href: "/architect", label: "Pro", testId: "tab-architect", Icon: LayoutDashboard, match: (p) => p === "/architect" || p === "/planner" },
];

export function MobileTabBar() {
  const [location] = useLocation();
  return (
    <nav
      aria-label="Primary"
      data-testid="mobile-tabbar"
      className="md:hidden fixed bottom-0 inset-x-0 z-40 border-t border-border bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/85 pb-[env(safe-area-inset-bottom)]"
    >
      <ul className="grid grid-cols-4">
        {TABS.map((tab) => {
          const active = tab.match(location);
          const Icon = tab.Icon;
          return (
            <li key={tab.href}>
              <Link
                href={tab.href}
                data-testid={tab.testId}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "flex flex-col items-center justify-center gap-0.5 min-h-14 px-2 pt-2 pb-1.5",
                  "text-[10px] font-eyebrow uppercase tracking-wider transition-colors",
                  active ? "text-primary" : "text-muted-foreground",
                )}
              >
                <Icon className={cn("w-5 h-5", active && "drop-shadow-[0_0_6px_hsl(var(--primary)/0.5)]")} strokeWidth={active ? 2.5 : 2} />
                <span>{tab.label}</span>
                <span
                  aria-hidden="true"
                  className={cn(
                    "h-0.5 w-6 rounded-full mt-0.5 transition-colors",
                    active ? "bg-primary" : "bg-transparent",
                  )}
                />
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
