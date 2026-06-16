"use client";

import { AppShell } from "@/components/layout/AppShell";
import { useState } from "react";
import { CheckCircle2, FlaskConical, Plus } from "lucide-react";

// 1. Keep your configuration data arrays clean at the component scope
const STOCK_SCHEDULES = [
  { id: "ff-trio", brand: "Fox Farm", name: "Soil Trio (Veg/Bloom)", stages: 12 },
  { id: "athena-pro", brand: "Athena", name: "Pro Line (Core/Grow/Bloom)", stages: 9 },
  { id: "remington", brand: "Remington", name: "Commercial High-Yield", stages: 8 },
];

// 2. Export ONLY ONE single default function component per file
export default function FeedLinesPage() {
  const [activeLine, setActiveLine] = useState("ff-trio");

  return (
    <AppShell>
      <div className="space-y-6">
        {/* Dynamic Context Header */}
        <div>
          <h2 className="text-2xl font-bold tracking-tight text-graphite dark:text-zinc-100">
            Nutrient Feed Library
          </h2>
          <p className="text-sm text-zinc-500 dark:text-zinc-400">
            Select or customize the recipe matrix injected into your Reservoir Dosing Panel.
          </p>
        </div>

        {/* Matrix Selection Card Rows */}
        <div className="grid gap-4 md:grid-cols-3">
          {STOCK_SCHEDULES.map((schedule) => {
            const isActive = activeLine === schedule.id;
            return (
              <div
                key={schedule.id}
                onClick={() => setActiveLine(schedule.id)}
                className={`relative p-5 rounded-xl border transition-all cursor-pointer flex flex-col justify-between h-40 shadow-sm ${
                  isActive
                    ? "border-canopy bg-emerald-50/20 dark:bg-emerald-950/10 ring-2 ring-canopy"
                    : "border-[#cad6cf] dark:border-zinc-800 bg-white dark:bg-zinc-900 hover:border-canopy"
                }`}
              >
                <div className="flex justify-between items-start">
                  <div className="p-2 bg-mist dark:bg-zinc-800 rounded-lg">
                    <FlaskConical className="size-5 text-canopy" />
                  </div>
                  {isActive && <CheckCircle2 className="size-5 fill-canopy text-white" />}
                </div>
                
                <div>
                  <span className="text-xs font-bold uppercase tracking-wider text-slate-400">
                    {schedule.brand}
                  </span>
                  <h3 className="font-semibold text-sm mt-0.5 text-slate-900 dark:text-zinc-100">{schedule.name}</h3>
                  <p className="text-xs text-slate-500 mt-1">{schedule.stages} Week Target Plan</p>
                </div>
              </div>
            );
          })}

          {/* Custom Recipe Block - Commercial Upgrade Teaser Hook */}
          <div className="p-5 rounded-xl border border-dashed border-[#cad6cf] dark:border-zinc-800 flex flex-col items-center justify-center text-center h-40 opacity-70 hover:opacity-100 transition-all cursor-pointer">
            <Plus className="size-5 mb-2 text-slate-400" />
            <span className="text-sm font-medium text-slate-900 dark:text-zinc-100">Create Custom Line</span>
            <p className="text-[11px] text-slate-400 max-w-[150px] mt-1">Unlock proprietary facility nutrient matrices</p>
          </div>
        </div>
        
      </div>
    </AppShell>
  );
}