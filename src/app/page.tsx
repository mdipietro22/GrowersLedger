"use client";

import {
  Activity,
  Droplets,
  Gauge,
  Plus,
  Sprout,
  ThermometerSun,
  Weight
} from "lucide-react";
import { useMemo, useState, useEffect } from "react";
import {
  Area,
  AreaChart,
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis
} from "recharts";
import { AppShell } from "@/components/layout/AppShell";
import { ChartFrame } from "@/components/layout/ChartFrame";
import { MetricCard } from "@/components/layout/MetricCard";
import { SectionPanel } from "@/components/layout/SectionPanel";
import {
  averageVpd,
  calculateDryBack,
  calculateReservoirDelta,
  commercialFeedSchedules,
  type DryBackLog,
  type EnvironmentReading,
  type FeedSchedule,
  type NutrientDose
} from "@/lib/cultivation";
import { addDryBackLog, getDashboardData, getUserProfile } from "@/app/actions";
import AIChatWidget from "@/components/AIChatWidget";

const defaultSchedule = commercialFeedSchedules[0];

export default function Page() {
  // --- 1. CONFIGURATION PROFILE STATE ---
  // Tracks what equipment checkboxes the grower toggled in their configuration panel
  const [profile, setProfile] = useState({
    experienceLevel: "Beginner",
    hasEcmeter: true,
    hasScales: true,
    hasClimateHub: true
  });

  // --- 2. LIVE DATABASE TELEMETRY STATES ---
  const [dbDryBackLogs, setDbDryBackLogs] = useState<DryBackLog[]>([]);
  const [dbEnvironmentReadings, setDbEnvironmentReadings] = useState<EnvironmentReading[]>([]);
  const [loading, setLoading] = useState(true);

  // --- 3. CORE INPUT CALCULATOR STATES ---
  const [containerGallons, setContainerGallons] = useState(5);
  const [wetWeight, setWetWeight] = useState(18.4);
  const [dryTargetWeight, setDryTargetWeight] = useState(13.2);
  const [currentWeight, setCurrentWeight] = useState(14.2);
  const [reservoirGallons, setReservoirGallons] = useState(40);
  const [leftoverGallons, setLeftoverGallons] = useState(11.5);
  const [currentEc, setCurrentEc] = useState(1.4);
  const [isSaving, setIsSaving] = useState(false);
  const [activeSchedule, setActiveSchedule] = useState<FeedSchedule>(defaultSchedule);

  // --- 4. REAL-TIME DATA FETCH LOOP ---
  useEffect(() => {
    async function loadData() {
      try {
        setLoading(true);
        
        // Pull telemetry metrics history logs
        const data = await getDashboardData();
        setDbDryBackLogs(data.dryBackLogs || []);
        setDbEnvironmentReadings(data.environmentReadings || []);
        
        // Pull the customized infrastructure choices the grower assigned
        const activeProfile = await getUserProfile();
        if (activeProfile) {
          setProfile({
            experienceLevel: activeProfile.experienceLevel || "Beginner",
            hasEcmeter: activeProfile.hasEcmeter,
            hasScales: activeProfile.hasScales,
            hasClimateHub: activeProfile.hasClimateHub
          });
        }
      } catch (err) {
        console.error("Error reading ledger cluster parameters:", err);
      } finally {
        setLoading(false);
      }
    }
    loadData();
  }, []);

  // --- 5. DATA PERSISTENCE HANDLER ---
  async function handleSaveLog() {
    setIsSaving(true);
    try {
      await addDryBackLog({
        cultivar: "Blueberry Muffin",
        containerGallons,
        wetWeight,
        dryTargetWeight,
        weight: currentWeight,
        runoff_ec: profile.hasEcmeter ? 2.2 : 0 
      });
      alert("Dry-back log successfully saved to Supabase!");
      const data = await getDashboardData();
      setDbDryBackLogs(data.dryBackLogs || []);
    } catch (error) {
      console.error("Failed to commit ledger entry:", error);
    } finally {
      setIsSaving(false);
    }
  }

  // --- 6. CROP-STEERING CALCULATIONS ---
  const activeDryBack = useMemo(() => {
    return calculateDryBack({
      id: "active",
      cultivar: "Active room",
      containerGallons,
      wetWeight,
      dryTargetWeight,
      weight: currentWeight,
      loggedAt: new Date().toISOString()
    });
  }, [containerGallons, currentWeight, dryTargetWeight, wetWeight]);

  const reservoirDelta = useMemo(() => {
    return calculateReservoirDelta({
      reservoirGallons,
      leftoverGallons,
      doses: activeSchedule.doses,
      currentEc: currentEc,
      targetEc: activeSchedule.targetEc
    });
  }, [activeSchedule.doses, activeSchedule.targetEc, currentEc, leftoverGallons, reservoirGallons]);

  const dryBackChartData = dbDryBackLogs.map((log) => ({
    time: new Date(log.loggedAt).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" }),
    weight: log.weight,
    runoff_ec: log.runoff_ec ?? 0
  }));

  // --- 7. NUTRIENT INTERACTIONS ---
  function applySchedule(schedule: FeedSchedule) {
    setActiveSchedule(schedule);
    setCurrentEc(schedule.targetEc);
  }

  function addCustomDose() {
    setActiveSchedule((schedule) => ({
      ...schedule,
      doses: [...schedule.doses, { product: "Custom input", mlPerGallon: 1 }]
    }));
  }

  function updateDose(index: number, patch: Partial<NutrientDose>) {
    setActiveSchedule((schedule) => ({
      ...schedule,
      doses: schedule.doses.map((dose, doseIndex) =>
        doseIndex === index ? { ...dose, ...patch } : dose
      )
    }));
  }

  if (loading) {
    return (
      <AppShell>
        <div className="flex h-[60vh] items-center justify-center text-sm font-medium text-slate-500 animate-pulse">
          Loading synchronized cultivation telemetry ledger...
        </div>
      </AppShell>
    );
  }

  return (
    <AppShell>
      {/* 📊 CORE TOP METRICS SUMMARY CARDS */}
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        {profile.hasScales && (
          <MetricCard
            icon={Weight}
            label="Dry-back progress"
            value={`${activeDryBack.dryBackPercent.toFixed(0)}%`}
            detail={`${activeDryBack.poundsUntilIrrigation.toFixed(1)} lb above target in ${containerGallons} gal pots.`}
          />
        )}
        <MetricCard
          icon={Droplets}
          label="Reservoir top-off"
          value={`${reservoirDelta.topOffGallons} gal`}
          detail={`${reservoirDelta.waterPercentToAdd}% of the tank remains to be mixed without concentrating leftovers.`}
        />
        {profile.hasClimateHub && (
          <MetricCard
            icon={ThermometerSun}
            label="Room climate"
            value={`${dbEnvironmentReadings.at(-1)?.temperatureF.toFixed(1) ?? "N/A"} F`}
            detail={`${dbEnvironmentReadings.at(-1)?.humidity ?? 0}% RH with ${averageVpd(dbEnvironmentReadings)} avg VPD.`}
          />
        )}
        {profile.hasEcmeter && (
          <MetricCard
            icon={Gauge}
            label="Runoff EC"
            value={`${dbDryBackLogs.at(-1)?.runoff_ec?.toFixed(2) ?? "0.00"}`}
            detail="Tracked directly on dry-back logs as runoff_ec for compiler-stable persistence."
          />
        )}
      </div>

      {/* 🎛️ DATA ENTRY AND INPUT PANELS */}
      <div className="mt-6 grid gap-6 xl:grid-cols-[1.05fr_0.95fr]">
        {profile.hasScales && (
          <SectionPanel
            title="Hyper-Specific Dry-Back Calculator"
            subtitle="Enter actual container and media weights to project the next irrigation window."
          >
            <div className="grid gap-3 sm:grid-cols-2">
              <NumberField label="Container gallons" value={containerGallons} onChange={setContainerGallons} />
              <NumberField label="Wet media weight" value={wetWeight} onChange={setWetWeight} />
              <NumberField label="Dry target weight" value={dryTargetWeight} onChange={setDryTargetWeight} />
              <NumberField label="Current weight" value={currentWeight} onChange={setCurrentWeight} />
            </div>
            <div className="mt-4 rounded-md bg-mist dark:bg-zinc-950/50 p-4">
              <div className="flex items-center gap-2 text-sm font-semibold text-canopy dark:text-emerald-400">
                <Activity aria-hidden="true" className="size-4" />
                Next watering projection
              </div>
              <p className="mt-2 text-sm leading-6 text-[#526059] dark:text-zinc-300">
                Current media is {activeDryBack.dryBackPercent.toFixed(1)}% through target dry-back. Irrigate in about {activeDryBack.estimatedHoursUntilWater} hours.
              </p>
            </div>

            <button
              type="button"
              disabled={isSaving}
              onClick={handleSaveLog}
              className="mt-4 w-full inline-flex items-center justify-center gap-2 rounded-md bg-canopy dark:bg-emerald-600 px-3 py-2 text-sm font-semibold text-white hover:opacity-90 active:scale-[0.98] disabled:opacity-50 transition-all cursor-pointer"
            >
              {isSaving ? "Syncing to Cloud..." : "Commit Current Weights to Supabase"}
            </button>
          </SectionPanel>
        )}

        <SectionPanel
          title="Reservoir Top-Off Matrix"
          subtitle="Dose only the missing water volume so the existing concentrate is preserved."
        >
          <div className="grid gap-3 sm:grid-cols-3">
            <NumberField label="Reservoir size (gal)" value={reservoirGallons} onChange={setReservoirGallons} />
            <NumberField label="Leftover volume (gal)" value={leftoverGallons} onChange={setLeftoverGallons} />
            <div className="grid gap-1">
              <div className="flex justify-between items-center">
                <span className="text-sm font-medium text-[#526059] dark:text-zinc-300">Current probe EC</span>
                <button 
                  type="button" 
                  onClick={() => setCurrentEc(0)} 
                  className="text-[10px] uppercase tracking-wider font-bold text-clay dark:text-orange-400 hover:underline cursor-pointer"
                >
                  No Meter
                </button>
              </div>
              <NumberInput ariaLabel="Current probe EC" value={currentEc} onChange={setCurrentEc} />
            </div>
          </div>
          
          <div className="mt-4 space-y-3">
            {activeSchedule.doses.map((dose, index) => (
              <div key={`${dose.product}-${index}`} className="grid gap-3 sm:grid-cols-[1fr_140px_120px]">
                <input
                  aria-label="Nutrient product"
                  className="rounded-md border border-[#cad6cf] dark:border-zinc-800 bg-white dark:bg-zinc-950 text-slate-900 dark:text-zinc-100 px-3 py-2 text-sm outline-none focus:border-canopy transition-colors duration-200"
                  value={dose.product}
                  onChange={(event) => updateDose(index, { product: event.target.value })}
                />
                <NumberInput
                  ariaLabel="Milliliters per gallon"
                  value={dose.mlPerGallon}
                  onChange={(value) => updateDose(index, { mlPerGallon: value })}
                />
                <div className="rounded-md bg-[#f4f1ea] dark:bg-zinc-950 border dark:border-zinc-800 px-3 py-2 text-sm font-semibold text-clay dark:text-orange-400 text-center sm:text-left">
                  {reservoirDelta.nutrientsToAdd[index]?.totalMl ?? 0} ml
                </div>
              </div>
            ))}
          </div>
          <button
            type="button"
            className="mt-4 inline-flex items-center gap-2 rounded-md bg-canopy px-3 py-2 text-sm font-semibold text-white hover:opacity-90 active:scale-95 transition-all"
            onClick={addCustomDose}
          >
            <Plus aria-hidden="true" className="size-4" />
            Add dose
          </button>
        </SectionPanel>
      </div>

      {/* 🌿 FEED LINE SELECTORS */}
      <div className="mt-6 grid gap-6 lg:grid-cols-[0.9fr_1.1fr]">
        <SectionPanel
          title="Commercial Feed Schedules"
          subtitle="Inject a proven line into the top-off matrix with one click."
        >
          <div className="grid gap-3">
            {commercialFeedSchedules.map((schedule) => (
              <button
                key={schedule.id}
                type="button"
                className="rounded-md border border-[#d9e2dc] dark:border-zinc-800 p-3 text-left transition bg-white dark:bg-zinc-950 hover:border-canopy dark:hover:border-emerald-500 hover:bg-mist dark:hover:bg-zinc-900"
                onClick={() => applySchedule(schedule)}
              >
                <div className="flex items-center justify-between gap-3">
                  <span className="font-semibold text-graphite dark:text-zinc-100">{schedule.brand}</span>
                  <span className="rounded-md bg-[#f4f1ea] dark:bg-zinc-800 px-2 py-1 text-xs font-semibold uppercase text-clay dark:text-orange-400">
                    {schedule.stage}
                  </span>
                </div>
                <p className="mt-1 text-sm text-[#66736b] dark:text-zinc-400">
                  {schedule.label} - Target EC {schedule.targetEc}, pH {schedule.targetPh}
                </p>
              </button>
            ))}
          </div>
        </SectionPanel>
      </div>

      {/* 📈 ANALYTICS & TIMELINE CHARTS VISIBILITY GATES */}
      <div className="mt-6 grid gap-6 xl:grid-cols-2">
        {profile.hasScales && (
          <ChartFrame title="Dry-Back Weight Cycle" value={`${dbDryBackLogs.length} logs`}>
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={dryBackChartData} margin={{ top: 10, right: 12, bottom: 0, left: 0 }}>
                <CartesianGrid stroke="#d9e2dc" className="opacity-20" strokeDasharray="4 4" />
                <XAxis dataKey="time" stroke="#66736b" tickLine={false} />
                <YAxis stroke="#66736b" tickLine={false} width={36} />
                <Tooltip />
                <Line type="monotone" dataKey="weight" stroke="#264E36" strokeWidth={3} dot={false} />
                {profile.hasEcmeter && (
                  <Line type="monotone" dataKey="runoff_ec" stroke="#B8613B" strokeWidth={2} dot={false} />
                )}
              </LineChart>
            </ResponsiveContainer>
          </ChartFrame>
        )}

        {profile.hasClimateHub && (
          <ChartFrame title="Automated Environmental Sync" value="Controller feed">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={dbEnvironmentReadings} margin={{ top: 10, right: 12, bottom: 0, left: 0 }}>
                <CartesianGrid stroke="#d9e2dc" className="opacity-20" strokeDasharray="4 4" />
                <XAxis dataKey="recordedAt" stroke="#66736b" tickLine={false} />
                <YAxis stroke="#66736b" tickLine={false} width={36} />
                <Tooltip />
                <Area type="monotone" dataKey="vpd" stroke="#264E36" fill="#264E36" fillOpacity={0.1} strokeWidth={3} />
                <Area type="monotone" dataKey="humidity" stroke="#4A7C59" fill="#4A7C59" fillOpacity={0.05} strokeWidth={2} />
              </AreaChart>
            </ResponsiveContainer>
          </ChartFrame>
        )}
      </div>

      {/* ACTIVE RUNNING MIX PROFILE TEXT BOX */}
      <section className="mt-6 rounded-lg border border-[#d9e2dc] dark:border-zinc-800 bg-white dark:bg-zinc-900 p-4 shadow-sm transition-colors duration-200">
        <div className="flex items-center gap-2 text-sm font-semibold text-canopy dark:text-emerald-400">
          <Sprout aria-hidden="true" className="size-4" />
          Active Steering Target: {activeSchedule.brand} ({activeSchedule.stage})
        </div>
        <p className="mt-2 text-sm leading-6 text-[#66736b] dark:text-zinc-300">
          {currentEc === 0 ? (
            <>
              <strong>Standard Mix Mode:</strong> Add standard volume totals to your fresh {reservoirDelta.topOffGallons} gal top-off water to hit your recipe target of <span className="font-bold text-graphite dark:text-white">{activeSchedule.targetEc} EC</span>.
            </>
          ) : (
            <>
              Your recipe requires a base of <span className="font-bold text-graphite dark:text-white">{activeSchedule.targetEc} EC</span>. Given a leftover tank reading of <span className="font-bold text-graphite dark:text-white">{currentEc} EC</span>, mix incoming {reservoirDelta.topOffGallons} gal of top-off water to <span className="font-bold text-clay dark:text-orange-400">{reservoirDelta.adjustedTopOffEc} EC</span>.
            </>
          )}
        </p>
      </section>

      {/* 💬 MULTI-MODAL CONTEXT ASYNC AI ASSISTANT WIDGET */}
      <AIChatWidget
        activeDryBack={activeDryBack}
        reservoirDelta={reservoirDelta}
        latestEnvironment={dbEnvironmentReadings.at(-1)}
        latestRunoffEc={dbDryBackLogs.at(-1)?.runoff_ec}
        activeSchedule={activeSchedule}
        leftoverGallons={leftoverGallons}
      />
    </AppShell>
  );
}

type NumberFieldProps = {
  label: string;
  value: number;
  onChange: (value: number) => void;
};

function NumberField({ label, value, onChange }: NumberFieldProps) {
  return (
    <label className="grid gap-1 text-sm font-medium text-[#526059] dark:text-zinc-300">
      {label}
      <NumberInput ariaLabel={label} value={value} onChange={onChange} />
    </label>
  );
}

type NumberInputProps = {
  ariaLabel: string;
  value: number;
  onChange: (value: number) => void;
};

function NumberInput({ ariaLabel, value, onChange }: NumberInputProps) {
  return (
    <input
      aria-label={ariaLabel}
      className="w-full rounded-md border border-[#cad6cf] dark:border-zinc-800 bg-white dark:bg-zinc-950 px-3 py-2 text-sm outline-none focus:border-canopy text-slate-900 dark:text-zinc-100 transition-colors duration-200"
      min={0}
      step="0.05"
      type="number"
      value={value}
      onChange={(event) => onChange(Number(event.target.value))}
    />
  );
}