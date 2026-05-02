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

function SlotCard({
  slot,
  filledName,
  isMe,
  inviteUrl,
}: {
  slot: Slot;
  filledName: string | null;
  isMe: boolean;
  inviteUrl: string | null;
}) {
  const { toast } = useToast();
  const [copied, setCopied] = useState(false);
  const meta = SLOT_META[slot];
  const Icon = meta.Icon;
  const isFilled = !!filledName;

  async function copyLink() {
    if (!inviteUrl) return;
    try {
      if (typeof navigator !== "undefined" && navigator.share) {
        await navigator.share({ title: `Join my Arena as ${meta.label}`, url: inviteUrl });
        return;
      }
      if (typeof navigator !== "undefined" && navigator.clipboard) {
        await navigator.clipboard.writeText(inviteUrl);
        setCopied(true);
        setTimeout(() => setCopied(false), 1500);
        toast({ title: `${meta.label} invite copied`, description: "Share it with the friend you want to fill this slot." });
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
          {inviteUrl ? (
            <div className="flex gap-2">
              <Input
                readOnly
                value={inviteUrl}
                onFocus={(e) => e.currentTarget.select()}
                className="font-mono text-[11px] bg-card"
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
                {copied ? "Copied" : "Copy"}
              </Button>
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
  className,
}: {
  triRole: TriRole;
  inviteToken: string | null; // server only sets this for founders
  className?: string;
}) {
  const slotsFilled = [triRole.founderId, triRole.partnerId, triRole.judgeId].filter(Boolean).length;
  const isComplete = slotsFilled === 3;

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
          Team {slotsFilled}/3
        </span>
      </div>

      <div className="grid sm:grid-cols-3 gap-4">
        <SlotCard
          slot="founder"
          filledName={triRole.founderName}
          isMe={triRole.isFounder}
          inviteUrl={null}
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
