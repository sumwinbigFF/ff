import { useRef } from "react";
import { ChefHat, Share2, ShoppingBag, Vote, Trophy } from "lucide-react";
import { useRecordPantryClick } from "@workspace/api-client-react";
import { cn } from "@/lib/utils";
import type { Phase } from "./phase-timeline";

/**
 * The "exactly 3 curated next steps" panel from the FineFeud Battle Engine spec.
 * Cognitive-overload guard: never more than 3 tiles, regardless of phase.
 *
 *   1. Phase-primary action  (Cook & Compete | Vote in The Duel | See the winner)
 *   2. Share & Recruit       (always available)
 *   3. Get Ingredients       (sponsor URL or Instacart fallback)
 */
export function NextActionsCard({
  phase, sponsorName, sponsorUrl, challengeTitle, challengeId,
  onCookCompete, onShare, onScrollToVote,
}: {
  phase: Phase;
  sponsorName: string | null;
  sponsorUrl: string | null;
  challengeTitle: string;
  challengeId: number;
  onCookCompete: () => void;
  onShare: () => void;
  onScrollToVote: () => void;
}) {
  const ingredientsHref =
    sponsorUrl ?? `https://www.instacart.com/store/s?k=${encodeURIComponent(challengeTitle)}`;
  const ingredientsCta = sponsorName ? `Shop ${sponsorName}` : "Shop on Instacart";
  const ingredientsSubtitle = sponsorName
    ? `1-tap shop from ${sponsorName}`
    : "Search the recipe on Instacart";

  // PDF#6 — Pantry click is a conversion-to-revenue event. Fire-and-forget
  // beacon to /api/events/pantry-click; the backend is idempotent per
  // (user, challenge) so multiple clicks are safe. Debounced to one
  // beacon per session per challenge so a confused double-tap doesn't
  // inflate the funnel even before it hits the server.
  const pantryClick = useRecordPantryClick();
  const beaconedRef = useRef(false);
  const fireBeacon = () => {
    if (beaconedRef.current) return;
    beaconedRef.current = true;
    pantryClick.mutate({ data: { challengeId } });
  };

  type PrimaryAction = {
    icon: typeof ChefHat;
    title: string;
    subtitle: string;
    cta: string;
    onClick: () => void;
  };

  const primary: PrimaryAction =
    phase === "pending"
      ? {
          icon: Share2,
          title: "Recruit your Tri-Role",
          subtitle: "Fill Partner & Judge to start the clock",
          cta: "Share invite",
          onClick: onShare,
        }
    : phase === "prep"
      ? {
          icon: ChefHat,
          title: "Cook & Compete",
          subtitle: "Submit your plate to join the battle",
          cta: "Submit a plate",
          onClick: onCookCompete,
        }
      : phase === "voting"
        ? {
            icon: Vote,
            title: "Vote in The Duel",
            subtitle: "Pick the winning plate before voting closes",
            cta: "Jump to The Duel",
            onClick: onScrollToVote,
          }
        : {
            icon: Trophy,
            title: "See the winner",
            subtitle: phase === "closed" ? "Arena is closed — verdict in" : "Voting is locked — verdict in",
            cta: "View results",
            onClick: onScrollToVote,
          };

  return (
    <div className="bg-secondary/40 rounded-2xl border border-border p-5 space-y-3">
      <div className="flex items-center justify-between">
        <span className="font-eyebrow text-[10px] text-muted-foreground">Your next move</span>
        <span className="font-eyebrow text-[10px] text-muted-foreground">3 of 3</span>
      </div>
      <div className="space-y-2.5">
        <ActionTile
          icon={primary.icon}
          accent="primary"
          title={primary.title}
          subtitle={primary.subtitle}
          cta={primary.cta}
          onClick={primary.onClick}
        />
        <ActionTile
          icon={Share2}
          accent="muted"
          title="Share & Recruit"
          subtitle="Invite friends to cook against you"
          cta="Copy invite"
          onClick={onShare}
        />
        <ActionTile
          icon={ShoppingBag}
          accent={sponsorName ? "accent" : "muted"}
          title="Get Ingredients"
          subtitle={ingredientsSubtitle}
          cta={ingredientsCta}
          href={ingredientsHref}
          onBeacon={fireBeacon}
        />
      </div>
    </div>
  );
}

function ActionTile({
  icon: Icon, accent, title, subtitle, cta, onClick, href, onBeacon,
}: {
  icon: typeof ChefHat;
  accent: "primary" | "accent" | "muted";
  title: string;
  subtitle: string;
  cta: string;
  onClick?: () => void;
  href?: string;
  onBeacon?: () => void;
}) {
  const accentBg =
    accent === "primary"
      ? "bg-primary/10 text-primary"
      : accent === "accent"
        ? "bg-accent/15 text-accent"
        : "bg-muted text-muted-foreground";
  const ctaBg =
    accent === "accent"
      ? "bg-accent text-accent-foreground"
      : accent === "primary"
        ? "bg-primary text-primary-foreground"
        : "bg-foreground text-background";

  const inner = (
    <div className="w-full flex items-center gap-3 p-3 rounded-xl border border-border bg-card group-hover:border-primary/40 group-hover:bg-card/80 transition-colors">
      <div className={cn("w-10 h-10 rounded-xl flex items-center justify-center shrink-0", accentBg)}>
        <Icon className="w-5 h-5" />
      </div>
      <div className="flex-1 min-w-0 text-left">
        <p className="font-display font-semibold text-sm leading-tight truncate">{title}</p>
        <p className="text-[11px] text-muted-foreground truncate">{subtitle}</p>
      </div>
      <span
        className={cn(
          "shrink-0 text-xs font-semibold px-2.5 py-1 rounded-full whitespace-nowrap",
          ctaBg,
        )}
      >
        {cta}
      </span>
    </div>
  );

  if (href) {
    return (
      <a
        href={href}
        target="_blank"
        rel="noopener noreferrer sponsored"
        onClick={onBeacon}
        onAuxClick={onBeacon}
        className="group block focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 rounded-xl"
        aria-label={`${title} — ${cta}`}
        data-testid={`tile-${title.toLowerCase().replace(/\s+/g, "-")}`}
      >
        {inner}
      </a>
    );
  }

  return (
    <button
      type="button"
      onClick={onClick}
      className="group block w-full focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 rounded-xl"
      aria-label={`${title} — ${cta}`}
    >
      {inner}
    </button>
  );
}
