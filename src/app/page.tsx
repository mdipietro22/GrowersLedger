'use client';

import {
  Activity,
  Droplets,
  Gauge,
  Plus,
  Sprout,
  ThermometerSun,
  Weight,
  Cpu,
  Keyboard,
  AlertTriangle,
  ShieldAlert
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
import { addDryBackLog, getDashboardData, getUserProfile, getCustomBlueprints } from "@/app/actions";
import AIChatWidget from "@/components/AIChatWidget";

export default function Page() {
  // --- 1. CONFIGURATION PROFILE STATE ---
  const [profile, setProfile] = useState({
    experienceLevel: "Beginner",
    hasEcmeter: true,
    hasScales: true,
    hasClimateHub: true
  });

  // --- 2. LIVE DATABASE TELEMETRY STATES (UPDATED WRAPPED STEERING SPEC) ---
  const [dbDryBackLogs, setDbDryBackLogs] = useState<DryBackLog[]>([]);
  const [dbEnvironmentReadings, setDbEnvironmentReadings] = useState<EnvironmentReading[]>([]);
  const [customBlueprints, setCustomBlueprints] = useState<any[]>([]);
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
  
  // LOCAL DROPDOWN OVERRIDE STATE
  const [activeLineId, setActiveLineId] = useState("ff-trio");

  // DUAL INGESTION MODE STATE
  const [isSensorDriven, setIsSensorDriven] = useState(false);

  // --- LIVE BLUEPRINT MERGE MATRIX ENGINE ---
  const combinedSchedules = useMemo<FeedSchedule[]>(() => {
    const baseMerged = commercialFeedSchedules.map(s => {
      const match = customBlueprints.find(cb => cb.id === s.id);
      return match ? {
        ...s,
        id: match.id,
        brand: match.brand,
        stage: match.stage,
        targetEc: match.target_ec,
        doses: match.doses_json as NutrientDose[]
      } : s;
    });

    const completelyNewCustom = customBlueprints
      .filter(cb => !commercialFeedSchedules.find(s => s.id === cb.id))
      .map(cb => ({
        id: cb.id,
        brand: cb.brand,
        label: cb.brand,
        stage: cb.stage,
        targetEc: cb.target_ec,
        targetPh: 5.8,
        doses: cb.doses_json as NutrientDose[]
      }));

    return [...baseMerged, ...completelyNewCustom];
  }, [customBlueprints]);

  // --- 4. DYNAMIC SCHEDULE SELECTOR ---
  const activeSchedule = useMemo<FeedSchedule>(() => {
    return combinedSchedules.find((s) => s.id === activeLineId) || combinedSchedules[0] || commercialFeedSchedules[0];
  }, [activeLineId, combinedSchedules]);

  // --- 5. REAL-TIME DATA FETCH LOOP ---
  useEffect(() => {
    async function loadData() {
      try {
        setLoading(true);
        const data = await getDashboardData();
        setDbDryBackLogs(data.dryBackLogs || []);
        setDbEnvironmentReadings(data.environmentReadings || []);
        
        const blueprints = await getCustomBlueprints();
        setCustomBlueprints(blueprints || []);
        
        const activeProfile = await getUserProfile() as any;
        if (activeProfile) {
          setProfile({
            experienceLevel: activeProfile.experienceLevel || "Beginner",
            hasEcmeter: activeProfile.hasEcmeter,
            hasScales: activeProfile.hasScales,
            hasClimateHub: activeProfile.hasClimateHub
          });
        }
      } catch (err) {
        console.error("Error running dashboard sync updates:", err);
      } finally {
        setLoading(false);
      }
    }
    loadData();
  }, []);

  // --- 6. DATA PERSISTENCE HANDLER ---
  async function handleSaveLog() {
    setIsSaving(true);
    try {
      await addDryBackLog({
        cultivar: "Blueberry Muffin",
        containerGallons,
        wetWeight,
        dryTargetWeight,
        weight: effectiveWeight, 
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

  // --- TELEMETRY STREAM BINDINGS ---
  const sensorWeight = dbDryBackLogs[dbDryBackLogs.length - 1]?.weight ?? 14.5;
  const sensorEc = dbDryBackLogs[dbDryBackLogs.length - 1]?.runoff_ec ?? 1.45;

  const effectiveWeight = isSensorDriven ? sensorWeight : currentWeight;
  const effectiveEc = isSensorDriven ? sensorEc : currentEc;

  // --- 7. CROP-STEERING CALCULATIONS ---
  const activeDryBack = useMemo(() => {
    return calculateDryBack({
      id: "active",
      cultivar: "Active room",
      containerGallons,
      wetWeight,
      dryTargetWeight,
      weight: effectiveWeight,
      loggedAt: new Date().toISOString()
    });
  }, [containerGallons, effectiveWeight, dryTargetWeight, wetWeight]);

  const reservoirDelta = useMemo(() => {
    return calculateReservoirDelta({
      reservoirGallons,
      leftoverGallons,
      doses: activeSchedule.doses,
      currentEc: effectiveEc,
      targetEc: activeSchedule.targetEc
    });
  }, [activeSchedule.doses, activeSchedule.targetEc, effectiveEc, leftoverGallons, reservoirGallons]);

  // --- AUTOMATED REAL-TIME GROW ALERTS ENGINE (UPDATED TO LAYER 3 SPECS) ---
  const dynamicGrowAlerts = useMemo(() => {
    const alerts: Array<{ type: "danger" | "warning" | "success" | "neutral" | "critical"; text: string }> = [];
    
    // Ingest algorithmic array outputs natively from cultivation engine layers
    if (reservoirDelta.alerts && reservoirDelta.alerts.length > 0) {
      reservoirDelta.alerts.forEach(msg => {
        alerts.push({
          type: reservoirDelta.isCriticalClamp ? "critical" : "warning",
          text: msg
        });
      });
    }

    if (activeDryBack.alerts && activeDryBack.alerts.length > 0) {
      activeDryBack.alerts.forEach(msg => {
        alerts.push({
          type: "danger",
          text: msg
        });
      });
    }

    // Standard Trend Evaluations
    if (effectiveEc > 2.5) {
      alerts.push({
        type: "warning",
        text: `High Substrate Salt Accumulation detected (${effectiveEc.toFixed(2)} EC). Reduce input concentrate ratios on your next reservoir fill to avoid root lockout.`
      });
    } else if (effectiveEc < 1.0 && effectiveEc > 0) {
      alerts.push({
        type: "neutral",
        text: `Nutrient levels are lean (${effectiveEc.toFixed(2)} EC). Consider ramping up target mix baselines to match vegetative uptake spikes.`
      });
    }

    if (activeDryBack.dryBackPercent >= 85) {
      alerts.push({
        type: "danger",
        text: `Critical dry-back target reached (${activeDryBack.dryBackPercent.toFixed(0)}%). Root zone is approaching permanent wilting point. Initiate irrigation immediately.`
      });
    } else if (activeDryBack.dryBackPercent > 60) {
      alerts.push({
        type: "success",
        text: `Generative target window active (${activeDryBack.dryBackPercent.toFixed(0)}%). Dry-back goals achieved—perfect time to feed without risking root rot.`
      });
    }

    return alerts;
  }, [effectiveEc, activeDryBack, reservoirDelta]);

  const dryBackChartData = dbDryBackLogs.map((log) => ({
    time: new Date(log.loggedAt).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" }),
    weight: log.weight,
    runoff_ec: log.runoff_ec ?? 0
  }));

  if (loading) {
    return (
      <AppShell>
        <div className="flex h-[60vh] items-center justify-center text-sm font-medium text-slate-500 dark:text-zinc-400 animate-pulse">
          Loading synchronized cultivation telemetry ledger...
        </div>
      </AppShell>
    );
  }

  return (
    <AppShell>
      {/* 🚀 CULTIVATION ACTION CENTER WITH BIOLOGICAL GUARDRAIL INTERCEPTIONS */}
      <section className="mb-6 rounded-xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-5 shadow-sm">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-100 dark:border-zinc-800 pb-4">
          <div>
            <h2 className="text-base font-bold text-slate-900 dark:text-zinc-100 flex items-center gap-2">
              <Cpu className="size-5 text-canopy dark:text-emerald-400" />
              Live Control Room Diagnostics
            </h2>
            <p className="text-xs text-slate-500 dark:text-zinc-400 mt-0.5">Automated facility operational ruleset evaluations and crop telemetry data ingestion logs.</p>
          </div>

          <div className="inline-flex rounded-lg bg-stone-100 dark:bg-zinc-950 p-1 border border-slate-200 dark:border-zinc-800 self-start sm:self-auto">
            <button
              type="button"
              onClick={() => setIsSensorDriven(false)}
              className={`flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md transition-all cursor-pointer ${
                !isSensorDriven 
                  ? "bg-white dark:bg-zinc-800 text-slate-900 dark:text-white shadow-sm" 
                  : "text-slate-500 hover:text-slate-800 dark:text-zinc-400 dark:hover:text-zinc-200"
              }`}
            >
              <Keyboard className="size-3.5" /> Manual Entry
            </button>
            <button
              type="button"
              onClick={() => setIsSensorDriven(true)}
              className={`flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md transition-all cursor-pointer ${
                isSensorDriven 
                  ? "bg-white dark:bg-zinc-800 text-slate-900 dark:text-white shadow-sm" 
                  : "text-slate-500 hover:text-slate-800 dark:text-zinc-400 dark:hover:text-zinc-200"
              }`}
            >
              <Cpu className="size-3.5" /> Live Sensor Tracking
            </button>
          </div>
        </div>

        {/* COMPREHENSIVE GUARDRAIL DISPATCH SYSTEM */}
        {dynamicGrowAlerts.length > 0 && (
          <div className="mt-4 space-y-2">
            {dynamicGrowAlerts.map((alert, idx) => (
              <div 
                key={idx}
                className={`p-3 rounded-lg border text-xs font-medium flex items-start gap-2.5 transition-all duration-300 ${
                  alert.type === "critical" ? "bg-red-100 text-red-950 border-red-300 dark:bg-red-950/40 dark:text-red-300 dark:border-red-900 ring-2 ring-red-500/20" :
                  alert.type === "danger" ? "bg-red-50 text-red-800 border-red-200 dark:bg-red-950/20 dark:text-red-400 dark:border-red-900/50" :
                  alert.type === "warning" ? "bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/20 dark:text-amber-400 dark:border-amber-900" :
                  alert.type === "success" ? "bg-emerald-50 text-emerald-800 border-emerald-200 dark:bg-emerald-950/20 dark:text-emerald-400 dark:border-emerald-900" :
                  "bg-slate-50 text-slate-700 border-slate-200 dark:bg-zinc-950/40 dark:text-zinc-200 dark:border-zinc-800"
                }`}
              >
                {alert.type === "critical" ? (
                  <ShieldAlert className="size-4 shrink-0 mt-0.5 text-red-600 dark:text-red-400 animate-bounce" />
                ) : (
                  <AlertTriangle className={`size-4 shrink-0 mt-0.5 ${
                    alert.type === "danger" || alert.type === "warning" ? "text-amber-500" : "text-canopy dark:text-emerald-400"
                  }`} />
                )}
                <div className="flex-1">
                  {alert.type === "critical" && <span className="font-bold block uppercase tracking-wide text-[10px] text-red-600 dark:text-red-400 mb-0.5">Automated Interception Active</span>}
                  <span>{alert.text}</span>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* 📊 CORE TOP METRICS SUMMARY CARDS */}
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        {profile.hasScales && (
          <MetricCard
            icon={Weight}
            label="Dry-back progress"
            value={`${activeDryBack.dryBackPercent.toFixed(0)}%`}
            detail={activeDryBack.isClamped ? "System safety override clamp active." : `${activeDryBack.poundsUntilIrrigation.toFixed(1)} lb above target in ${containerGallons} gal pots.`}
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
            value={`${effectiveEc.toFixed(2)}`}
            detail={isSensorDriven ? "Streaming continuously from verified inline hardware probe terminal nodes." : "Tracked directly on dry-back logs as manual runoff entries."}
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
              <div className="grid gap-1">
                <span className="text-sm font-medium text-[#526059] dark:text-zinc-200">Current weight</span>
                <NumberInput 
                  ariaLabel="Current weight input field" 
                  value={effectiveWeight} 
                  onChange={setCurrentWeight} 
                  disabled={isSensorDriven} 
                />
                {isSensorDriven && <span className="text-[10px] text-canopy dark:text-emerald-400 font-medium">Locked to Sensor Telemetry</span>}
              </div>
            </div>
            <div className={`mt-4 rounded-md p-4 transition-colors duration-200 ${activeDryBack.isClamped ? "bg-amber-50 dark:bg-amber-950/20" : "bg-mist dark:bg-zinc-950/50"}`}>
              <div className={`flex items-center gap-2 text-sm font-semibold ${activeDryBack.isClamped ? "text-amber-600 dark:text-amber-400" : "text-canopy dark:text-emerald-400"}`}>
                <Activity aria-hidden="true" className="size-4" />
                Next watering projection
              </div>
              <p className="mt-2 text-sm leading-6 text-[#526059] dark:text-zinc-300">
                {activeDryBack.isClamped ? (
                  "Projections suspended due to telemetry error calculations. Check input container properties above."
                ) : (
                  <>Current media is {activeDryBack.dryBackPercent.toFixed(1)}% through target dry-back. Irrigate in about {activeDryBack.estimatedHoursUntilWater} hours.</>
                )}
              </p>
            </div>

            <button
              type="button"
              disabled={isSaving || activeDryBack.isClamped}
              onClick={handleSaveLog}
              className="mt-4 w-full inline-flex items-center justify-center gap-2 rounded-md bg-canopy dark:bg-emerald-600 px-3 py-2 text-sm font-semibold text-white hover:opacity-90 active:scale-[0.98] disabled:opacity-40 disabled:cursor-not-allowed transition-all cursor-pointer"
            >
              {isSaving ? "Syncing to Cloud..." : "Commit Current Weights to Supabase"}
            </button>
          </SectionPanel>
        )}

        <SectionPanel
          title="Reservoir Top-Off Matrix"
          subtitle="Dose only the missing water volume so the existing concentrate is preserved."
        >
          {/* ✨ DUAL MODE CONTRAST BOOSTED SELECTION BAR */}
          <div className="mb-4 p-3 rounded-md bg-stone-50 dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-zinc-100 flex items-center gap-1.5">
              <Sprout className="size-4 text-canopy dark:text-emerald-400" /> Select Nutrient Line:
            </span>
            <select
              value={activeLineId}
              onChange={(e) => setActiveLineId(e.target.value)}
              className="text-xs font-semibold rounded-md border border-[#cad6cf] dark:border-zinc-800 bg-white dark:bg-zinc-900 p-1.5 outline-none text-slate-800 dark:text-zinc-100 cursor-pointer focus:border-canopy"
            >
              {combinedSchedules.map((s) => (
                <option key={s.id} value={s.id} className="dark:bg-zinc-900 dark:text-zinc-100">
                  {s.brand} {s.stage ? `(${s.stage})` : ""}
                </option>
              ))}
            </select>
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            <NumberField label="Reservoir size (gal)" value={reservoirGallons} onChange={setReservoirGallons} />
            <NumberField label="Leftover volume (gal)" value={leftoverGallons} onChange={setLeftoverGallons} />
            <div className="grid gap-1">
              <div className="flex justify-between items-center">
                <span className="text-sm font-medium text-[#526059] dark:text-zinc-200">Current probe EC</span>
                {!isSensorDriven && (
                  <button 
                    type="button" 
                    onClick={() => setCurrentEc(0)} 
                    className="text-[10px] uppercase tracking-wider font-bold text-clay dark:text-orange-400 hover:underline cursor-pointer"
                  >
                    No Meter
                  </button>
                )}
              </div>
              <NumberInput 
                ariaLabel="Current probe EC" 
                value={effectiveEc} 
                onChange={setCurrentEc} 
                disabled={isSensorDriven}
              />
              {isSensorDriven && <span className="text-[10px] text-canopy dark:text-emerald-400 font-medium">Locked to Sensor Telemetry</span>}
            </div>
          </div>
          
          <div className="mt-4 space-y-3">
            {activeSchedule.doses.map((dose: NutrientDose, index: number) => (
              <div key={`${dose.product}-${index}`} className="grid gap-3 sm:grid-cols-[1fr_140px_120px]">
                <div className="rounded-md border border-[#cad6cf] dark:border-zinc-800 bg-[#f8faf9] dark:bg-zinc-900 text-slate-700 dark:text-zinc-300 px-3 py-2 text-sm">
                  {dose.product}
                </div>
                <div className="rounded-md border border-[#cad6cf] dark:border-zinc-800 bg-[#f8faf9] dark:bg-zinc-900 text-slate-700 dark:text-zinc-300 px-3 py-2 text-sm text-center">
                  {dose.mlPerGallon} mL/gal
                </div>
                <div className={`rounded-md border dark:border-zinc-800 px-3 py-2 text-sm font-semibold text-center sm:text-left transition-colors duration-200 ${
                  reservoirDelta.isCriticalClamp ? "bg-red-50 dark:bg-red-950/40 text-red-600 dark:text-red-400" : "bg-[#f4f1ea] dark:bg-zinc-950 text-clay dark:text-orange-400"
                }`}>
                  {reservoirDelta.nutrientsToAdd[index]?.totalMl ?? 0} ml
                </div>
              </div>
            ))}
          </div>
        </SectionPanel>
      </div>

      {/* 📈 ANALYTICS CHARTS */}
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
      <section className={`mt-6 rounded-lg border p-4 shadow-sm transition-colors duration-200 ${
        reservoirDelta.isCriticalClamp ? "bg-red-50 border-red-200 dark:bg-red-950/20 dark:border-red-900" : "border-[#d9e2dc] dark:border-zinc-800 bg-white dark:bg-zinc-900"
      }`}>
        <div className={`flex items-center gap-2 text-sm font-semibold ${reservoirDelta.isCriticalClamp ? "text-red-600 dark:text-red-400" : "text-canopy dark:text-emerald-400"}`}>
          <Sprout aria-hidden="true" className="size-4" />
          Active Steering Target: {activeSchedule.brand} ({activeSchedule.stage})
        </div>
        <p className="mt-2 text-sm leading-6 text-[#66736b] dark:text-zinc-300">
          {effectiveEc === 0 ? (
            <>
              <strong>Standard Mix Mode:</strong> Add standard volume totals to your fresh {reservoirDelta.topOffGallons} gal top-off water to hit your recipe target of <span className="font-bold text-graphite dark:text-white">{activeSchedule.targetEc} EC</span>.
            </>
          ) : (
            <>
              Your recipe requires a base of <span className="font-bold text-graphite dark:text-white">{activeSchedule.targetEc} EC</span>. Given a leftover tank reading of <span className="font-bold text-graphite dark:text-white">{effectiveEc} EC</span>, mix incoming {reservoirDelta.topOffGallons} gal of top-off water to <span className={`font-bold ${reservoirDelta.isCriticalClamp ? 'text-red-600 dark:text-red-400' : 'text-clay dark:text-orange-400'}`}>{reservoirDelta.adjustedTopOffEc} EC</span>.
            </>
          )}
        </p>
      </section>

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
  disabled?: boolean;
};

function NumberField({ label, value, onChange, disabled }: NumberFieldProps) {
  return (
    <label className="grid gap-1 text-sm font-medium text-[#526059] dark:text-zinc-200">
      {label}
      <NumberInput ariaLabel={label} value={value} onChange={onChange} disabled={disabled} />
    </label>
  );
}

type NumberInputProps = {
  ariaLabel: string;
  value: number;
  onChange: (value: number) => void;
  disabled?: boolean;
};

function NumberInput({ ariaLabel, value, onChange, disabled }: NumberInputProps) {
  return (
    <input
      aria-label={ariaLabel}
      className="w-full rounded-md border border-[#cad6cf] dark:border-zinc-800 bg-white dark:bg-zinc-950 px-3 py-2 text-sm outline-none focus:border-canopy text-slate-900 dark:text-zinc-100 transition-colors duration-200 disabled:opacity-50 disabled:bg-slate-50 dark:disabled:bg-zinc-900"
      min={0}
      step="0.05"
      type="number"
      value={value}
      onChange={(event) => onChange(Number(event.target.value))}
      disabled={disabled}
    />
  );
}