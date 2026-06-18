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
  Trash2
} from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { SectionPanel } from "@/components/layout/SectionPanel";
import { commercialFeedSchedules } from "@/lib/cultivation";
// FIXED: Added getUserProfile and updateUserProfile to your action module destinations map!
import { 
  getCustomBlueprints, 
  saveOrUpdateBlueprint, 
  deleteCustomBlueprint, 
  getUserProfile, 
  updateUserProfile 
} from "@/app/actions";

export default function SettingsPage() {
  const [activeTab, setActiveTab] = useState("nutrients");
  const [loading, setLoading] = useState(true);
  const [customSchedules, setCustomSchedules] = useState<any[]>([]);
  const [editingSchedule, setEditingSchedule] = useState<any | null>(null);
  const [activeFeedLine, setActiveFeedLine] = useState("fox-farm-soil-veg");

  // 1. DATA MERGING ENGINE: Combine hardcoded defaults with DB overrides
  const loadBlueprints = useCallback(async () => {
    setLoading(true);
    try {
      const dbBlueprints = await getCustomBlueprints();
      setCustomSchedules(dbBlueprints || []);
      const profile = await getUserProfile();
      if (profile?.activeFeedLine) {
        setActiveFeedLine(profile.activeFeedLine);
      }
    } catch (err) {
      console.error("Failed to sync database blueprints array:", err);
    } finally {
      setLoading(false);
    }
  }, []);

  async function handleSetActiveLine(id: string, event: React.MouseEvent) {
    event.stopPropagation(); // Avoid triggering editor drawer frames
    setActiveFeedLine(id);
    await updateUserProfile({ activeFeedLine: id });
  }

  useEffect(() => {
    loadBlueprints();
  }, [loadBlueprints]);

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

  // 2. INITIALIZE EMPTY CUSTOM BLUEPRINT RECIPE STATE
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

  // 3. SAVING LOGIC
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
      loadBlueprints();
    } else {
      alert("Failed to sync recipe to cloud.");
    }
  }

  // 4. DELETING LOGIC
  async function handleDelete(id: string) {
    if (!confirm("Are you absolutely sure you want to delete this custom nutrient profile? This change will immediately affect dashboard execution targets.")) return;
    
    const result = await deleteCustomBlueprint(id);
    if (result.success) {
      setEditingSchedule(null);
      loadBlueprints();
    } else {
      alert(`Deletion failure: ${result.error || "Could not clear record."}`);
    }
  }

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

        {activeTab === "nutrients" && (
          <div className="space-y-6">
            <SectionPanel title="Master Recipe Formulations" subtitle="Modify targets and concentrations across your available brand schedules.">
              
              {loading ? (
                <div className="text-sm font-medium text-slate-400 py-12 text-center animate-pulse">
                  Querying master cloud ledger schemas...
                </div>
              ) : (
                <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
                  {/* ➕ DASHED CREATE LINE INSERTER BOX CARD */}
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

                  {/* MASTER RENDER MATRIX LOOP */}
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
                          
                          {/* ACTIVE STATUS TOGGLE BADGE LINK ANCHOR */}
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

                        {/* ACTION FOOTER ROW WITH INLINE QUICK-DELETE */}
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
                              title="Delete Custom Recipe"
                            >
                              <Trash2 className="size-4" />
                            </button>
                          ) : (
                            <button
                              type="button"
                              disabled
                              className="p-1.5 rounded-md text-slate-300 dark:text-zinc-700 cursor-not-allowed opacity-50"
                              title="System presets cannot be deleted"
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
                {/* BRAND & STAGE FORM INPUT META WRAPPER */}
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

                {/* DOSES LIST */}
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

              {/* ACTION FOOTER BAR */}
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