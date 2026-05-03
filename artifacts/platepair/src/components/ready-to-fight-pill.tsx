import { useQueryClient } from "@tanstack/react-query";
import {
  useGetMe,
  useSetReadyToFight,
  getGetMeQueryKey,
} from "@workspace/api-client-react";
import { Swords, Eye, Loader2 } from "lucide-react";
import { useToast } from "@/hooks/use-toast";

// Participant Registration §3 — dashboard pill. Shows the caller's current
// participant status with a one-tap toggle. Hidden for guest (unclaimed)
// users since the concept only applies once they've registered.

export function ReadyToFightPill() {
  const { data: me } = useGetMe();
  const qc = useQueryClient();
  const { toast } = useToast();
  const setReady = useSetReadyToFight();

  // Hide the pill for users who haven't completed onboarding yet — for
  // guests this avoids a confusing toggle, and for freshly-claimed users
  // the OnboardingModal is the right surface for the same choice.
  if (!me || me.needsOnboarding) return null;
  const isObserver = me.participantStatus === "pending";

  async function flip() {
    const next = isObserver;
    try {
      await setReady.mutateAsync({ data: { ready: next } });
      await qc.invalidateQueries({ queryKey: getGetMeQueryKey() });
      toast({
        title: next ? "You're in! Ready to Fight." : "Switched to observing.",
        description: next
          ? "Start or join a battle anytime."
          : "You can still browse and vote.",
      });
    } catch {
      toast({
        title: "Couldn't update status",
        description: "Please try again.",
        variant: "destructive",
      });
    }
  }

  return (
    <button
      type="button"
      onClick={flip}
      disabled={setReady.isPending}
      className={`inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider px-2.5 py-1 rounded-full border transition ${
        isObserver
          ? "bg-muted text-muted-foreground border-border hover:border-primary/40"
          : "bg-primary/10 text-primary border-primary/30 hover:bg-primary/15"
      }`}
      data-testid="ready-to-fight-pill"
      title={isObserver ? "Tap to go Active" : "Tap to switch to Observer"}
    >
      {setReady.isPending ? (
        <Loader2 className="w-3 h-3 animate-spin" />
      ) : isObserver ? (
        <Eye className="w-3 h-3" />
      ) : (
        <Swords className="w-3 h-3" />
      )}
      {isObserver ? "Observing" : "Ready to Fight"}
    </button>
  );
}
