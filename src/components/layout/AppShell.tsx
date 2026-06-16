"use client";

import { Leaf } from "lucide-react";
import type { ReactNode } from "react";
import { ThemeToggle } from "@/components/ThemeToggle";

type AppShellProps = {
  children: ReactNode;
};

export function AppShell({ children }: AppShellProps) {
  return (
    // Added dark: utilities to the main canvas wrapper
    <main className="min-h-screen bg-[#f6f8f4] dark:bg-zinc-950 text-graphite dark:text-zinc-100 transition-colors duration-200">
      {/* Primary Top Header Area */}
      <header className="border-b border-[#d9e2dc] dark:border-zinc-800 bg-white dark:bg-zinc-900 transition-colors duration-200">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-4 sm:px-6 lg:px-8">
          
          {/* Left Side: Brand Identity */}
          <div className="flex items-center gap-3">
            <div className="grid size-10 place-items-center rounded-md bg-canopy text-white">
              <Leaf aria-hidden="true" className="size-5" />
            </div>
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.18em] text-clay dark:text-orange-400">
                Single-grower command
              </p>
              <h1 className="text-xl font-semibold tracking-normal text-graphite dark:text-zinc-100">
                Grower's Ledger
              </h1>
            </div>
          </div>

          {/* Right Side: Environment Status Badge & Dark Mode Toggle */}
          <div className="flex items-center gap-4">
            <div className="hidden rounded-md border border-[#d9e2dc] dark:border-zinc-800 bg-mist dark:bg-zinc-800/50 px-3 py-2 text-sm font-medium text-canopy dark:text-emerald-400 sm:block">
              Local cultivation dashboard
            </div>
            
            {/* The Toggle Switch safely integrated into the control block */}
            <ThemeToggle />
          </div>

        </div>
      </header>

      {/* Main Dashboard Panel Body Content */}
      <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8">
        {children}
      </div>
    </main>
  );
}