import { useState } from "react";
import { Crown, ChefHat, Scale, Copy, Check, Share2, Lock, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useToast } from "@/hooks/use-toast";
import type { TriRole } from "@workspace/api-client-react";
import { cn } from "@/lib/utils";

type Slot = "founder" | "partner" | "judge_a" | "judge_b";
type InviteRole = "partner" | "judge_a" | "judge_b";

const SLOT_META: Record<Slot, { label: string; tagline: string; Icon: typeof Crown }> = {
  founder: { label: "Founder", tagline: "Built the Arena (Team A)", Icon: Crown },
  partner: { label: "Competitor", tagline: "Cooks against the Founder (Team B)", Icon: ChefHat },
  judge_a: { label: "Judge A", tagline: "Team A's judge — picked by the Founder", Icon: Scale },
  judge_b: { label: "Judge B", tagline: "Team B's judge — picked by the Competitor", Icon: Scale },
};

function buildInviteUrl(token: string, role: InviteRole): string {
  if (typeof window === "undefined") return "";
  return `${window.location.origin}${import.meta.env.BASE_URL}invite/${token}?role=${role}`;
}

// 2-Judge spec §4: each side surfaces "Invite My Competitor" and "Invite My
// Judge". The pre-written copy is tailored per slot so the founder/partner
// doesn't have to think when paste-bombing it into iMessage / WhatsApp / DMs.
function buildInviteMessage(url: string, role: InviteRole, arenaTitle?: string): string {
  const dish = arenaTitle?.trim() ? ` — "${arenaTitle.trim()}"` : "";
  if (role === "partner") {
    return `🔥 Pull up — I just opened a FineFeud Arena${dish} and I need a worthy cook to face off against me. You in? ${url}`;
  }
  if (role === "judge_a") {
    return `⚖️ I'm in a FineFeud Arena${dish} and I need YOU as MY judge — you've got my back, right? One tap, you protect Team A. ${url}`;
  }
  return `⚖️ I'm in a FineFeud Arena${dish} and I need YOU as MY judge for Team B — fair-play, no bias. One tap, you protect our side. ${url}`;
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
          <p className="text-sm text-muted-foreground leading-snug">{meta.tagline}</p>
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
            // PDF#2 §2 — no dead-end buttons. The recruiter for this slot
            // (Founder for partner/judge_a, Competitor for judge_b) is the
            // only one who holds the invite link. Everyone else gets an
            // actionable "Nudge them" button instead of a dead-end note.
            <NudgeButton slot={slot} />
          )}
        </div>
      )}
    </div>
  );
}

/**
 * 2-Judge Tri-Role panel. Drives recruitment for the FOUR slots that gate
 * Arena activation:
 *   • Team A = Founder + Judge A   (Founder picks Judge A)
 *   • Team B = Competitor + Judge B (Competitor picks Judge B)
 * Founders share invite links for partner + judge_a. Once the partner joins,
 * THEY share the judge_b invite link from this same panel.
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
  const slotsFilled = [
    triRole.founderId,
    triRole.partnerId,
    triRole.judgeId,
    triRole.judgeBId,
  ].filter(Boolean).length;
  const isComplete = slotsFilled === 4;

  // 4-segment Battle Pulse. Two segments per team so the visual stays balanced.
  const pulseSlots: Array<{ key: Slot; filled: boolean }> = [
    { key: "founder", filled: !!triRole.founderId },
    { key: "judge_a", filled: !!triRole.judgeId },
    { key: "partner", filled: !!triRole.partnerId },
    { key: "judge_b", filled: !!triRole.judgeBId },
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
            {isComplete ? "Tri-Role complete" : "Recruiting Team A vs Team B"}
          </p>
          <h2 className="font-display font-semibold text-2xl tracking-tight">
            {isComplete
              ? "Both teams locked in. The clock is running."
              : "Lock in Competitor & both Judges to start the cook-off."}
          </h2>
          {!isComplete && (
            <p className="text-sm text-muted-foreground mt-1">
              Each team picks its own judge — no bias, fair-play feud. The 144-hour lifecycle starts the moment all four slots are filled.
            </p>
          )}
        </div>
        <span
          data-testid="team-progress"
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-primary/10 text-primary font-eyebrow text-[11px]"
        >
          Battle Pulse {slotsFilled}/4
        </span>
      </div>

      <div
        data-testid="battle-pulse"
        data-slots-filled={slotsFilled}
        aria-label={`Battle Pulse: ${slotsFilled} of 4 roles filled`}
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

      {/* 2-Judge spec §4: balanced layout — Team A (Founder + Judge A) vs Team B (Competitor + Judge B). */}
      <div className="grid md:grid-cols-2 gap-4">
        <TeamColumn
          label="Team A"
          subtitle="Founder + their judge"
          slots={[
            <SlotCard
              key="founder"
              slot="founder"
              filledName={triRole.founderName}
              isMe={triRole.isFounder}
              inviteUrl={null}
              inviteMessage={null}
            />,
            <SlotCard
              key="judge_a"
              slot="judge_a"
              filledName={triRole.judgeName}
              isMe={triRole.isJudge}
              inviteUrl={
                !triRole.judgeId && triRole.isFounder && inviteToken
                  ? buildInviteUrl(inviteToken, "judge_a")
                  : null
              }
              inviteMessage={
                !triRole.judgeId && triRole.isFounder && inviteToken
                  ? buildInviteMessage(buildInviteUrl(inviteToken, "judge_a"), "judge_a", arenaTitle)
                  : null
              }
            />,
          ]}
        />
        <TeamColumn
          label="Team B"
          subtitle="Competitor + their judge"
          slots={[
            <SlotCard
              key="partner"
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
            />,
            <SlotCard
              key="judge_b"
              slot="judge_b"
              filledName={triRole.judgeBName}
              isMe={triRole.isJudgeB}
              inviteUrl={
                !triRole.judgeBId && triRole.isPartner && inviteToken
                  ? buildInviteUrl(inviteToken, "judge_b")
                  : null
              }
              inviteMessage={
                !triRole.judgeBId && triRole.isPartner && inviteToken
                  ? buildInviteMessage(buildInviteUrl(inviteToken, "judge_b"), "judge_b", arenaTitle)
                  : null
              }
            />,
          ]}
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

