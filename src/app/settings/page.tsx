//src/app/settings/page.tsx

"use client";

import { useState, useEffect, useCallback } from "react";
import { 
  Sprout, 
  Gauge, 
  Layers, 
  FlaskConical, 
  Sliders,
  FileText,
  Plus,
  X,
  Save,
  Trash2,
  Cpu,
  Key,
  User,
  Lock,
  Radio,
  CheckCircle2
} from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { SectionPanel } from "@/components/layout/SectionPanel";
import { commercialFeedSchedules } from "@/lib/cultivation";
import { 
  getCustomBlueprints, 
  saveOrUpdateBlueprint, 
  deleteCustomBlueprint, 
  getUserProfile, 
  updateUserProfile,
  forceHardwareTelemetrySync
} from "@/app/actions";
import { validateHardwareCredentials } from "@/app/actions";
import { createClient } from "@supabase/supabase-js";
const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
);

export default function SettingsPage() {
  const [activeTab, setActiveTab] = useState("hardware");
  const [loading, setLoading] = useState(true);
  const [savingHardware, setSavingHardware] = useState(false);
  const [customSchedules, setCustomSchedules] = useState<any[]>([]);
  const [editingSchedule, setEditingSchedule] = useState<any | null>(null);
  const [activeFeedLine, setActiveFeedLine] = useState("fox-farm-soil-veg");

  // --- HARDWARE TELEMETRY INTEGRATION STATE ---
  const [hasClimateHub, setHasClimateHub] = useState(false);
  const [controllerBrand, setControllerBrand] = useState("");
  const [controllerToken, setControllerToken] = useState("");
  const [controllerUsername, setControllerUsername] = useState("");
  const [controllerPassword, setControllerPassword] = useState("");
  const [syncErrorMessage, setSyncErrorMessage] = useState<string | null>(null);

  // 🌍 COMPREHENSIVE CONSUMER & COMMERCIAL HARDWARE ECOSYSTEMS
  const hardwareBrands = [
    { id: "vivosun", name: "Vivosun Smart Hub", authType: "credentials", description: "Sync environment data directly from your Vivosun App cloud profile." },
    { id: "ac-infinity", name: "AC Infinity UIS", authType: "credentials", description: "Connect Controller 69/76 parameters using your standard UIS app credentials." },
    { id: "mars-hydro", name: "Mars Hydro iHub", authType: "credentials", description: "Stream ambient data lines from your Mars Hydro smart power strips and devices." },
    { id: "spiderfarmer", name: "SpiderFarmer Ecosystem", authType: "token", description: "Link local open-source and enterprise agricultural hardware nodes." },
    { id: "pulse", name: "Pulse Labs One/Pro", authType: "token", description: "Stream live ambient sensor metrics directly using continuous API developer keys." },
    { id: "trolmaster", name: "TrolMaster Hydro-X", authType: "token", description: "Connect via direct OpenAPI application cluster registration tokens." },
    { id: "custom-hub", name: "Custom DIY / Webhook Hub", authType: "token", description: "Inject JSON data streams directly via local network webhook triggers." }
  ];

  const loadProfileAndBlueprints = useCallback(async () => {
    setLoading(true);
    try {
      const dbBlueprints = await getCustomBlueprints();
      setCustomSchedules(dbBlueprints || []);
      
      const profile = await getUserProfile();
      if (profile) {
        if (profile.activeFeedLine) setActiveFeedLine(profile.activeFeedLine);
        
        setHasClimateHub(!!profile.hasClimateHub);
        setControllerBrand(profile.controllerBrand || "");
        setControllerToken(profile.controllerToken || "");
        setControllerUsername(profile.controllerUsername || "");
        setControllerPassword(profile.controllerPassword || "");

        setSyncErrorMessage((profile as any).sync_error_message || null);
      }
    } catch (err) {
      console.error("Failed to sync profile configuration maps:", err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadProfileAndBlueprints();
  }, [loadProfileAndBlueprints]);

  async function handleSetActiveLine(id: string, event: React.MouseEvent) {
    event.stopPropagation();
    setActiveFeedLine(id);
    await updateUserProfile({ activeFeedLine: id });
  }

  async function handleSaveHardwareSettings(e: React.FormEvent) {
    e.preventDefault();
    setSavingHardware(true);
    
    try {
      // 1. Authenticate the active user session directly via Supabase Auth
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) throw new Error("No active session initialized.");
  
      const isBrandMapped = controllerBrand.trim() !== "";
      
      if (isBrandMapped) {
        // Package up the current inputs
        let targetCredentials: Record<string, string> = {};
        if (selectedBrandConfig?.authType === "token") {
          targetCredentials = { hardware_api_token: controllerToken.trim() };
        } else {
          targetCredentials = {
            username: controllerUsername.trim(),
            password: controllerPassword.trim()
          };
        }

      // We ping the brand API immediately to verify the inputs are pristine
      const validation = await validateHardwareCredentials(controllerBrand, targetCredentials);
      
      if (!validation.success) {
        // Halt execution and alert the user without saving garbage data to your DB
        alert(`❌ Authentication Failed: ${validation.error}`);
        setSavingHardware(false);
        return; 
      }

// If validation succeeds, proceed with saving to user_hardware_connections
const { error: upsertError } = await supabase
.from('user_hardware_connections')
.upsert({
  user_id: user.id,
  provider_id: controllerBrand,
  credentials: targetCredentials,
  is_active: true,
  updated_at: new Date().toISOString()
}, {
  onConflict: 'user_id,provider_id'
});

if (upsertError) throw upsertError;
} else {
await supabase
.from('user_hardware_connections')
.update({ is_active: false })
.eq('user_id', user.id);
}
      
await updateUserProfile({
  hasClimateHub: isBrandMapped,
  controllerBrand: isBrandMapped ? controllerBrand : "",
});

setHasClimateHub(isBrandMapped);
alert(`⚡ Connection verified and active! Your ${selectedBrandConfig?.name} integration is completely operational.`);
await loadProfileAndBlueprints();
} catch (err: any) {
console.error(err);
alert(`System error: ${err.message}`);
} finally {
setSavingHardware(false);
}
}

// --- MANUAL TELEMETRY PULL FUNCTION ---
const [syncingNow, setSyncingNow] = useState(false);
async function handleManualHardwarePull() {
  setSyncingNow(true);
  try {
    const result = await forceHardwareTelemetrySync(controllerBrand);
    if (result.success) {
      alert(`⚡ Sync Complete! Pulled fresh climate data from your ${hardwareBrands.find(b => b.id === controllerBrand)?.name || 'device'} gateway at ${result.timestamp}. Check your main dashboard room chart!`);
      // Reload parameters cleanly to show live changes
      await loadProfileAndBlueprints();
    } else {
      alert(`Sync Failure: ${result.error}`);
    }
  } catch (err) {
    alert("Failed to reach data gateway pipelines.");
  } finally {
    setSyncingNow(false);
  }
}

  const allSchedules = [
    ...commercialFeedSchedules.map(s => {
      const override = customSchedules.find(cs => cs.id === s.id);
      return override ? {
        id: override.id,
        brand: override.brand,
        stage: override.stage,
        targetEc: override.target_ec,
        doses: override.doses_json,
        isCustom: override.is_custom
      } : { ...s, isCustom: false };
    }),
    ...customSchedules
      .filter(cs => !commercialFeedSchedules.find(s => s.id === cs.id))
      .map(cs => ({
        id: cs.id,
        brand: cs.brand,
        stage: cs.stage,
        targetEc: cs.target_ec,
        doses: cs.doses_json,
        isCustom: cs.is_custom
      }))
  ];

  function handleInitCreate() {
    setEditingSchedule({
      id: `custom-${crypto.randomUUID()}`,
      brand: "",
      stage: "",
      targetEc: 1.8,
      doses: [
        { product: "Base Part A", mlPerGallon: 4.0 },
        { product: "Base Part B", mlPerGallon: 4.0 }
      ],
      isCustom: true
    });
  }

  async function handleSave() {
    if (!editingSchedule) return;
    if (!editingSchedule.brand.trim()) {
      alert("Please provide a manufacturer or brand name before saving.");
      return;
    }

    const result = await saveOrUpdateBlueprint({
      id: editingSchedule.id,
      brand: editingSchedule.brand,
      stage: editingSchedule.stage || "All Cycles",
      target_ec: editingSchedule.targetEc,
      doses_json: editingSchedule.doses
    });

    if (result.success) {
      setEditingSchedule(null);
      loadProfileAndBlueprints();
    } else {
      alert("Failed to sync recipe to cloud.");
    }
  }

  async function handleDelete(id: string) {
    if (!confirm("Are you absolutely sure you want to delete this custom nutrient profile? This change will immediately affect dashboard execution targets.")) return;
    
    const result = await deleteCustomBlueprint(id);
    if (result.success) {
      setEditingSchedule(null);
      loadProfileAndBlueprints();
    } else {
      alert(`Deletion failure: ${result.error || "Could not clear record."}`);
    }
  }

  const selectedBrandConfig = hardwareBrands.find(b => b.id === controllerBrand);

  return (
    <AppShell>
      <div className="space-y-6 relative">
        {/* PAGE HEADER */}
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-zinc-100">Control Room Settings</h1>
          <p className="text-sm text-slate-500 dark:text-zinc-400 mt-1">Configure system architectures and master facility recipes.</p>
        </div>

        {/* TABS */}
        <div className="border-b border-slate-200 dark:border-zinc-800">
          <nav className="-mb-px flex space-x-8">
            {["hardware", "nutrients", "supplies"].map((tab) => {
              const isActive = activeTab === tab;
              return (
                <button
                  key={tab}
                  onClick={() => setActiveTab(tab)}
                  className={`border-b-2 py-4 px-1 text-sm font-medium transition-colors capitalize cursor-pointer ${
                    isActive 
                      ? "border-canopy text-canopy dark:text-emerald-400 font-bold" 
                      : "border-transparent text-slate-500 dark:text-zinc-400 hover:text-slate-800 dark:hover:text-zinc-200"
                  }`}
                >
                  {tab === "nutrients" ? "Nutrient Feed Library" : tab === "hardware" ? "Hardware Connections" : "Purchases & Supplies"}
                </button>
              );
            })}
          </nav>
        </div>

        {/* ======================================================= */}
        {/* HARDWARE CONNECTIONS VIEW PANEL                         */}
        {/* ======================================================= */}
        {activeTab === "hardware" && (
          <div className="space-y-6 animate-in fade-in duration-200">
            <SectionPanel 
              title="Environmental & Sensor Telemetry Hub" 
              subtitle="Link automated climate hardware ecosystems to parse live ambient metrics directly into analytics tracking arrays."
            >
              {loading ? (
                <div className="text-sm font-medium text-slate-400 py-12 text-center animate-pulse">
                  Querying facility hardware mapping profiles...
                </div>
              ) : (
                <form onSubmit={handleSaveHardwareSettings} className="space-y-8">
                  
{/* LIVE HARDWARE INTEGRATION STATUS COMPONENT */}
<div className={`p-4 rounded-xl border flex flex-col sm:flex-row sm:items-center justify-between gap-4 transition-all ${
       controllerBrand 
         ? "bg-emerald-50/50 dark:bg-emerald-950/10 border-emerald-200 dark:border-emerald-900/40" 
         : "bg-slate-50 dark:bg-zinc-900/40 border-slate-200 dark:border-zinc-800"
     }`}>
       <div className="flex items-center gap-3">
         <div className={`p-2.5 rounded-lg border shrink-0 ${
           controllerBrand 
             ? "bg-emerald-500 text-white border-emerald-400" 
             : "bg-slate-200 dark:bg-zinc-800 text-slate-400 dark:text-zinc-500 border-transparent"
         }`}>
           <Radio className={`size-5 ${controllerBrand ? "animate-pulse" : ""}`} />
         </div>
         <div>
           <h4 className="text-sm font-bold text-slate-900 dark:text-zinc-100">
             {controllerBrand ? `${hardwareBrands.find(b => b.id === controllerBrand)?.name} Active` : "No Hardware Channels Mapped"}
           </h4>
           <p className="text-xs text-slate-500 dark:text-zinc-400 mt-0.5">
             {controllerBrand 
               ? `Receiving continuous aggregated data packets from your verified ${hardwareBrands.find(b => b.id === controllerBrand)?.name} profile layout.` 
               : "System execution currently running using standard manual ambient condition charting."
             }
           </p>
         </div>
       </div>
       
       {/* DYNAMIC ACTION TRIGGER AND STATUS PILL GRID */}
       <div className="flex items-center gap-2 self-end sm:self-auto">
         {controllerBrand && (
           <>
             <button
               type="button"
               onClick={handleManualHardwarePull}
               disabled={syncingNow}
               className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-700 dark:text-zinc-200 bg-white dark:bg-zinc-900 hover:bg-slate-50 dark:hover:bg-zinc-800 px-3 py-1.5 rounded-md border border-slate-200 dark:border-zinc-800 shadow-sm transition-all cursor-pointer disabled:opacity-50"
             >
               <Cpu className={`size-3.5 ${syncingNow ? "animate-spin" : ""}`} />
               {syncingNow ? "Pulling Stream..." : "Sync Device Now"}
             </button>
             
             <span className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-600 dark:text-emerald-400 bg-emerald-100/60 dark:bg-emerald-950/40 px-2.5 py-1.5 rounded-full border border-emerald-200/40 shrink-0">
               <span className="size-2 rounded-full bg-emerald-500 animate-ping" />
               Connected
             {syncErrorMessage && (
              <p className="text-xs text-red-500 font-medium mt-1">
                ⚠️ Syncing halted: Your provider API rejected your login. Please update your connection keys.
              </p>
              )}             
              </span>
           </>
         )}
       </div>
     </div>

                  {/* STEP 1: SELECT HARDWARE SMART PLATFORM */}
                  <div className="space-y-3">
                    <label className="text-xs font-bold uppercase tracking-wider text-slate-400 dark:text-zinc-500 flex items-center gap-1.5">
                      <Cpu className="size-3.5 text-canopy dark:text-emerald-400" /> Step 1: Select Your Smart Controller Ecosystem
                    </label>
                    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                      {hardwareBrands.map((brand) => {
                        const isSelected = controllerBrand === brand.id;
                        return (
                          <div
                            key={brand.id}
                            onClick={() => {
                              setControllerBrand(controllerBrand === brand.id ? "" : brand.id);
                              setControllerToken("");
                              setControllerUsername("");
                              setControllerPassword("");
                            }}
                            className={`p-4 rounded-xl border bg-white dark:bg-zinc-900 shadow-sm flex flex-col justify-between space-y-3 cursor-pointer select-none transition-all hover:border-canopy dark:hover:border-emerald-500 ${
                              isSelected 
                                ? "border-emerald-500 dark:border-emerald-500 ring-2 ring-emerald-500/10" 
                                : "border-slate-200 dark:border-zinc-800"
                            }`}
                          >
                            <div className="flex items-start justify-between">
                              <h3 className="font-bold text-sm text-slate-900 dark:text-zinc-100">{brand.name}</h3>
                              <div className={`size-4 rounded-full border flex items-center justify-center text-white shrink-0 ${
                                isSelected ? "bg-emerald-500 border-emerald-500" : "border-slate-300 dark:border-zinc-700"
                              }`}>
                                {isSelected && <span className="text-[10px]">✓</span>}
                              </div>
                            </div>
                            <p className="text-xs text-slate-400 dark:text-zinc-500 leading-normal">{brand.description}</p>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  {/* STEP 2: RENDER REQUIRED HANDSHAKE INPUT FIELDS DYNAMICALLY */}
                  {controllerBrand && selectedBrandConfig && (
                    <div className="space-y-4 p-5 bg-slate-50 dark:bg-zinc-950/40 rounded-xl border border-slate-200 dark:border-zinc-800 animate-in slide-in-from-top-2 duration-200">
                      <div>
                        <h4 className="text-sm font-bold text-slate-950 dark:text-zinc-200 flex items-center gap-1.5">
                          <Key className="size-4 text-canopy dark:text-emerald-400" /> Step 2: Authenticate Live Stream Integration
                        </h4>
                        <p className="text-xs text-slate-400 dark:text-zinc-500 mt-0.5">
                          {selectedBrandConfig.authType === "token" 
                            ? "Input your direct API access key or developer webhook string below." 
                            : `Enter the account details associated with your mobile ${selectedBrandConfig.name} application.`
                          }
                        </p>
                      </div>

                      <div className="grid gap-4 md:grid-cols-2 max-w-xl pt-2">
                        {selectedBrandConfig.authType === "token" ? (
                          <div className="space-y-1.5 col-span-2">
                            <label className="text-xs font-bold uppercase text-slate-400 dark:text-zinc-500">Secure Access Key / Token String</label>
                            <div className="relative">
                              <Key className="absolute left-3 top-2.5 size-4 text-slate-400" />
                              <input 
                                type="password"
                                placeholder="sk_live_app_token..."
                                value={controllerToken}
                                onChange={(e) => setControllerToken(e.target.value)}
                                className="w-full rounded-md border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 py-2 pl-9 pr-3 text-sm outline-none focus:border-canopy text-slate-900 dark:text-zinc-100"
                                required
                              />
                            </div>
                          </div>
                        ) : (
                          <>
                            <div className="space-y-1.5 col-span-2 sm:col-span-1">
                              <label className="text-xs font-bold uppercase text-slate-400 dark:text-zinc-500">App Login Email / Username</label>
                              <div className="relative">
                                <User className="absolute left-3 top-2.5 size-4 text-slate-400" />
                                <input 
                                  type="text"
                                  placeholder="grower@room1.com"
                                  value={controllerUsername}
                                  onChange={(e) => setControllerUsername(e.target.value)}
                                  className="w-full rounded-md border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 py-2 pl-9 pr-3 text-sm outline-none focus:border-canopy text-slate-900 dark:text-zinc-100"
                                  required
                                />
                              </div>
                            </div>
                            <div className="space-y-1.5 col-span-2 sm:col-span-1">
                              <label className="text-xs font-bold uppercase text-slate-400 dark:text-zinc-500">App Connection Password</label>
                              <div className="relative">
                                <Lock className="absolute left-3 top-2.5 size-4 text-slate-400" />
                                <input 
                                  type="password"
                                  placeholder="••••••••"
                                  value={controllerPassword}
                                  onChange={(e) => setControllerPassword(e.target.value)}
                                  className="w-full rounded-md border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 py-2 pl-9 pr-3 text-sm outline-none focus:border-canopy text-slate-900 dark:text-zinc-100"
                                  required
                                />
                              </div>
                            </div>
                          </>
                        )}
                      </div>
                    </div>
                  )}

                  {/* FORM TRIGGER ROW SUBMIT */}
                  <div className="pt-4 border-t border-slate-200 dark:border-zinc-800 flex justify-end">
                    <button
                      type="submit"
                      disabled={savingHardware}
                      className="bg-canopy dark:bg-emerald-600 text-white px-5 py-2.5 rounded-md font-bold text-sm flex items-center justify-center gap-2 hover:opacity-90 shadow-md transition-all cursor-pointer disabled:opacity-50"
                    >
                      <Save className="size-4" /> 
                      {savingHardware ? "Configuring Stream channels..." : "Save Hardware Configuration"}
                    </button>
                  </div>
                </form>
              )}
            </SectionPanel>
          </div>
        )}

        {/* ======================================================= */}
        {/* NUTRIENT FEED LIBRARY VIEW PANEL                        */}
        {/* ======================================================= */}
        {activeTab === "nutrients" && (
          <div className="space-y-6 animate-in fade-in duration-200">
            <SectionPanel title="Master Recipe Formulations" subtitle="Modify targets and concentrations across your available brand schedules.">
              {loading ? (
                <div className="text-sm font-medium text-slate-400 py-12 text-center animate-pulse">
                  Querying master cloud ledger schemas...
                </div>
              ) : (
                <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
                  <button
                    type="button"
                    onClick={handleInitCreate}
                    className="flex flex-col items-center justify-center h-full min-h-[220px] rounded-xl border-2 border-dashed border-slate-300 dark:border-zinc-800 bg-stone-50/40 dark:bg-zinc-950/20 hover:bg-stone-50 dark:hover:bg-zinc-900/40 hover:border-canopy dark:hover:border-emerald-500 transition-all cursor-pointer group text-center p-6"
                  >
                    <div className="rounded-full bg-white dark:bg-zinc-900 p-3 shadow-sm border border-slate-200 dark:border-zinc-800 group-hover:scale-110 transition-transform">
                      <Plus className="size-5 text-slate-500 dark:text-zinc-400 group-hover:text-canopy dark:group-hover:text-emerald-400" />
                    </div>
                    <span className="mt-3 text-sm font-bold text-slate-700 dark:text-zinc-200">Create Custom Line</span>
                    <span className="text-xs text-slate-400 dark:text-zinc-500 mt-1 max-w-[180px]">Deploy fresh localized brand formulations</span>
                  </button>

                  {allSchedules.map((schedule) => {
                    const isCurrentlyActive = activeFeedLine === schedule.id;
                    return (
                      <div 
                        key={schedule.id} 
                        className={`p-5 rounded-xl border bg-white dark:bg-zinc-900 shadow-sm flex flex-col justify-between space-y-4 transition-all hover:shadow-md relative ${
                          isCurrentlyActive 
                            ? "border-emerald-500 dark:border-emerald-500 ring-2 ring-emerald-500/20" 
                            : "border-slate-200 dark:border-zinc-800"
                        }`}
                      >
                        <div className="flex items-center justify-between">
                          <span className={`text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded ${
                            schedule.isCustom 
                              ? "bg-amber-50 dark:bg-amber-950/30 text-amber-700 dark:text-amber-400 border border-amber-200/40" 
                              : "bg-slate-100 dark:bg-zinc-800 text-slate-400 dark:text-zinc-500"
                          }`}>
                            {schedule.isCustom ? "Custom" : "System Preset"}
                          </span>
                          
                          <button
                            type="button"
                            onClick={(e) => handleSetActiveLine(schedule.id, e)}
                            className={`text-xs font-bold px-2 py-0.5 rounded transition-all cursor-pointer ${
                              isCurrentlyActive 
                                ? "bg-emerald-500 text-white shadow-sm" 
                                : "bg-stone-50 hover:bg-stone-100 dark:bg-zinc-950 dark:hover:bg-zinc-800 text-slate-500 dark:text-zinc-400 border border-slate-200 dark:border-zinc-800"
                            }`}
                          >
                            {isCurrentlyActive ? "✓ Active" : "Set Active"}
                          </button>
                        </div>

                        <div>
                          <h3 className="font-bold text-base text-slate-900 dark:text-zinc-100 flex items-center gap-2 truncate">
                            <FlaskConical className="size-4 text-canopy dark:text-emerald-400 shrink-0" />
                            {schedule.brand || "Unnamed Recipe"}
                          </h3>
                          <div className="mt-3 space-y-1.5 text-xs text-slate-700 dark:text-zinc-300">
                            <div className="flex justify-between">
                              <span className="text-slate-500 dark:text-zinc-400">Target Baseline:</span>
                              <span className="font-semibold text-slate-900 dark:text-zinc-100">{schedule.targetEc} EC</span>
                            </div>
                            <div className="flex justify-between">
                              <span className="text-slate-500 dark:text-zinc-400">Concentrates:</span>
                              <span className="font-semibold text-slate-900 dark:text-zinc-100">{schedule.doses?.length || 0} Parts</span>
                            </div>
                          </div>
                        </div>

                        <div className="pt-3 border-t border-slate-100 dark:border-zinc-800 flex items-center gap-2">
                          <button 
                            type="button"
                            onClick={() => setEditingSchedule(JSON.parse(JSON.stringify(schedule)))}
                            className="flex-1 inline-flex items-center justify-center gap-1 rounded-md bg-stone-50 dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800 py-1.5 text-xs font-medium text-slate-700 dark:text-zinc-300 hover:bg-stone-100 dark:hover:bg-zinc-900 transition-colors cursor-pointer"
                          >
                            <Sliders className="size-3" /> Edit PPMs
                          </button>

                          {schedule.isCustom ? (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                handleDelete(schedule.id);
                              }}
                              className="p-1.5 rounded-md border border-slate-200 dark:border-zinc-800 text-slate-400 dark:text-zinc-500 hover:text-red-600 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 transition-all cursor-pointer"
                            >
                              <Trash2 className="size-4" />
                            </button>
                          ) : (
                            <button
                              type="button"
                              disabled
                              className="p-1.5 rounded-md text-slate-300 dark:text-zinc-700 cursor-not-allowed opacity-50"
                            >
                              <Trash2 className="size-4" />
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </SectionPanel>
          </div>
        )}

        {/* 🛠️ SLIDE-OVER RECIPE EDITOR */}
        {editingSchedule && (
          <div className="fixed inset-0 z-50 flex justify-end bg-slate-900/40 backdrop-blur-sm">
            <div className="w-full max-w-lg bg-white dark:bg-zinc-900 h-full shadow-2xl flex flex-col animate-in slide-in-from-right duration-300 border-l border-slate-200 dark:border-zinc-800">
              <div className="p-6 border-b border-slate-200 dark:border-zinc-800 flex items-center justify-between">
                <div>
                  <h2 className="text-xl font-bold text-slate-900 dark:text-zinc-100">
                    {editingSchedule.brand ? "Edit Recipe parts" : "New Formulation Parameters"}
                  </h2>
                  <p className="text-sm text-slate-500 dark:text-zinc-400">
                    {editingSchedule.brand ? `${editingSchedule.brand} (${editingSchedule.stage})` : "Configure brand matrix properties"}
                  </p>
                </div>
                <button onClick={() => setEditingSchedule(null)} className="p-2 hover:bg-slate-100 dark:hover:bg-zinc-800 rounded-full cursor-pointer"><X className="size-5 text-slate-500 dark:text-zinc-400" /></button>
              </div>

              <div className="flex-1 overflow-y-auto p-6 space-y-6">
                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-1 col-span-2 sm:col-span-1">
                    <label className="text-xs font-bold uppercase text-slate-400 dark:text-zinc-400">Brand / Line Name</label>
                    <input 
                      type="text"
                      placeholder="e.g., Athena Pro"
                      value={editingSchedule.brand} 
                      onChange={(e) => setEditingSchedule({...editingSchedule, brand: e.target.value})}
                      className="w-full rounded-md border border-slate-200 dark:border-zinc-800 bg-slate-50 dark:bg-zinc-950 p-2 text-sm outline-none focus:border-canopy text-slate-900 dark:text-zinc-100"
                    />
                  </div>
                  <div className="space-y-1 col-span-2 sm:col-span-1">
                    <label className="text-xs font-bold uppercase text-slate-400 dark:text-zinc-400">Cultivation Stage</label>
                    <input 
                      type="text"
                      placeholder="e.g., Late Flower"
                      value={editingSchedule.stage} 
                      onChange={(e) => setEditingSchedule({...editingSchedule, stage: e.target.value})}
                      className="w-full rounded-md border border-slate-200 dark:border-zinc-800 bg-slate-50 dark:bg-zinc-950 p-2 text-sm outline-none focus:border-canopy text-slate-900 dark:text-zinc-100"
                    />
                  </div>
                  <div className="space-y-1 col-span-2 sm:col-span-1">
                    <label className="text-xs font-bold uppercase text-slate-400 dark:text-zinc-400">Target EC Baseline</label>
                    <input 
                      type="number" step="0.1"
                      value={editingSchedule.targetEc} 
                      onChange={(e) => setEditingSchedule({...editingSchedule, targetEc: parseFloat(e.target.value) || 0})}
                      className="w-full rounded-md border border-slate-200 dark:border-zinc-800 bg-slate-50 dark:bg-zinc-950 p-2 text-sm outline-none focus:border-canopy text-slate-900 dark:text-zinc-100"
                    />
                  </div>
                </div>

                <div className="space-y-3">
                  <label className="text-xs font-bold uppercase text-slate-400 dark:text-zinc-400">Nutrient Components (mL/gal)</label>
                  {editingSchedule.doses?.map((dose: any, idx: number) => (
                    <div key={idx} className="flex gap-2 items-center">
                      <input 
                        value={dose.product} 
                        onChange={(e) => {
                          const newDoses = [...editingSchedule.doses];
                          newDoses[idx].product = e.target.value;
                          setEditingSchedule({...editingSchedule, doses: newDoses});
                        }}
                        className="flex-1 rounded-md border border-slate-200 dark:border-zinc-800 bg-slate-50 dark:bg-zinc-950 p-2 text-sm text-slate-900 dark:text-zinc-100"
                      />
                      <input 
                        type="number" step="0.1"
                        value={dose.mlPerGallon} 
                        onChange={(e) => {
                          const newDoses = [...editingSchedule.doses];
                          newDoses[idx].mlPerGallon = parseFloat(e.target.value) || 0;
                          setEditingSchedule({...editingSchedule, doses: newDoses});
                        }}
                        className="w-20 rounded-md border border-slate-200 dark:border-zinc-800 bg-slate-50 dark:bg-zinc-950 p-2 text-sm text-center text-slate-900 dark:text-zinc-100"
                      />
                      <button 
                        type="button"
                        onClick={() => {
                          const newDoses = editingSchedule.doses.filter((_: any, i: number) => i !== idx);
                          setEditingSchedule({...editingSchedule, doses: newDoses});
                        }}
                        className="p-2 text-slate-400 hover:text-red-500 cursor-pointer"
                      >
                        <Trash2 className="size-4" />
                      </button>
                    </div>
                  ))}
                  <button 
                    type="button"
                    onClick={() => setEditingSchedule({...editingSchedule, doses: [...(editingSchedule.doses || []), { product: "New Additive", mlPerGallon: 0 }]})}
                    className="w-full py-2 border-2 border-dashed border-slate-200 dark:border-zinc-800 rounded-md text-xs font-semibold text-slate-400 hover:border-canopy hover:text-canopy transition-colors cursor-pointer"
                  >
                    + Add Nutrient Part
                  </button>
                </div>
              </div>

              <div className="p-6 border-t border-slate-200 dark:border-zinc-800 bg-slate-50 dark:bg-zinc-900/50 flex items-center justify-between gap-3">
                {editingSchedule.isCustom ? (
                  <button
                    type="button"
                    onClick={() => handleDelete(editingSchedule.id)}
                    className="px-4 py-2.5 rounded-md border border-red-200 dark:border-red-900/40 bg-red-50 dark:bg-red-950/20 text-xs font-bold text-red-600 dark:text-red-400 hover:bg-red-100 dark:hover:bg-red-950/50 transition-colors flex items-center gap-1.5 cursor-pointer"
                  >
                    <Trash2 className="size-4" /> Delete Profile
                  </button>
                ) : (
                  <div className="text-[11px] text-slate-400 dark:text-zinc-500 max-w-[150px] font-medium leading-tight">
                    Locked system default recipe template.
                  </div>
                )}

                <button 
                  type="button"
                  onClick={handleSave}
                  className="flex-1 max-w-xs bg-canopy dark:bg-emerald-600 text-white py-2.5 rounded-md font-bold text-sm flex items-center justify-center gap-2 hover:opacity-90 shadow-lg shadow-emerald-500/10 cursor-pointer"
                >
                  <Save className="size-4" /> Save Recipe Changes
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </AppShell>
  );
}