import { useEffect, useRef, useState } from "react";
import { useRoute, useLocation, useSearch, Link } from "wouter";
import { useQueryClient } from "@tanstack/react-query";
import {
  useAcceptInvite,
  getGetChallengeQueryKey,
  getListActiveChallengesQueryKey,
  getListChallengesQueryKey,
  getGetMeQueryKey,
} from "@workspace/api-client-react";
import { Button } from "@/components/ui/button";
import { useToast } from "@/hooks/use-toast";
import { useClaimGate } from "@/components/claim-gate";
import { Lock, ChefHat } from "lucide-react";

/**
 * Accept an invite link: POST /invites/:token/accept (which sets the
 * `ff_invite_<id>` cookie and optionally claims a Tri-Role slot), then
 * forward to the challenge page.
 *
 * We guard the mutation with a `firedRef` so React StrictMode's double-mount
 * does not POST twice (idempotent server-side, but extra noise otherwise).
 */
export default function InviteAccept() {
  const [, params] = useRoute("/invite/:token");
  const [, setLocation] = useLocation();
  const search = useSearch();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const token = params?.token ?? "";
  // 2-Judge spec: invites can carry `partner`, `judge_a` (Team A judge,
  // picked by the Founder), or `judge_b` (Team B judge, picked by the
  // Partner). Legacy `judge` links remain valid — server treats them as
  // `judge_a`.
  const requestedRole = (() => {
    const r = new URLSearchParams(search).get("role");
    return r === "partner" || r === "judge" || r === "judge_a" || r === "judge_b" ? r : undefined;
  })();
  const friendlyRequestedRole =
    requestedRole === "judge_a"
      ? "Team A judge"
      : requestedRole === "judge_b"
        ? "Team B judge"
        : requestedRole;
  const firedRef = useRef(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const requireClaim = useClaimGate();

  const accept = useAcceptInvite({
    mutation: {
      onSuccess: (resp) => {
        // Refresh anything that depends on the now-accessible feud + the
        // user's own role flags (proArchitect for founders only flips when
        // someone ELSE accepts, but invalidating is cheap).
        queryClient.invalidateQueries({ queryKey: getGetChallengeQueryKey(resp.challengeId) });
        queryClient.invalidateQueries({ queryKey: getListActiveChallengesQueryKey() });
        queryClient.invalidateQueries({ queryKey: getListChallengesQueryKey() });
        queryClient.invalidateQueries({ queryKey: getGetMeQueryKey() });

        if (resp.slotFilled && resp.role) {
          toast({
            title: resp.triRoleNowComplete
              ? `You're the ${resp.role} — Arena is now LIVE`
              : `You're in as ${resp.role}`,
            description: resp.triRoleNowComplete
              ? "Tri-Role complete. The 144-hour clock just started."
              : "Recruitment continues — one more slot to fill.",
          });
        } else if (requestedRole && !resp.role) {
          toast({
            title: "That slot was already taken",
            description: "You can still cook and vote — but the role is filled.",
          });
        }

        setLocation(`/challenges/${resp.challengeId}`);
      },
      onError: () => {
        setErrorMsg("This invite is invalid or has expired.");
      },
    },
  });

  useEffect(() => {
    if (!token || firedRef.current) return;
    firedRef.current = true;
    requireClaim(() => accept.mutate({ token, data: { role: requestedRole } }));
    // Intentionally only run when token changes; the mutation closure is stable.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token]);

  if (!token) {
    return (
      <div className="container mx-auto px-4 py-16 text-center max-w-md">
        <ChefHat className="w-12 h-12 mx-auto text-muted-foreground/40 mb-4" />
        <h2 className="font-display font-semibold text-2xl mb-2">Missing invite</h2>
        <p className="text-muted-foreground mb-6">No invite token in this link.</p>
        <Link href="/"><Button>Back home</Button></Link>
      </div>
    );
  }

  if (errorMsg) {
    return (
      <div className="container mx-auto px-4 py-16 text-center max-w-md">
        <Lock className="w-12 h-12 mx-auto text-muted-foreground/40 mb-4" />
        <h2 className="font-display font-semibold text-2xl mb-2">Invite not valid</h2>
        <p className="text-muted-foreground mb-6">{errorMsg}</p>
        <Link href="/"><Button>Back home</Button></Link>
      </div>
    );
  }

  return (
    <div className="container mx-auto px-4 py-16 text-center max-w-md">
      <div className="w-12 h-12 mx-auto rounded-full bg-primary/10 flex items-center justify-center mb-4">
        <Lock className="w-5 h-5 text-primary animate-pulse" />
      </div>
      <h2 className="font-display font-semibold text-2xl mb-2">
        {requestedRole ? `Claiming the ${friendlyRequestedRole} slot…` : "Joining the feud…"}
      </h2>
      <p className="text-muted-foreground">Unlocking the kitchen door.</p>
    </div>
  );
}
