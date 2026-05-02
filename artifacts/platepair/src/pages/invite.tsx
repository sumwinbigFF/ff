import { useEffect, useRef, useState } from "react";
import { useRoute, useLocation, Link } from "wouter";
import { useQueryClient } from "@tanstack/react-query";
import {
  useAcceptInvite,
  getGetChallengeQueryKey,
  getListActiveChallengesQueryKey,
  getListChallengesQueryKey,
} from "@workspace/api-client-react";
import { Button } from "@/components/ui/button";
import { Lock, ChefHat } from "lucide-react";

/**
 * Accept an invite link: POST /invites/:token/accept (which sets the
 * `ff_invite_<id>` cookie), then forward to the challenge page.
 *
 * We guard the mutation with a `firedRef` so React StrictMode's double-mount
 * does not POST twice (idempotent server-side, but extra noise otherwise).
 */
export default function InviteAccept() {
  const [, params] = useRoute("/invite/:token");
  const [, setLocation] = useLocation();
  const queryClient = useQueryClient();
  const token = params?.token ?? "";
  const firedRef = useRef(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const accept = useAcceptInvite({
    mutation: {
      onSuccess: (resp) => {
        // Invalidate any cached challenge / list queries so the now-accessible
        // private feud refetches with full data.
        queryClient.invalidateQueries({ queryKey: getGetChallengeQueryKey(resp.challengeId) });
        queryClient.invalidateQueries({ queryKey: getListActiveChallengesQueryKey() });
        queryClient.invalidateQueries({ queryKey: getListChallengesQueryKey() });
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
    accept.mutate({ token });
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
      <h2 className="font-display font-semibold text-2xl mb-2">Joining the feud…</h2>
      <p className="text-muted-foreground">Unlocking the kitchen door.</p>
    </div>
  );
}
