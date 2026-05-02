import { useState } from "react";
import { Crown, ChefHat, Scale, Copy, Check, Share2, Lock, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useToast } from "@/hooks/use-toast";
import type { TriRole } from "@workspace/api-client-react";
import { cn } from "@/lib/utils";

type Slot = "founder" | "partner" | "judge";

const SLOT_META: Record<Slot, { label: string; tagline: string; Icon: typeof Crown }> = {
  founder: { label: "Founder", tagline: "Built the Arena", Icon: Crown },
  partner: { label: "Partner", tagline: "Cooks against the Founder", Icon: ChefHat },
  judge: { label: "Judge", tagline: "Calls the winner", Icon: Scale },
};

function buildInviteUrl(token: string, role: "partner" | "judge"): string {
  if (typeof window === "undefined") return "";
  return `${window.location.origin}${import.meta.env.BASE_URL}invite/${token}?role=${role}`;
}

// PDF spec §5: "surface a 'Get Partner' or 'Get Judge' button with a
// pre-written, fun invite message." We package the URL with copy that's ready
// to paste into iMessage / WhatsApp / DMs so the founder doesn't have to think.
function buildInviteMessage(url: string, role: "partner" | "judge", arenaTitle?: string): string {
  const dish = arenaTitle?.trim() ? ` — "${arenaTitle.trim()}"` : "";
  if (role === "partner") {
    return `🔥 Pull up — I just opened a FineFeud Arena${dish} and I need a worthy cook to face off against me. You in? ${url}`;
  }
  return `⚖️ I need an unbiased judge for my FineFeud Arena${dish}. One tap, you crown the winner. Got you? ${url}`;
}

