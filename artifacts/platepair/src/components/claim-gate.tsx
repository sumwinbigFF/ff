import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { useUser, SignInButton, SignUpButton } from "@clerk/react";
import { useQueryClient } from "@tanstack/react-query";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Sparkles } from "lucide-react";

// PDF#6 — Action gate. Submit / Vote / Blurb / Complete-Vibe-Plan all
// route through this provider. Guests get a sign-in dialog before the
// mutation fires; signed-in users hit the original action immediately.
// On first sign-in we POST /api/users/claim so the Clerk identity is
// stamped onto the existing ff_uid row (no progress lost).

type RequireClaim = (action: () => void) => void;

const ClaimGateContext = createContext<RequireClaim>(() => {});

export function useClaimGate(): RequireClaim {
  return useContext(ClaimGateContext);
}

const basePath = import.meta.env.BASE_URL.replace(/\/$/, "");

async function claimAccount(): Promise<{ linkedUserId?: string; alreadyClaimed?: boolean }> {
  try {
    const r = await fetch(`${basePath}/api/users/claim`, {
      method: "POST",
      credentials: "include",
    });
    if (!r.ok) return {};
    return (await r.json()) as { linkedUserId?: string; alreadyClaimed?: boolean };
  } catch {
    /* claim is best-effort; sessionMiddleware also self-heals via clerk_user_id lookup */
    return {};
  }
}

export function ClaimGateProvider({ children }: { children: ReactNode }) {
  const { isLoaded, isSignedIn } = useUser();
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [claimed, setClaimed] = useState(false);
  const pendingRef = useRef<(() => void) | null>(null);

  // PDF#6 — Whenever Clerk reports a signed-in session and we have not yet
  // claimed in this browser session, POST /api/users/claim. This handles
  // BOTH the first-sign-in transition (from the dialog) AND the user who
  // arrives at the app already signed in from a previous visit. The claim
  // route is idempotent on the server, and sessionMiddleware self-heals
  // ff_uid → clerk_user_id mappings even before this ever fires.
  useEffect(() => {
    if (!isLoaded || !isSignedIn || claimed) return;
    setClaimed(true);
    claimAccount().then(() => {
      qc.invalidateQueries();
      const action = pendingRef.current;
      pendingRef.current = null;
      setOpen(false);
      if (action) action();
    });
  }, [isLoaded, isSignedIn, claimed, qc]);

  const require = useCallback<RequireClaim>(
    (action) => {
      if (!isLoaded) return;
      if (isSignedIn) {
        // Wait for claim to land before running privileged actions, so
        // server-side reads see the canonical (linked) ff_uid row.
        if (!claimed) {
          pendingRef.current = action;
          return;
        }
        action();
        return;
      }
      pendingRef.current = action;
      setOpen(true);
    },
    [isLoaded, isSignedIn, claimed],
  );

  return (
    <ClaimGateContext.Provider value={require}>
      {children}
      <Dialog
        open={open}
        onOpenChange={(o) => {
          setOpen(o);
          if (!o) pendingRef.current = null;
        }}
      >
        <DialogContent className="max-w-md" data-testid="claim-gate-dialog">
          <DialogHeader>
            <DialogTitle className="font-display text-xl flex items-center gap-2">
              <Sparkles className="w-5 h-5 text-primary" />
              Lock in your progress
            </DialogTitle>
            <DialogDescription>
              Create a free FineFeud account (or sign in) to keep your points,
              badges, and arenas across devices. We'll pick up right where you
              left off.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="flex flex-col sm:flex-row gap-2 sm:justify-end">
            <SignInButton mode="modal">
              <Button variant="outline" className="rounded-xl" data-testid="claim-gate-sign-in">
                Sign in
              </Button>
            </SignInButton>
            <SignUpButton mode="modal">
              <Button className="rounded-xl font-semibold" data-testid="claim-gate-sign-up">
                Create account
              </Button>
            </SignUpButton>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </ClaimGateContext.Provider>
  );
}
