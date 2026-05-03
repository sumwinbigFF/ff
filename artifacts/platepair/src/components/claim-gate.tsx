import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { useUser, useSignIn, useClerk } from "@clerk/react";
import { useQueryClient } from "@tanstack/react-query";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useToast } from "@/hooks/use-toast";
import { Sparkles, Mail, Loader2, Ticket } from "lucide-react";

// PDF#6 — Action gate. Submit / Vote / Blurb / Complete-Vibe-Plan / Bagel /
// Eclair / Survey / Source-link / Offer / Invite all route through this
// provider. Guests get a bottom-sheet style dialog with two clear options
// — Continue with Google (one-tap OAuth) or Continue with Email (Clerk's
// hosted form). Signed-in users hit the original action immediately.
// On first sign-in we POST /api/users/claim so the Clerk identity is
// stamped onto the existing ff_uid row (no progress lost).

type RequireClaim = (action: () => void) => void;

const ClaimGateContext = createContext<RequireClaim>(() => {});

export function useClaimGate(): RequireClaim {
  return useContext(ClaimGateContext);
}

const basePath = import.meta.env.BASE_URL.replace(/\/$/, "");

async function claimAccount(): Promise<boolean> {
  try {
    const r = await fetch(`${basePath}/api/users/claim`, {
      method: "POST",
      credentials: "include",
    });
    return r.ok;
  } catch {
    return false;
  }
}

