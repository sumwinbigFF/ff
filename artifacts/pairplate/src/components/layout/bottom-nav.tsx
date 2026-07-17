import { Link, useLocation } from "wouter";
import { Flame, Compass, PlusCircle, Bell, User } from "lucide-react";
import { cn } from "@/lib/utils";

export function BottomNav() {
  const [location] = useLocation();

  const navItems = [
    { href: "/", icon: Flame, label: "Home" },
    { href: "/explore", icon: Compass, label: "Explore" },
    { href: "/create", icon: PlusCircle, label: "Create", special: true },
    { href: "/activity", icon: Bell, label: "Activity" },
    { href: "/profile", icon: User, label: "Profile" },
  ];

  return (
    <div className="fixed bottom-0 left-0 right-0 z-50 px-4 pb-safe pt-2 bg-background/80 backdrop-blur-xl border-t border-border/50">
      <div className="flex items-center justify-between max-w-md mx-auto pb-4">
        {navItems.map((item) => {
          const isActive = location === item.href;
          const Icon = item.icon;
          
          if (item.special) {
            return (
              <Link key={item.href} href={item.href} className="flex flex-col items-center justify-center w-12 h-12 rounded-full bg-primary text-primary-foreground shadow-lg shadow-primary/25 hover:scale-105 active:scale-95 transition-all">
                <Icon size={24} strokeWidth={2.5} />
              </Link>
            );
          }

          return (
            <Link 
              key={item.href} 
              href={item.href} 
              className={cn(
                "flex flex-col items-center justify-center p-2 rounded-xl transition-all active:scale-95",
                isActive ? "text-primary" : "text-muted-foreground hover:text-foreground"
              )}
            >
              <Icon size={24} strokeWidth={isActive ? 2.5 : 2} className={cn(isActive && "drop-shadow-[0_0_8px_rgba(255,145,0,0.5)]")} />
            </Link>
          );
        })}
      </div>
    </div>
  );
}
