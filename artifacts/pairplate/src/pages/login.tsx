import { useState } from "react";
import { useLogin, useRegister, useGetMe } from "@workspace/api-client-react";
import { useLocation } from "wouter";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Flame } from "lucide-react";
import { useToast } from "@/hooks/use-toast";

export default function Login() {
  const [isLogin, setIsLogin] = useState(true);
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [email, setEmail] = useState("");
  const [, setLocation] = useLocation();
  const { toast } = useToast();

  const loginMutation = useLogin();
  const registerMutation = useRegister();
  const { refetch: refetchMe } = useGetMe();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      if (isLogin) {
        await loginMutation.mutateAsync({ data: { username, password } });
      } else {
        await registerMutation.mutateAsync({ data: { username, email, password } });
      }
      
      const { data: me } = await refetchMe();
      if (me && !me.onboardingComplete) {
        setLocation("/onboarding");
      } else {
        setLocation("/");
      }
    } catch (err: any) {
      toast({
        title: "Error",
        description: err.message || "Failed to authenticate",
        variant: "destructive",
      });
    }
  };

  return (
    <div className="min-h-[100dvh] w-full flex flex-col items-center justify-center p-6 bg-black relative overflow-hidden">
      {/* Background flair */}
      <div className="absolute top-[-10%] left-[-10%] w-96 h-96 bg-primary/20 blur-[120px] rounded-full pointer-events-none" />
      <div className="absolute bottom-[-10%] right-[-10%] w-96 h-96 bg-destructive/10 blur-[100px] rounded-full pointer-events-none" />

      <div className="w-full max-w-sm z-10">
        <div className="flex flex-col items-center mb-10">
          <div className="w-16 h-16 rounded-2xl bg-primary flex items-center justify-center mb-4 shadow-[0_0_30px_rgba(255,145,0,0.5)]">
            <Flame className="text-primary-foreground" size={36} strokeWidth={2.5} />
          </div>
          <h1 className="text-4xl font-display font-bold text-white tracking-tight">PairPlate</h1>
          <p className="text-muted-foreground mt-2 text-center text-sm">Settle debates. Discover flavors.</p>
        </div>

        <form onSubmit={handleSubmit} className="flex flex-col gap-4">
          <Input 
            placeholder="Username" 
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            required
            className="bg-white/5 border-white/10 text-white placeholder:text-white/40 h-14 rounded-2xl"
          />
          {!isLogin && (
            <Input 
              placeholder="Email" 
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
              className="bg-white/5 border-white/10 text-white placeholder:text-white/40 h-14 rounded-2xl"
            />
          )}
          <Input 
            placeholder="Password" 
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
            className="bg-white/5 border-white/10 text-white placeholder:text-white/40 h-14 rounded-2xl"
          />
          
          <Button 
            type="submit" 
            size="lg" 
            className="mt-4 w-full shadow-[0_4px_20px_rgba(255,145,0,0.4)]"
            disabled={loginMutation.isPending || registerMutation.isPending}
          >
            {isLogin ? "Sign In" : "Create Account"}
          </Button>
        </form>

        <div className="mt-8 text-center">
          <button 
            type="button"
            onClick={() => setIsLogin(!isLogin)}
            className="text-sm text-muted-foreground hover:text-white transition-colors"
          >
            {isLogin ? "Don't have an account? Sign up" : "Already have an account? Sign in"}
          </button>
        </div>
      </div>
    </div>
  );
}