export function ClaimGateProvider({ children }: { children: ReactNode }) {
  const { isLoaded, isSignedIn } = useUser();
  const { signIn } = useSignIn();
  const { openSignIn } = useClerk();
  const qc = useQueryClient();
  const { toast } = useToast();
  const [open, setOpen] = useState(false);
  const [claimed, setClaimed] = useState(false);
  const [oauthBusy, setOauthBusy] = useState(false);
  const [showInvite, setShowInvite] = useState(false);
  const [inviteCode, setInviteCode] = useState("");
  const [inviteBusy, setInviteBusy] = useState(false);
  const [inviteApplied, setInviteApplied] = useState(false);
  const pendingRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    if (!isLoaded) return;
    if (!isSignedIn) {
      // Sign-out / account switch: drop the claimed flag so the next
      // sign-in re-runs the claim flow against the new identity.
      if (claimed) setClaimed(false);
      return;
    }
    if (claimed) return;
    claimAccount().then((ok) => {
      qc.invalidateQueries();
      const action = pendingRef.current;
      pendingRef.current = null;
      setOpen(false);
      if (!ok) {
        if (action) {
          toast({
            title: "Could not link your account",
            description: "Please refresh and try again.",
            variant: "destructive",
          });
        }
        // Leave claimed=false so the next privileged action retries.
        return;
      }
      setClaimed(true);
      if (action) action();
    });
  }, [isLoaded, isSignedIn, claimed, qc, toast]);

  const require = useCallback<RequireClaim>(
    (action) => {
      if (!isLoaded) return;
      if (isSignedIn) {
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

  async function continueWithGoogle() {
    if (!signIn) return;
    // Popup-only: a top-level redirect would tear down the React tree and
    // lose the queued action in pendingRef, breaking the "sign in then
    // auto-complete your Vote/Submit" promise. If the popup is blocked we
    // tell the user — Continue with Email opens an in-page Clerk modal
    // and is always safe.
    const popup = window.open(
      "about:blank",
      "ff-google-auth",
      "width=520,height=640,menubar=no,toolbar=no,location=no",
    );
    if (!popup || popup.closed) {
      toast({
        title: "Allow popups for Google sign-in",
        description: "Your browser blocked the Google window. Use Continue with Email, or enable popups for this site and try again.",
        variant: "destructive",
      });
      return;
    }
    setOauthBusy(true);
    try {
      await signIn.sso({
        strategy: "oauth_google",
        popup,
        redirectUrl: `${basePath || ""}/sso-callback`,
        redirectCallbackUrl: window.location.href,
      });
      // Popup-mode resolves on success; useUser flips → the claim+replay
      // useEffect above fires automatically.
    } catch {
      try { popup.close(); } catch { /* noop */ }
      toast({
        title: "Google sign-in failed",
        description: "Try Continue with Email instead.",
        variant: "destructive",
      });
    } finally {
      setOauthBusy(false);
    }
  }

  function continueWithEmail() {
    setOpen(false);
    // No forceRedirectUrl: Clerk's modal closes in-place on success and
    // leaves the React tree mounted, so pendingRef survives. Passing a
    // forceRedirectUrl would trigger a full window.location.assign and
    // wipe the queued action.
    openSignIn({});
  }

  // Manual invite-code path. Same backend as ?ref= URL capture — the
  // session middleware just stamps the value into the ref cookie, so any
  // referrer-credit logic that reads getReferralCookie() works
  // automatically. Lets users redeem codes shared via DM/text without a
  // full URL.
  async function applyInviteCode() {
    const code = inviteCode.trim();
    if (!code || inviteBusy) return;
    setInviteBusy(true);
    try {
      const r = await fetch(
        `${basePath}/api/users/me?ref=${encodeURIComponent(code)}`,
        { credentials: "include" },
      );
      if (!r.ok) throw new Error("bad response");
      setInviteApplied(true);
      toast({
        title: "Invite code attached",
        description: "We'll credit your friend when you finish signing in.",
      });
    } catch {
      toast({
        title: "Could not apply that code",
        description: "Double-check the code with whoever invited you.",
        variant: "destructive",
      });
    } finally {
      setInviteBusy(false);
    }
  }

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
        <DialogContent
          className="max-w-md sm:rounded-2xl rounded-t-2xl rounded-b-none sm:rounded-b-2xl fixed bottom-0 left-0 right-0 sm:relative sm:bottom-auto sm:left-auto sm:right-auto sm:mx-auto translate-x-0 sm:translate-x-[-50%] sm:translate-y-[-50%] sm:top-1/2 sm:left-1/2"
          data-testid="claim-gate-dialog"
        >
          <DialogHeader>
            <DialogTitle className="font-display text-xl flex items-center gap-2">
              <Sparkles className="w-5 h-5 text-primary" />
              Lock in your progress
            </DialogTitle>
            <DialogDescription>
              Keep your points, badges, and arenas across devices. We'll pick
              up exactly where you left off.
            </DialogDescription>
          </DialogHeader>
          <div className="flex flex-col gap-2 pt-2">
            <Button
              variant="outline"
              className="rounded-xl h-11 justify-center gap-2"
              onClick={continueWithGoogle}
              disabled={oauthBusy || !signIn}
              data-testid="claim-gate-google"
            >
              {oauthBusy ? <Loader2 className="w-4 h-4 animate-spin" /> : (
                <svg viewBox="0 0 24 24" className="w-4 h-4" aria-hidden="true">
                  <path fill="#4285F4" d="M22.5 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.22-4.74 3.22-8.32z"/>
                  <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.99.66-2.25 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84A11 11 0 0 0 12 23z"/>
                  <path fill="#FBBC05" d="M5.84 14.1c-.22-.66-.34-1.36-.34-2.1s.12-1.44.34-2.1V7.06H2.18A11 11 0 0 0 1 12c0 1.78.43 3.46 1.18 4.94l3.66-2.84z"/>
                  <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1A11 11 0 0 0 2.18 7.06l3.66 2.84C6.71 7.31 9.14 5.38 12 5.38z"/>
                </svg>
              )}
              Continue with Google
            </Button>
            <Button
              className="rounded-xl h-11 justify-center gap-2 font-semibold"
              onClick={continueWithEmail}
              data-testid="claim-gate-email"
            >
              <Mail className="w-4 h-4" />
              Continue with Email
            </Button>
            <p className="text-[11px] text-muted-foreground text-center mt-1">
              Free forever. No spam. Your guest progress stays attached.
            </p>
            <div className="border-t border-border/60 pt-2 mt-1">
              {!showInvite && !inviteApplied && (
                <button
                  type="button"
                  className="text-xs text-muted-foreground hover:text-foreground inline-flex items-center gap-1.5 mx-auto"
                  onClick={() => setShowInvite(true)}
                  data-testid="claim-gate-invite-toggle"
                >
                  <Ticket className="w-3.5 h-3.5" />
                  Did someone invite you? Paste their code
                </button>
              )}
              {inviteApplied && (
                <p className="text-xs text-primary text-center inline-flex items-center justify-center gap-1.5 w-full">
                  <Ticket className="w-3.5 h-3.5" />
                  Invite code attached — finish signing in to credit your friend.
                </p>
              )}
              {showInvite && !inviteApplied && (
                <div className="flex gap-2 items-center">
                  <Input
                    value={inviteCode}
                    onChange={(e) => setInviteCode(e.target.value)}
                    placeholder="Paste invite code"
                    className="h-9 text-sm"
                    data-testid="claim-gate-invite-input"
                    autoFocus
                    onKeyDown={(e) => {
                      if (e.key === "Enter") applyInviteCode();
                    }}
                  />
                  <Button
                    type="button"
                    size="sm"
                    variant="secondary"
                    className="h-9 rounded-lg shrink-0"
                    onClick={applyInviteCode}
                    disabled={!inviteCode.trim() || inviteBusy}
                    data-testid="claim-gate-invite-apply"
                  >
                    {inviteBusy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : "Apply"}
                  </Button>
                </div>
              )}
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </ClaimGateContext.Provider>
  );
}