// PDF#2 §2 — turns the dead-end "Only X can share" note into an
// actionable nudge. Anyone can copy a pre-written DM asking the
// responsible recruiter to send the invite link from their device.
function NudgeButton({ slot }: { slot: Slot }) {
  const { toast } = useToast();
  const [nudged, setNudged] = useState(false);
  const recruiter = slot === "judge_b" ? "Competitor" : "Founder";
  const meta = SLOT_META[slot];
  const message =
    slot === "judge_b"
      ? `Hey — our FineFeud Arena needs a Judge B and only YOU (the Competitor) can send that invite link. Hit "Get Judge B" in the team panel and forward it to your judge. The clock starts the second all 4 slots fill. 🔥`
      : `Hey — our FineFeud Arena is waiting on the ${meta.label} invite, and only YOU (the Founder) can send the link. Open the team panel, hit "Get ${meta.label}", and forward it. The 144-hour cook-off starts the second all 4 slots fill. 🔥`;

  async function nudge() {
    try {
      if (typeof navigator !== "undefined" && navigator.share) {
        await navigator.share({ title: `Nudge the ${recruiter}`, text: message });
        setNudged(true);
        setTimeout(() => setNudged(false), 1500);
        return;
      }
      if (typeof navigator !== "undefined" && navigator.clipboard) {
        await navigator.clipboard.writeText(message);
        setNudged(true);
        setTimeout(() => setNudged(false), 1500);
        toast({
          title: `Nudge copied`,
          description: `Paste it to the ${recruiter} so they send the ${meta.label} invite.`,
        });
        return;
      }
    } catch {
      return;
    }
  }

  return (
    <div className="space-y-2">
      <p className="text-xs text-muted-foreground leading-snug">
        Only the <span className="font-semibold text-foreground">{recruiter}</span> can share this invite — nudge them so the Arena unlocks.
      </p>
      <Button
        type="button"
        size="sm"
        variant="outline"
        onClick={nudge}
        className="w-full rounded-xl gap-1.5 h-10"
        data-testid={`button-nudge-${slot}`}
      >
        {nudged ? <Check className="w-3.5 h-3.5" /> : <Share2 className="w-3.5 h-3.5" />}
        {nudged ? "Nudge sent" : `Nudge the ${recruiter}`}
      </Button>
    </div>
  );
}

function TeamColumn({
  label,
  subtitle,
  slots,
}: {
  label: string;
  subtitle: string;
  slots: React.ReactNode[];
}) {
  return (
    <div className="space-y-3">
      <div className="flex items-baseline justify-between">
        <h3 className="font-display font-semibold text-sm tracking-tight">{label}</h3>
        <span className="font-eyebrow text-[10px] text-muted-foreground">{subtitle}</span>
      </div>
      <div className="space-y-3">{slots}</div>
    </div>
  );
}
