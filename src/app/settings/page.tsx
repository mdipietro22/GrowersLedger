"use client";

import { useState, useEffect } from "react";
import { AppShell } from "@/components/layout/AppShell";
import { SectionPanel } from "@/components/layout/SectionPanel";
import { getUserProfile, updateUserProfile } from "@/app/actions";
import { Gauge, Sliders, Weight, Wifi } from "lucide-react";

export default function SettingsPage() {
  const [experienceLevel, setExperienceLevel] = useState("Beginner");
  const [hasEcmeter, setHasEcmeter] = useState(false);
  const [hasScales, setHasScales] = useState(false);
  const [hasClimateHub, setHasClimateHub] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [loading, setLoading] = useState(true);

  // Load saved preferences from Supabase when the user opens the page
  useEffect(() => {
    async function loadSettings() {
      try {
        const profile = await getUserProfile();
        if (profile) {
          setExperienceLevel(profile.experienceLevel);
          setHasEcmeter(profile.hasEcmeter);
          setHasScales(profile.hasScales);
          setHasClimateHub(profile.hasClimateHub);
        }
      } catch (err) {
        console.error("Failed to load user profile configuration:", err);
      } finally {
        setLoading(false);
      }
    }
    loadSettings();
  }, []);

  // Submit the checkbox modifications back to our permanent ledger database
  async function handleSaveSettings() {
    setIsSaving(true);
    try {
      await updateUserProfile({
        experienceLevel,
        hasEcmeter,
        hasScales,
        hasClimateHub,
      });
      alert("Infrastructure configuration map updated successfully!");
    } catch (err) {
      console.error("Failed to save profile changes:", err);
      alert("Error committing changes to database.");
    } finally {
      setIsSaving(false);
    }
  }

  if (loading) {
    return (
      <AppShell>
        <div className="flex h-[60vh] items-center justify-center text-sm font-medium text-slate-500 animate-pulse">
          Synchronizing hardware profile layout matrix...
        </div>
      </AppShell>
    );
  }

  return (
    <AppShell>
      <div className="max-w-3xl">
        <SectionPanel
          title="Facility Hardware Profile Matrix"
          subtitle="Toggle the physical equipment active in your zone to dynamically adjust your dashboard views."
        >
          <div className="space-y-6">
            {/* Experience Dropdown */}
            <label className="grid gap-2 text-sm font-medium text-[#526059] dark:text-zinc-300">
              Zone Cultivation Tier
              <select
                value={experienceLevel}
                onChange={(e) => setExperienceLevel(e.target.value)}
                className="w-full rounded-md border border-[#cad6cf] dark:border-zinc-800 bg-white dark:bg-zinc-950 px-3 py-2 text-sm outline-none focus:border-canopy text-slate-900 dark:text-zinc-100"
              >
                <option value="Beginner">Tier 1: Craft / Micro (Manual Logs)</option>
                <option value="Intermediate">Tier 2: Commercial Scale (Probes Active)</option>
                <option value="Commercial">Tier 3: Enterprise Facility (Full Automation)</option>
              </select>
            </label>

            <div className="h-px bg-slate-200 dark:bg-zinc-800 my-4" />

            {/* Hardware Gate Toggles */}
            <span className="text-sm font-semibold text-graphite dark:text-zinc-200">
              Active Facility Hardware Integrations
            </span>

            <div className="grid gap-4 sm:grid-cols-3 mt-2">
              {/* Scale Card */}
              <button
                type="button"
                onClick={() => setHasScales(!hasScales)}
                className={`p-4 rounded-lg border text-left transition-all flex flex-col justify-between h-32 cursor-pointer select-none bg-white dark:bg-zinc-950 ${
                  hasScales
                    ? "border-canopy bg-emerald-50/20 dark:border-emerald-500 dark:bg-emerald-950/20"
                    : "border-slate-200 dark:border-zinc-800 opacity-60"
                }`}
              >
                <div className="flex justify-between items-center w-full">
                  <Weight className={`size-5 ${hasScales ? "text-canopy dark:text-emerald-400" : "text-slate-400"}`} />
                  <input
                    type="checkbox"
                    checked={hasScales}
                    readOnly
                    className="accent-canopy size-4 cursor-pointer"
                  />
                </div>
                <div>
                  <p className="font-semibold text-sm text-graphite dark:text-zinc-100">Moisture Scales</p>
                  <p className="text-xs text-slate-500 dark:text-zinc-400 mt-1">Tracks dry-back weight curves</p>
                </div>
              </button>

              {/* EC Meter Card */}
              <button
                type="button"
                onClick={() => setHasEcmeter(!hasEcmeter)}
                className={`p-4 rounded-lg border text-left transition-all flex flex-col justify-between h-32 cursor-pointer select-none bg-white dark:bg-zinc-950 ${
                  hasEcmeter
                    ? "border-canopy bg-emerald-50/20 dark:border-emerald-500 dark:bg-emerald-950/20"
                    : "border-slate-200 dark:border-zinc-800 opacity-60"
                }`}
              >
                <div className="flex justify-between items-center w-full">
                  <Gauge className={`size-5 ${hasEcmeter ? "text-canopy dark:text-emerald-400" : "text-slate-400"}`} />
                  <input
                    type="checkbox"
                    checked={hasEcmeter}
                    readOnly
                    className="accent-canopy size-4 cursor-pointer"
                  />
                </div>
                <div>
                  <p className="font-semibold text-sm text-graphite dark:text-zinc-100">Runoff EC Probes</p>
                  <p className="text-xs text-slate-500 dark:text-zinc-400 mt-1">Monitors salt accumulations</p>
                </div>
              </button>

              {/* Climate Hub Card */}
              <button
                type="button"
                onClick={() => setHasClimateHub(!hasClimateHub)}
                className={`p-4 rounded-lg border text-left transition-all flex flex-col justify-between h-32 cursor-pointer select-none bg-white dark:bg-zinc-950 ${
                  hasClimateHub
                    ? "border-canopy bg-emerald-50/20 dark:border-emerald-500 dark:bg-emerald-950/20"
                    : "border-slate-200 dark:border-zinc-800 opacity-60"
                }`}
              >
                <div className="flex justify-between items-center w-full">
                  <Wifi className={`size-5 ${hasClimateHub ? "text-canopy dark:text-emerald-400" : "text-slate-400"}`} />
                  <input
                    type="checkbox"
                    checked={hasClimateHub}
                    readOnly
                    className="accent-canopy size-4 cursor-pointer"
                  />
                </div>
                <div>
                  <p className="font-semibold text-sm text-graphite dark:text-zinc-100">Climate Sensor Hub</p>
                  <p className="text-xs text-slate-500 dark:text-zinc-400 mt-1">Syncs live RH, Temp, & VPD</p>
                </div>
              </button>
            </div>

            {/* Save Button */}
            <button
              type="button"
              disabled={isSaving}
              onClick={handleSaveSettings}
              className="w-full mt-4 bg-canopy text-white py-2 px-4 rounded-md font-semibold text-sm hover:opacity-90 active:scale-[0.98] disabled:opacity-50 transition-all cursor-pointer"
            >
              {isSaving ? "Syncing Choices..." : "Save Configuration Matrix"}
            </button>
          </div>
        </SectionPanel>
      </div>
    </AppShell>
  );
}