function SlotCard({
  slot,
  filledName,
  isMe,
  inviteUrl,
  inviteMessage,
}: {
  slot: Slot;
  filledName: string | null;
  isMe: boolean;
  inviteUrl: string | null;
  inviteMessage: string | null;
}) {
  const { toast } = useToast();
  const [copied, setCopied] = useState(false);
  const meta = SLOT_META[slot];
  const Icon = meta.Icon;
  const isFilled = !!filledName;

  async function copyLink() {
    if (!inviteUrl || !inviteMessage) return;
    try {
      // Native share: hand over the pre-written message + url so the user can
      // pick any app and the body is already written. iOS share sheet picks
      // text+url cleanly; Android composes them in supported apps.
      if (typeof navigator !== "undefined" && navigator.share) {
        await navigator.share({
          title: `Join my Arena as ${meta.label}`,
          text: inviteMessage,
          url: inviteUrl,
        });
        return;
      }
      if (typeof navigator !== "undefined" && navigator.clipboard) {
        await navigator.clipboard.writeText(inviteMessage);
        setCopied(true);
        setTimeout(() => setCopied(false), 1500);
        toast({
          title: `${meta.label} invite copied`,
          description: "Pre-written message + link is on your clipboard — paste it anywhere.",
        });
        return;
      }
    } catch {
      // user cancelled share — silent
      return;
    }
    toast({ title: "Copy this link", description: inviteUrl });
  }

  return (
    <div
      data-testid={`slot-${slot}`}
      data-filled={isFilled ? "true" : "false"}
      className={cn(
        "rounded-2xl border p-5 flex flex-col gap-3 min-h-[180px] recipe-shadow",
        isFilled
          ? "bg-card border-border"
          : "bg-secondary/40 border-dashed border-foreground/20",
      )}
    >
      <div className="flex items-center justify-between gap-2">
        <span className="font-eyebrow text-[10px] text-muted-foreground inline-flex items-center gap-1.5">
          <Icon className={cn("w-3.5 h-3.5", isFilled ? "text-primary" : "text-muted-foreground/70")} />
          {meta.label}
        </span>
        {isFilled ? (
          <span className="inline-flex items-center gap-1 text-[10px] font-eyebrow text-primary">
            <Check className="w-3 h-3" /> Filled
          </span>
        ) : (
          <span className="inline-flex items-center gap-1 text-[10px] font-eyebrow text-muted-foreground/70">
            <Lock className="w-3 h-3" /> Open
          </span>
        )}
      </div>

      {isFilled ? (
        <div className="space-y-1">
          <p
            className="font-display font-semibold text-xl leading-tight truncate"
            data-testid={`slot-${slot}-name`}
          >
            {filledName}
            {isMe && <span className="text-primary/80 text-sm ml-1.5">(you)</span>}
          </p>
          <p className="text-xs text-muted-foreground">{meta.tagline}</p>
        </div>
      ) : (
        <div className="flex-1 flex flex-col justify-between gap-3">
          <p className="text-sm text-muted-foreground leading-snug">
            {meta.tagline}. Send the role-tagged link to lock in your {meta.label.toLowerCase()}.
          </p>
          {inviteUrl && inviteMessage ? (
            <div className="space-y-2">
              <div
                className="text-[11px] leading-snug bg-card border rounded-xl p-2.5 text-foreground/80"
                data-testid={`message-invite-${slot}`}
              >
                {inviteMessage}
              </div>
              <div className="flex gap-2">
                <Input
                  readOnly
                  value={inviteUrl}
                  onFocus={(e) => e.currentTarget.select()}
                  className="font-mono text-[10px] bg-card"
                  data-testid={`input-invite-${slot}`}
                />
                <Button
                  type="button"
                  size="sm"
                  variant="default"
                  onClick={copyLink}
                  className="shrink-0 rounded-xl gap-1.5"
                  data-testid={`button-copy-${slot}`}
                >
                  {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  {copied ? "Copied" : `Get ${meta.label}`}
                </Button>
              </div>
            </div>
          ) : (
            <p className="text-xs text-muted-foreground italic">
              Only the Founder can share invite links for this Arena.
            </p>
          )}
        </div>
      )}
    </div>
  );
}

/**
 * Tri-Role panel. Drives recruitment for the three slots that gate Arena
 * activation. Founders get role-tagged share URLs for the empty slots; non-
 * founders see the slots in read-only mode (their access is what triggered
 * the page render in the first place — they don't need an invite link).
 */
export function TeamView({
  triRole,
  inviteToken,
  arenaTitle,
  className,
}: {
  triRole: TriRole;
  inviteToken: string | null; // server only sets this for founders
  arenaTitle?: string;
  className?: string;
}) {
  const slotsFilled = [triRole.founderId, triRole.partnerId, triRole.judgeId].filter(Boolean).length;
  const isComplete = slotsFilled === 3;
  // PDF spec §5: "Battle Pulse indicator at the top of the Arena page that
  // fills up as the Tri-Role is populated." Three segments, one per slot,
  // animated fill so the founder gets visual feedback as friends accept.
  const pulseSlots: Array<{ key: Slot; filled: boolean }> = [
    { key: "founder", filled: !!triRole.founderId },
    { key: "partner", filled: !!triRole.partnerId },
    { key: "judge", filled: !!triRole.judgeId },
  ];

  return (
    <section
      data-testid="team-view"
      data-slots-filled={slotsFilled}
      className={cn("space-y-5", className)}
    >
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="font-eyebrow text-[11px] text-primary inline-flex items-center gap-2 mb-1.5">
            <Sparkles className="w-3 h-3" />
            {isComplete ? "Tri-Role complete" : "Recruiting the Tri-Role"}
          </p>
          <h2 className="font-display font-semibold text-2xl tracking-tight">
            {isComplete
              ? "Team locked in. The clock is running."
              : "Lock in your Partner & Judge to start the cook-off."}
          </h2>
          {!isComplete && triRole.isFounder && (
            <p className="text-sm text-muted-foreground mt-1">
              Share each role&rsquo;s invite link with one friend. The 144-hour lifecycle starts the moment all three slots are filled.
            </p>
          )}
        </div>
        <span
          data-testid="team-progress"
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-primary/10 text-primary font-eyebrow text-[11px]"
        >
          Battle Pulse {slotsFilled}/3
        </span>
      </div>

      <div
        data-testid="battle-pulse"
        data-slots-filled={slotsFilled}
        aria-label={`Battle Pulse: ${slotsFilled} of 3 roles filled`}
        className="flex gap-1.5"
      >
        {pulseSlots.map((seg) => (
          <div
            key={seg.key}
            data-testid={`pulse-${seg.key}`}
            data-filled={seg.filled ? "true" : "false"}
            className={cn(
              "h-2 flex-1 rounded-full transition-colors duration-500",
              seg.filled ? "bg-primary" : "bg-secondary",
            )}
          />
        ))}
      </div>

      <div className="grid sm:grid-cols-3 gap-4">
        <SlotCard
          slot="founder"
          filledName={triRole.founderName}
          isMe={triRole.isFounder}
          inviteUrl={null}
          inviteMessage={null}
        />
        <SlotCard
          slot="partner"
          filledName={triRole.partnerName}
          isMe={triRole.isPartner}
          inviteUrl={
            !triRole.partnerId && triRole.isFounder && inviteToken
              ? buildInviteUrl(inviteToken, "partner")
              : null
          }
          inviteMessage={
            !triRole.partnerId && triRole.isFounder && inviteToken
              ? buildInviteMessage(buildInviteUrl(inviteToken, "partner"), "partner", arenaTitle)
              : null
          }
        />
        <SlotCard
          slot="judge"
          filledName={triRole.judgeName}
          isMe={triRole.isJudge}
          inviteUrl={
            !triRole.judgeId && triRole.isFounder && inviteToken
              ? buildInviteUrl(inviteToken, "judge")
              : null
          }
          inviteMessage={
            !triRole.judgeId && triRole.isFounder && inviteToken
              ? buildInviteMessage(buildInviteUrl(inviteToken, "judge"), "judge", arenaTitle)
              : null
          }
        />
      </div>

      {isComplete && triRole.isFounder && (
        <div
          data-testid="pro-architect-note"
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-2xl bg-amber-500/10 text-amber-700 border border-amber-500/30"
        >
          <Share2 className="w-4 h-4" />
          <p className="text-sm">
            <span className="font-semibold">Pro Architect unlocked</span> — your profile now shows the Pro Architect badge.
          </p>
        </div>
      )}
    </section>
  );
}
