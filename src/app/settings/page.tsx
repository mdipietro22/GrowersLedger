"use client";

import { useState, useEffect } from "react";
import { AppShell } from "@/components/layout/AppShell";
import { getUserProfile, updateUserProfile } from "@/app/actions";
import { Gauge, Sliders, ShieldCheck, ThermometerSun, Weight } from "lucide-react";

export default function SettingsPage() {
  const [loading, setLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  
  // UI Form States
  const [experienceLevel, setExperienceLevel] = useState("Beginner");
  const [hasEcmeter, setHasEcmeter] = useState(false);
  const [hasScales, setHasScales] = useState(false);
  const [hasClimateHub, setHasClimateHub] = useState(false);

  // Load existing configuration from database on launch
  useEffect(() => {
    async function loadConfig() {
      const profile = await getUserProfile();
      setExperienceLevel(profile.experienceLevel);
      setHasEcmeter(profile.hasEcmeter);
      setHasScales(profile.hasScales);
      setHasClimateHub(profile.hasClimateHub);
      setLoading(false);
    }
    loadConfig();
  }, []);

  async function handleSaveSettings() {
    setIsSaving(true);
    try {
      await updateUserProfile({ experienceLevel, hasEcmeter, hasScales, hasClimateHub });
      alert("Facility infrastructure profile synchronized!");
    } catch (err) {
      console.error(err);
    } finally {
      setIsSaving(false);
    }
  }

  if (loading) return <div className="p-12 text-center text-sm animate-pulse">Loading profiles...</div>;

  return (
    <AppShell>
      <div className="max-w-3xl mx-auto space-y-6 text-slate-900 dark:text-zinc-100">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Facility Configuration</h1>
          <p className="text-sm text-slate-500">Tailor the system inputs based on your active equipment and management tier.</p>
        </div>

        {/* EXPERIENCE TIERS */}
        <div className="bg-white dark:bg-zinc-900 border border-[#cad6cf] dark:border-zinc-800 rounded-xl p-5 shadow-sm space-y-3">
          <label className="text-sm font-semibold flex items-center gap-2">
            <Sliders className="size-4 text-canopy" /> Experience Profile
          </label>
          <div className="grid grid-cols-3 gap-3">
            {["Beginner", "Intermediate", "Commercial"].map((tier) => (
              <button
                key={tier}
                type="button"
                onClick={() => setExperienceLevel(tier)}
                className={`py-3 text-xs font-bold uppercase tracking-wider rounded-lg border transition-all ${
                  experienceLevel === tier
                    ? "border-canopy bg-emerald-50/20 dark:bg-emerald-950/20 text-canopy ring-2 ring-canopy"
                    : "border-[#cad6cf] dark:border-zinc-800 bg-white dark:bg-zinc-900"
                }`}
              >
                {tier}
              </button>
            ))}
          </div>
        </div>

        {/* HARDWARE INVENTORY INJECTIONS */}
        <div className="bg-white dark:bg-zinc-900 border border-[#cad6cf] dark:border-zinc-800 rounded-xl p-5 shadow-sm space-y-4">
          <h3 className="text-sm font-semibold">Active Hardware & Tools</h3>
          
          <label className="flex items-center justify-between p-3 rounded-lg hover:bg-mist dark:hover:bg-zinc-950 border dark:border-zinc-800 cursor-pointer transition-all">
            <div className="flex items-center gap-3">
              <Weight className="size-5 text-slate-400" />
              <div>
                <p className="text-sm font-medium">Digital Runoff Moisture Scales</p>
                <p className="text-xs text-slate-400">Track precise dry-back curves using pot target weights.</p>
              </div>
            </div>
            <input type="checkbox" checked={hasScales} onChange={(e) => setHasScales(e.target.checked)} className="size-4 accent-canopy" />
          </label>

          <label className="flex items-center justify-between p-3 rounded-lg hover:bg-mist dark:hover:bg-zinc-950 border dark:border-zinc-800 cursor-pointer transition-all">
            <div className="flex items-center gap-3">
              <Gauge className="size-5 text-slate-400" />
              <div>
                <p className="text-sm font-medium">Substrate EC & Runoff Probe</p>
                <p className="text-xs text-slate-400">Measure accumulated solution salts inside porous rockwool or coco coir.</p>
              </div>
            </div>
            <input type="checkbox" checked={hasEcmeter} onChange={(e) => setHasEcmeter(e.target.checked)} className="size-4 accent-canopy" />
          </label>

          <label className="flex items-center justify-between p-3 rounded-lg hover:bg-mist dark:hover:bg-zinc-950 border dark:border-zinc-800 cursor-pointer transition-all">
            <div className="flex items-center gap-3">
              <ThermometerSun className="size-5 text-slate-400" />
              <div>
                <p className="text-sm font-medium">Automated Controller Sync Hub (Vivosun / Niwa)</p>
                <p className="text-xs text-slate-400">Pull streaming environment metrics via cloud telemetry adapters.</p>
              </div>
            </div>
            <input type="checkbox" checked={hasClimateHub} onChange={(e) => setHasClimateHub(e.target.checked)} className="size-4 accent-canopy" />
          </label>
        </div>

        <button
          onClick={handleSaveSettings}
          disabled={isSaving}
          className="w-full bg-canopy text-white font-semibold text-sm py-2.5 rounded-lg hover:opacity-90 active:scale-95 transition-all shadow-md flex items-center justify-center gap-2"
        >
          <ShieldCheck className="size-4" />
          {isSaving ? "Saving..." : "Save Configuration Matrix"}
        </button>
      </div>
    </AppShell>
  );
}