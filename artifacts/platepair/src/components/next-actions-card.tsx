import { useRef } from "react";
import { ChefHat, Share2, ShoppingBag, Vote, Trophy, ChefHat as PartnerIcon, Scale } from "lucide-react";
import { useRecordPantryClick, type TriRole } from "@workspace/api-client-react";
import { useToast } from "@/hooks/use-toast";
import { cn } from "@/lib/utils";
import type { Phase } from "./phase-timeline";

function buildRoleInviteUrl(token: string, role: "partner" | "judge"): string {
  if (typeof window === "undefined") return "";
  return `${window.location.origin}${import.meta.env.BASE_URL}invite/${token}?role=${role}`;
}

function buildRoleInviteMessage(url: string, role: "partner" | "judge", arenaTitle: string): string {
  const dish = arenaTitle.trim() ? ` — "${arenaTitle.trim()}"` : "";
  if (role === "partner") {
    return `Pull up — I just opened a FineFeud Arena${dish} and I need a worthy cook to face off against me. ${url}`;
  }
  return `I need an unbiased judge for my FineFeud Arena${dish}. One tap, you crown the winner. ${url}`;
}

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
  triRole, inviteToken,
  onCookCompete, onShare, onScrollToVote,
}: {
  phase: Phase;
  sponsorName: string | null;
  sponsorUrl: string | null;
  challengeTitle: string;
  challengeId: number;
  // PDF spec §2: when phase==="pending", the primary tile must name the
  // specific missing slot ("Assign Partner" / "Assign Judge") and the
  // share action must use the role-tagged invite URL — not the generic one.
  triRole: TriRole;
  inviteToken: string | null;
  onCookCompete: () => void;
  onShare: () => void;
  onScrollToVote: () => void;
}) {
  const { toast } = useToast();
  const ingredientsHref =
    sponsorUrl ?? `https://www.instacart.com/store/s?k=${encodeURIComponent(challengeTitle)}`;
  const ingredientsCta = sponsorName ? `Shop ${sponsorName}` : "Shop on Instacart";
  const ingredientsSubtitle = sponsorName
    ? `1-tap shop from ${sponsorName}`
    : "Search the recipe on Instacart";

  // PDF#6 — Pantry-click revenue beacon. Idempotent server-side; we also
  // debounce to one beacon per session per challenge.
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

  // PDF spec §2: prefer the specific missing slot. We share the role-tagged
  // URL (so the invitee is auto-claimed into that slot) instead of the
  // generic Arena URL which doesn't tag a role.
  async function shareRoleInvite(role: "partner" | "judge") {
    if (!inviteToken) {
      onShare();
      return;
    }
    const url = buildRoleInviteUrl(inviteToken, role);
    const message = buildRoleInviteMessage(url, role, challengeTitle);
    const niceLabel = role === "partner" ? "Partner" : "Judge";
    try {
      if (typeof navigator !== "undefined" && navigator.share) {
        await navigator.share({ title: `Join my Arena as ${niceLabel}`, text: message, url });
        return;
      }
      if (typeof navigator !== "undefined" && navigator.clipboard) {
        await navigator.clipboard.writeText(message);
        toast({
          title: `${niceLabel} invite copied`,
          description: "Pre-written message + link is on your clipboard — paste it anywhere.",
        });
        return;
      }
    } catch {
      return;
    }
    toast({ title: "Copy this link", description: url });
  }

  const missingFounderRole: "partner" | "judge" | null =
    phase === "pending" && triRole.isFounder
      ? !triRole.partnerId ? "partner" : !triRole.judgeId ? "judge" : null
      : null;

  const pendingPrimary: PrimaryAction =
    missingFounderRole === "partner"
      ? {
          icon: PartnerIcon,
          title: "Assign Partner",
          subtitle: "Send the role-tagged link to lock in your Partner",
          cta: "Share invite",
          onClick: () => { void shareRoleInvite("partner"); },
        }
      : missingFounderRole === "judge"
        ? {
            icon: Scale,
            title: "Assign Judge",
            subtitle: "Send the role-tagged link to lock in your Judge",
            cta: "Share invite",
            onClick: () => { void shareRoleInvite("judge"); },
          }
        : {
            icon: Share2,
            title: "Awaiting Tri-Role",
            subtitle: triRole.isFounder
              ? "All slots filled — clock starts on activation"
              : "The Founder is recruiting Partner & Judge",
            cta: "Share arena",
            onClick: onShare,
          };

  const primary: PrimaryAction =
    phase === "pending"
      ? pendingPrimary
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
