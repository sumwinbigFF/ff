import { useEffect } from "react";
import { Switch, Route, Router as WouterRouter, useLocation } from "wouter";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ClerkProvider, SignIn, SignUp, AuthenticateWithRedirectCallback } from "@clerk/react";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import { Navbar } from "@/components/layout/navbar";
import { MobileTabBar } from "@/components/layout/mobile-tabbar";
import { I18nProvider } from "@/lib/i18n";
import { ClaimGateProvider } from "@/components/claim-gate";
import { OnboardingModal } from "@/components/onboarding-modal";
import Home from "@/pages/home";
import ChallengeDetail from "@/pages/challenge";
import Leaderboard from "@/pages/leaderboard";
import Winners from "@/pages/winners";
import InviteAccept from "@/pages/invite";
import ArchitectDashboard from "@/pages/architect";
import FeedPage from "@/pages/feed";
import PlannerPage from "@/pages/planner";
import BattlesPage from "@/pages/battles";
import Profile from "@/pages/profile";
import Outings from "@/pages/outings";
import OutingDetail from "@/pages/outing-detail";
import NotFound from "@/pages/not-found";

const queryClient = new QueryClient({
  defaultOptions: {
    queries: { retry: 1, refetchOnWindowFocus: false },
  },
});

const basePath = import.meta.env.BASE_URL.replace(/\/$/, "");
const clerkPubKey = import.meta.env.VITE_CLERK_PUBLISHABLE_KEY;
const clerkProxyUrl = import.meta.env.VITE_CLERK_PROXY_URL;

// Referral capture bridge — see PDF#3 §1+§5. The /api endpoint is what
// reads ?ref=, so forward once on landing, then strip from the URL.
function useReferralCapture() {
  const [location] = useLocation();
  useEffect(() => {
    if (typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);
    const ref = params.get("ref");
    if (!ref) return;
    fetch(`${basePath}/api/users/me?ref=${encodeURIComponent(ref)}`, {
      credentials: "include",
    }).catch(() => { /* best-effort */ });
    params.delete("ref");
    const remaining = params.toString();
    const cleanUrl =
      window.location.pathname + (remaining ? `?${remaining}` : "") + window.location.hash;
    window.history.replaceState({}, "", cleanUrl);
  }, [location]);
}

function SignInPage() {
  return (
    <div className="flex min-h-[calc(100dvh-4rem)] items-center justify-center bg-background px-4 py-12">
      <SignIn routing="path" path={`${basePath}/sign-in`} signUpUrl={`${basePath}/sign-up`} />
    </div>
  );
}

// PDF#6 — Clerk OAuth (Google) round-trips through this route. The
// AuthenticateWithRedirectCallback component hands the URL back to Clerk
// to finalize the session, then forwards to the origin page so the
// claim-gate's pending action can replay seamlessly.
function SSOCallbackPage() {
  return (
    <div className="flex min-h-[calc(100dvh-4rem)] items-center justify-center">
      <AuthenticateWithRedirectCallback
        signInFallbackRedirectUrl={basePath || "/"}
        signUpFallbackRedirectUrl={basePath || "/"}
      />
    </div>
  );
}

function SignUpPage() {
  return (
    <div className="flex min-h-[calc(100dvh-4rem)] items-center justify-center bg-background px-4 py-12">
      <SignUp routing="path" path={`${basePath}/sign-up`} signInUrl={`${basePath}/sign-in`} />
    </div>
  );
}

function Router() {
  useReferralCapture();
  return (
    <div className="flex flex-col min-h-[100dvh]">
      <Navbar />
      {/* pb-24 leaves clearance for the mobile bottom tab-bar
          (4-destination IA per PDF#1 §2). Desktop drops the padding. */}
      <main className="flex-1 pb-24 md:pb-0">
        <Switch>
          <Route path="/" component={Home} />
          <Route path="/feed" component={FeedPage} />
          <Route path="/battles" component={BattlesPage} />
          <Route path="/architect" component={ArchitectDashboard} />
          <Route path="/planner" component={PlannerPage} />
          <Route path="/challenges/:id" component={ChallengeDetail} />
          <Route path="/invite/:token" component={InviteAccept} />
          <Route path="/leaderboard" component={Leaderboard} />
          <Route path="/winners" component={Winners} />
          <Route path="/u/:userId" component={Profile} />
          <Route path="/outings" component={Outings} />
          <Route path="/outings/:id" component={OutingDetail} />
          <Route path="/sign-in/*?" component={SignInPage} />
          <Route path="/sign-up/*?" component={SignUpPage} />
          <Route path="/sso-callback" component={SSOCallbackPage} />
          <Route component={NotFound} />
        </Switch>
      </main>
      <MobileTabBar />
    </div>
  );
}

function ClerkRoutedRouter() {
  const [, setLocation] = useLocation();
  return (
    <ClerkProvider
      publishableKey={clerkPubKey}
      proxyUrl={clerkProxyUrl}
      signInUrl={`${basePath}/sign-in`}
      signUpUrl={`${basePath}/sign-up`}
      signInFallbackRedirectUrl={basePath || "/"}
      signUpFallbackRedirectUrl={basePath || "/"}
      routerPush={(to) => {
        const stripped = basePath && to.startsWith(basePath) ? to.slice(basePath.length) || "/" : to;
        setLocation(stripped);
      }}
      routerReplace={(to) => {
        const stripped = basePath && to.startsWith(basePath) ? to.slice(basePath.length) || "/" : to;
        setLocation(stripped, { replace: true });
      }}
    >
      <ClaimGateProvider>
        <Router />
        <OnboardingModal />
      </ClaimGateProvider>
    </ClerkProvider>
  );
}

function App() {
  if (!clerkPubKey) {
    // Fail loud in dev; in prod this should be set by Replit's Clerk integration.
    return (
      <div className="p-8 font-mono text-sm text-destructive">
        Missing VITE_CLERK_PUBLISHABLE_KEY. Set it via the Auth pane.
      </div>
    );
  }
  return (
    <QueryClientProvider client={queryClient}>
      <I18nProvider>
        <TooltipProvider>
          <WouterRouter base={basePath}>
            <ClerkRoutedRouter />
          </WouterRouter>
          <Toaster />
        </TooltipProvider>
      </I18nProvider>
    </QueryClientProvider>
  );
}

export default App;
