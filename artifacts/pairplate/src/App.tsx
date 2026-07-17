import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Toaster } from '@/components/ui/toaster';
import { TooltipProvider } from '@/components/ui/tooltip';
import NotFound from '@/pages/not-found';
import { Route, Switch, Router as WouterRouter, useLocation } from 'wouter';
import { useEffect } from 'react';
import { useGetMe } from '@workspace/api-client-react';

// Pages
import Feed from '@/pages/feed';
import Explore from '@/pages/explore';
import Create from '@/pages/create';
import Activity from '@/pages/activity';
import Profile from '@/pages/profile';
import Login from '@/pages/login';
import Onboarding from '@/pages/onboarding';
import { AppLayout } from '@/components/layout/app-layout';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: false,
      refetchOnWindowFocus: false,
    },
  },
});

function ProtectedRoute({ component: Component, hideNav = false, requireAuth = true }: any) {
  const { data: me, isLoading } = useGetMe();
  const [, setLocation] = useLocation();

  useEffect(() => {
    if (!isLoading) {
      if (requireAuth && !me?.id) {
        setLocation('/login');
      } else if (requireAuth && me?.id && !me.onboardingComplete && window.location.pathname !== '/onboarding') {
        setLocation('/onboarding');
      }
    }
  }, [me, isLoading, requireAuth, setLocation]);

  if (isLoading) return <div className="min-h-[100dvh] bg-background flex items-center justify-center text-primary"><span className="animate-pulse font-display text-2xl font-bold tracking-tighter">PAIRPLATE</span></div>;

  if (requireAuth && !me?.id) return null;
  if (requireAuth && me?.id && !me.onboardingComplete && window.location.pathname !== '/onboarding') return null;

  return (
    <AppLayout hideNav={hideNav}>
      <Component />
    </AppLayout>
  );
}

function Router() {
  return (
    <Switch>
      <Route path="/" component={() => <ProtectedRoute component={Feed} />} />
      <Route path="/explore" component={() => <ProtectedRoute component={Explore} />} />
      <Route path="/create" component={() => <ProtectedRoute component={Create} />} />
      <Route path="/activity" component={() => <ProtectedRoute component={Activity} />} />
      <Route path="/profile" component={() => <ProtectedRoute component={Profile} />} />
      <Route path="/login" component={() => <ProtectedRoute component={Login} hideNav requireAuth={false} />} />
      <Route path="/onboarding" component={() => <ProtectedRoute component={Onboarding} hideNav />} />
      <Route component={() => <AppLayout hideNav><NotFound /></AppLayout>} />
    </Switch>
  );
}

function App() {
  useEffect(() => {
    document.documentElement.classList.add('dark');
  }, []);

  return (
    <QueryClientProvider client={queryClient}>
      <TooltipProvider>
        <WouterRouter base={import.meta.env.BASE_URL.replace(/\/$/, '')}>
          <Router />
        </WouterRouter>
        <Toaster />
      </TooltipProvider>
    </QueryClientProvider>
  );
}

export default App;
