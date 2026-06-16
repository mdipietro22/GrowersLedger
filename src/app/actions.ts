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
      // Default placeholder user_id mapping if your auth system isn't globally bound yet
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
    
    if (!profile) {
      profile = await db.userProfile.create({
        data: {
          experienceLevel: "Beginner",
          hasEcmeter: true,
          hasScales: true,
          hasClimateHub: true,
          // Generate a dummy valid UUID for standard standalone profiling
          user_id: "00000000-0000-0000-0000-000000000000" 
        }
      });
    }
    return profile;
  } catch (error) {
    console.error("Failed to query user profile from ledger database cluster:", error);
    return {
      id: "fallback",
      user_id: "00000000-0000-0000-0000-000000000000",
      experienceLevel: "Beginner",
      hasEcmeter: true,
      hasScales: true,
      hasClimateHub: true,
      controllerBrand: null,
      controllerToken: null,
      controllerUsername: null,
      controllerPassword: null,
      created_at: new Date(),
      updated_at: new Date()
    };
  }
}

/**
 * COMMITS GROWER GEAR SELECTIONS TO SUPABASE
 */
export async function updateUserProfile(data: {
  experienceLevel: string;
  hasEcmeter: boolean;
  hasScales: boolean;
  hasClimateHub: boolean;
}) {
  const current = await db.userProfile.findFirst();

  if (current) {
    return await db.userProfile.update({
      where: { id: current.id },
      data: {
        experienceLevel: data.experienceLevel,
        hasEcmeter: data.hasEcmeter,
        hasScales: data.hasScales,
        hasClimateHub: data.hasClimateHub
      }
    });
  } else {
    return await db.userProfile.create({
      data: {
        experienceLevel: data.experienceLevel,
        hasEcmeter: data.hasEcmeter,
        hasScales: data.hasScales,
        hasClimateHub: data.hasClimateHub,
        user_id: "00000000-0000-0000-0000-000000000000"
      }
    });
  }
}