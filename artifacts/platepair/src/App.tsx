import { useEffect } from "react";
import { Switch, Route, Router as WouterRouter, useLocation } from "wouter";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import { Navbar } from "@/components/layout/navbar";
import { I18nProvider } from "@/lib/i18n";
import Home from "@/pages/home";
import ChallengeDetail from "@/pages/challenge";
import Leaderboard from "@/pages/leaderboard";
import Winners from "@/pages/winners";
import InviteAccept from "@/pages/invite";
import ArchitectDashboard from "@/pages/architect";
import FeedPage from "@/pages/feed";
import PlannerPage from "@/pages/planner";
import NotFound from "@/pages/not-found";

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 1,
      refetchOnWindowFocus: false,
    },
  },
});

// PDF#3 §1+§5 — Referral capture bridge. Architect share URLs land users
// on a frontend route like `/feed?ref=<architectId>` or, after client-side
// navigation, `/?ref=<id>&prefill=…`. The session cookie is only set when
// an /api endpoint sees `?ref=`, so we forward it to /api/users/me once
// per landing and then strip it via history.replaceState. Depending on
// wouter's location ensures the effect re-runs on every SPA navigation,
// not just the initial mount — otherwise a /feed → /?ref=… click misses
// the capture entirely.
function useReferralCapture() {
  const [location] = useLocation();
  useEffect(() => {
    if (typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);
    const ref = params.get("ref");
    if (!ref) return;
    const base = import.meta.env.BASE_URL.replace(/\/$/, "");
    fetch(`${base}/api/users/me?ref=${encodeURIComponent(ref)}`, {
      credentials: "include",
    }).catch(() => {
      /* attribution is best-effort */
    });
    params.delete("ref");
    const remaining = params.toString();
    const cleanUrl =
      window.location.pathname + (remaining ? `?${remaining}` : "") + window.location.hash;
    window.history.replaceState({}, "", cleanUrl);
  }, [location]);
}

function Router() {
  useReferralCapture();
  return (
    <div className="flex flex-col min-h-[100dvh]">
      <Navbar />
      <main className="flex-1">
        <Switch>
          <Route path="/" component={Home} />
          <Route path="/feed" component={FeedPage} />
          <Route path="/architect" component={ArchitectDashboard} />
          <Route path="/planner" component={PlannerPage} />
          <Route path="/challenges/:id" component={ChallengeDetail} />
          <Route path="/invite/:token" component={InviteAccept} />
          <Route path="/leaderboard" component={Leaderboard} />
          <Route path="/winners" component={Winners} />
          <Route component={NotFound} />
        </Switch>
      </main>
    </div>
  );
}

function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <I18nProvider>
      <TooltipProvider>
        <WouterRouter base={import.meta.env.BASE_URL.replace(/\/$/, "")}>
          <Router />
        </WouterRouter>
        <Toaster />
      </TooltipProvider>
      </I18nProvider>
    </QueryClientProvider>
  );
}

export default App;
