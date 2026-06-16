"use client";

import { useState } from "react";
import { 
  Sprout, 
  Gauge, 
  Layers, 
  FlaskConical, 
  Sliders,
  FileText,
  Plus
} from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { SectionPanel } from "@/components/layout/SectionPanel";
import { commercialFeedSchedules } from "@/lib/cultivation";

export default function SettingsPage() {
  const [activeTab, setActiveTab] = useState("nutrients");

  return (
    <AppShell>
      <div className="space-y-6">
        {/* PAGE HEADER */}
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-zinc-100">Control Room Settings</h1>
          <p className="text-sm text-slate-500 mt-1">
            Configure system architectures, hardware peripherals, and facility recipe lines.
          </p>
        </div>

        {/* SUB-NAVIGATION TABS (Matches layout seen in image_dbc3f0.jpg) */}
        <div className="border-b border-slate-200 dark:border-zinc-800">
          <nav className="-mb-px flex space-x-8" aria-label="Tabs">
            <button
              onClick={() => setActiveTab("hardware")}
              className={`border-b-2 py-4 px-1 text-sm font-medium transition-colors ${
                activeTab === "hardware"
                  ? "border-canopy text-canopy dark:text-emerald-400"
                  : "border-transparent text-slate-500 hover:border-slate-300 hover:text-slate-700"
              }`}
            >
              Hardware Connections
            </button>
            <button
              onClick={() => setActiveTab("nutrients")}
              className={`border-b-2 py-4 px-1 text-sm font-medium transition-colors ${
                activeTab === "nutrients"
                  ? "border-canopy text-canopy dark:text-emerald-400"
                  : "border-transparent text-slate-500 hover:border-slate-300 hover:text-slate-700"
              }`}
            >
              Nutrient Feed Library
            </button>
            <button
              onClick={() => setActiveTab("supplies")}
              className={`border-b-2 py-4 px-1 text-sm font-medium transition-colors ${
                activeTab === "supplies"
                  ? "border-canopy text-canopy dark:text-emerald-400"
                  : "border-transparent text-slate-500 hover:border-slate-300 hover:text-slate-700"
              }`}
            >
              Purchases & Supplies
            </button>
          </nav>
        </div>

        {/* TAB CONTENT PANEL */}
        {activeTab === "nutrients" && (
          <div className="space-y-6">
            <SectionPanel 
              title="Master Recipe Formulations" 
              subtitle="Review and edit systemic concentrations across your available brand schedules. These values dictate calculations sitewide."
            >
              <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
                {commercialFeedSchedules.map((schedule) => (
                  <div 
                    key={schedule.id}
                    className="p-5 rounded-xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 shadow-sm flex flex-col justify-between space-y-4"
                  >
                    {/* BRAND & STAGE BADGES */}
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold uppercase tracking-wider text-slate-400">
                        {schedule.brand}
                      </span>
                      <span className="inline-flex items-center rounded-md bg-stone-100 dark:bg-zinc-800 px-2 py-0.5 text-xs font-medium text-slate-600 dark:text-zinc-400 capitalize">
                        {schedule.stage || "Full Cycle"}
                      </span>
                    </div>

                    {/* CONTENT & TARGETS */}
                    <div>
                      <h3 className="font-bold text-base text-slate-900 dark:text-zinc-100 flex items-center gap-2">
                        <FlaskConical className="size-4 text-canopy" />
                        {schedule.brand || `${schedule.brand} Recipe`}
                      </h3>
                      
                      <div className="mt-3 space-y-1.5">
                        <div className="flex items-center justify-between text-xs text-slate-500">
                          <span className="flex items-center gap-1"><Gauge className="size-3" /> Target Baseline:</span>
                          <span className="font-semibold text-slate-800 dark:text-zinc-200">{schedule.targetEc} EC</span>
                        </div>
                        <div className="flex items-center justify-between text-xs text-slate-500">
                          <span className="flex items-center gap-1"><Layers className="size-3" /> Concentrates:</span>
                          <span className="font-semibold text-slate-800 dark:text-zinc-200">{schedule.doses.length} Parts</span>
                        </div>
                      </div>
                    </div>

                    {/* ACTION BUTTONS */}
                    <div className="pt-3 border-t border-slate-100 dark:border-zinc-800 flex gap-2">
                      <button 
                        type="button"
                        onClick={() => alert(`Editing parts configuration for ${schedule.brand}...`)}
                        className="flex-1 inline-flex items-center justify-center gap-1 rounded-md bg-stone-50 dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800 py-1.5 text-xs font-medium text-slate-700 dark:text-zinc-300 hover:bg-stone-100 dark:hover:bg-zinc-900 transition-colors cursor-pointer"
                      >
                        <Sliders className="size-3" /> Edit PPMs
                      </button>
                      <button 
                        type="button"
                        onClick={() => alert(`Viewing full breakdown matrix for ${schedule.brand}...`)}
                        className="inline-flex items-center justify-center rounded-md bg-stone-50 dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-zinc-300 hover:bg-stone-100 dark:hover:bg-zinc-900 transition-colors cursor-pointer"
                      >
                        <FileText className="size-3" />
                      </button>
                    </div>
                  </div>
                ))}

                {/* CREATE NEW CUSTOM LINE PLACEHOLDER (Matches card style of image_dbc3f0.jpg) */}
                <div 
                  onClick={() => alert("Custom Recipe Builder Coming Soon!")}
                  className="p-5 rounded-xl border-2 border-dashed border-slate-300 dark:border-zinc-700 bg-stone-50/50 dark:bg-zinc-900/20 hover:border-canopy transition-all flex flex-col items-center justify-center text-center h-[178px] group cursor-pointer"
                >
                  <Plus className="size-6 text-slate-400 group-hover:text-canopy group-hover:scale-110 transition-transform" />
                  <span className="mt-2 block text-sm font-semibold text-slate-900 dark:text-zinc-100">Create Custom Line</span>
                  <span className="mt-1 block text-xs text-slate-400">Add proprietary inputs or supplements</span>
                </div>
              </div>
            </SectionPanel>
          </div>
        )}

        {/* GUEST PLACEHOLDERS FOR COMPLEMENTARY TABS */}
        {activeTab === "hardware" && (
          <SectionPanel title="Hardware Connections" subtitle="Manage IoT environment monitors, scaling terminals, and data loggers.">
            <p className="text-sm text-slate-500">Hardware telemetry connection nodes can be configured here.</p>
          </SectionPanel>
        )}
        
        {activeTab === "supplies" && (
          <SectionPanel title="Purchases & Supplies" subtitle="Track asset depletion rates and bulk supply invoices.">
            <p className="text-sm text-slate-500">Asset log parameters can be managed here.</p>
          </SectionPanel>
        )}
      </div>
    </AppShell>
  );
}