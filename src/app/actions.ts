"use server";

import { db } from "@/lib/db";
import { revalidatePath } from "next/cache";
import { generateMockTelemetrySnapshot } from "@/workers/environment-sync";

/**
 * FETCH ACTIONS (Read)
 */
export async function getDashboardData() {
  try {
    await generateMockTelemetrySnapshot();
  } catch (err) {
    console.error("Telemetry heartbeat pass through:", err);
  }

  // Query your real HistoryLog table using the generated camelCase client accessor
  const rawLogs = await db.historyLog.findMany({
    orderBy: { created_at: "desc" },
    take: 30,
  }) || [];

  const chronologicalLogs = [...rawLogs].reverse();

  return {
    dryBackLogs: chronologicalLogs.map((log) => {
      const percentage = log.dry_back ?? 0;
      const calculatedWeight = 18.4 - ((18.4 - 13.2) * (percentage / 100));

      return {
        id: log.id,
        cultivar: log.stage || "Flower Room",
        containerGallons: 5,
        wetWeight: 18.4,
        dryTargetWeight: 13.2,
        weight: Number(calculatedWeight.toFixed(1)),
        runoff_ec: log.runoff_ec ?? 0,
        loggedAt: log.created_at ? new Date(log.created_at).toISOString() : new Date().toISOString(),
      };
    }),

    environmentReadings: chronologicalLogs.map((log) => ({
      id: log.id,
      temperatureF: 78.5, 
      humidity: 60,     
      vpd: log.vpd ?? 1.2,
      recordedAt: log.created_at ? new Date(log.created_at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }) : "--:--"
    }))
  };
}

/**
 * INSERTS A LOG INTO THE HISTORYLOGS TABLE
 */
export async function addDryBackLog(data: {
  cultivar: string;
  containerGallons: number;
  wetWeight: number;
  dryTargetWeight: number;
  weight: number;
  runoff_ec: number;
}) {
  // Convert your calculator input variables back into the data structure expected by history_logs
  const dryBackPercentage = ((data.wetWeight - data.weight) / (data.wetWeight - data.dryTargetWeight)) * 100;
  
  return await db.historyLog.create({
    data: {
      stage: data.cultivar,
      dry_back: Math.max(0, Math.min(100, dryBackPercentage)),
      runoff_ec: data.runoff_ec,
      user_id: undefined 
    }
  });
}

/**
 * PULLS LOGGED PROFILE TO FILTER UI ELEMENTS
 */
export async function getUserProfile() {
  try {
    let profile = await db.userProfile.findFirst();
    return profile;
  } catch (error) {
    console.error("Failed to query profile:", error);
    return null;
  }
}

export async function updateUserProfile(data: {
  experienceLevel?: string;
  hasEcmeter?: boolean;
  hasScales?: boolean;
  hasClimateHub?: boolean;
  activeFeedLine?: string;
}) {
  const current = await db.userProfile.findFirst();
  let updated;

  if (current) {
    updated = await db.userProfile.update({
      where: { id: current.id },
      data: {
        experienceLevel: data.experienceLevel,
        hasEcmeter: data.hasEcmeter,
        hasScales: data.hasScales,
        hasClimateHub: data.hasClimateHub,
        activeFeedLine: data.activeFeedLine
      } as any 
    });
  } else {
    updated = await db.userProfile.create({
      data: {
        experienceLevel: data.experienceLevel ?? "Beginner",
        hasEcmeter: data.hasEcmeter ?? false,
        hasScales: data.hasScales ?? false,
        hasClimateHub: data.hasClimateHub ?? false,
        activeFeedLine: data.activeFeedLine ?? "ff-trio"
      } as any
    });
  }

  // FIXED: Shifted inside the closing functional block scope bounds 
  revalidatePath("/settings");
  revalidatePath("/");
  return updated;
}

/**
 * NUTRIENT BLUEPRINT MANAGEMENT (Direct SQL Layer for custom overrides)
 */
export async function getCustomBlueprints() {
  try {
    // Falls back to direct query syntax to ensure it reads tables generated from raw SQL migration
    const blueprints = await db.$queryRaw<any[]>`
      SELECT id, brand, stage, target_ec::float as target_ec, doses_json, is_custom 
      FROM public.feed_blueprints 
      ORDER BY brand ASC, stage ASC
    `;
    return blueprints || [];
  } catch (error) {
    console.error("Failed to query blueprints table:", error);
    return [];
  }
}

export async function saveOrUpdateBlueprint(blueprint: {
  id: string;
  brand: string;
  stage: string;
  target_ec: number;
  doses_json: any;
}) {
  try {
    const serializedDoses = JSON.stringify(blueprint.doses_json);
    
    await db.$executeRaw`
      INSERT INTO public.feed_blueprints (id, brand, stage, target_ec, doses_json, is_custom)
      VALUES (${blueprint.id}, ${blueprint.brand}, ${blueprint.stage}, ${blueprint.target_ec}, ${serializedDoses}::jsonb, true)
      ON CONFLICT (id) DO UPDATE 
      SET brand = ${blueprint.brand}, 
          stage = ${blueprint.stage}, 
          target_ec = ${blueprint.target_ec}, 
          doses_json = ${serializedDoses}::jsonb,
          is_custom = true
    `;
    
    revalidatePath("/settings");
    revalidatePath("/");
    return { success: true };
  } catch (error: any) {
    console.error("Failed to save/update blueprint record:", error);
    return { success: false, error: error.message };
  }
}

export async function deleteCustomBlueprint(id: string) {
  try {
    await db.$executeRaw`
      DELETE FROM public.feed_blueprints 
      WHERE id = ${id} AND is_custom = true
    `;
    revalidatePath("/settings");
    return { success: true };
  } catch (error: any) {
    console.error("Failed to delete custom blueprint:", error);
    return { success: false, error: error.message };
  }
}