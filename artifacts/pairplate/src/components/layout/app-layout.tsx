import React from "react";
import { BottomNav } from "./bottom-nav";

export function AppLayout({ children, hideNav = false }: { children: React.ReactNode, hideNav?: boolean }) {
  return (
    <div className="min-h-[100dvh] w-full flex flex-col bg-background text-foreground overflow-hidden md:max-w-md md:mx-auto md:border-x md:border-border/50 relative shadow-2xl">
      <main className="flex-1 w-full h-[100dvh] overflow-hidden">
        {children}
      </main>
      {!hideNav && <BottomNav />}
    </div>
  );
}
