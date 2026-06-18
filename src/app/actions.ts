// src/app/actions.ts
"use server";

import { db } from "@/lib/db";
import { revalidatePath } from "next/cache";
import { generateMockTelemetrySnapshot } from "@/workers/environment-sync";
import { TelemetryClientMatrix } from "@/lib/telemetry-clients";

/**
 * FETCH ACTIONS (Read)
 * Cleanly coerces Decimal fields to standard numbers and satisfies frontend type expectations.
 */
export async function getDashboardData() {
  try {
    await generateMockTelemetrySnapshot();
  } catch (err) {
    console.error("Telemetry heartbeat pass through:", err);
  }

  const rawLogs = await db.historyLog.findMany({
    orderBy: { created_at: "desc" },
    take: 30,
  }) || [];

  const chronologicalLogs = [...rawLogs].reverse();

  return {
    dryBackLogs: chronologicalLogs.map((log) => {
      const dryBackPercent = log.dry_back ? Number(log.dry_back) : 0;
      const runoffEc = log.runoff_ec ? Number(log.runoff_ec) : 0;

      return {
        id: log.id,
        stage: log.stage || "Flower Room",
        containerGallons: 5,     
        wetWeight: 18.4,         
        dryTargetWeight: 13.2,   
        weight: dryBackPercent,  
        dryBackPercent: dryBackPercent,
        runoff_ec: runoffEc,
        loggedAt: log.created_at ? new Date(log.created_at).toISOString() : new Date().toISOString(),
      };
    }) as any[],

    // FIX: Map database column metrics directly to the array output 
    environmentReadings: chronologicalLogs.map((log) => ({
      id: log.id,
      temperature: log.temperature ? Number(log.temperature) : 78.5, 
      humidity: log.humidity ? Number(log.humidity) : 60,     
      vpd: log.vpd ? Number(log.vpd) : 1.2,
      recordedAt: log.created_at ? new Date(log.created_at).toISOString() : new Date().toISOString()
    })) as any[]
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
  const usableDryRange = data.wetWeight - data.dryTargetWeight;
  let dryBackPercentage = 0;
  
  if (usableDryRange > 0) {
    dryBackPercentage = ((data.wetWeight - data.weight) / usableDryRange) * 100;
  }
  
  const guardedPercentage = Math.max(0, Math.min(100, dryBackPercentage));

  return await db.historyLog.create({
    data: {
      stage: data.cultivar,
      dry_back: guardedPercentage,
      runoff_ec: data.runoff_ec,
      vpd: 1.2,
      user_id: undefined // Replace with active user id when auth is wired up
    } as any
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

/**
 * UPDATES USER PROFILE & HARDWARE CONFIGURATION
 */
export async function updateUserProfile(data: {
  experienceLevel?: string;
  hasEcmeter?: boolean;
  hasScales?: boolean;
  hasClimateHub?: boolean;
  activeFeedLine?: string;
  controllerBrand?: string;     // <-- Restored
  controllerToken?: string;     // <-- Restored
  controllerUsername?: string;  // <-- Restored
  controllerPassword?: string;  // <-- Restored
}) {
  const current = await db.userProfile.findFirst();
  let updated;

  const payload = {
    experienceLevel: data.experienceLevel,
    hasEcmeter: data.hasEcmeter,
    hasScales: data.hasScales,
    hasClimateHub: data.hasClimateHub,
    activeFeedLine: data.activeFeedLine,
    controllerBrand: data.controllerBrand,     // <-- Restored
    controllerToken: data.controllerToken,     // <-- Restored
    controllerUsername: data.controllerUsername, // <-- Restored
    controllerPassword: data.controllerPassword  // <-- Restored
  };

  if (current) {
    updated = await db.userProfile.update({
      where: { id: current.id },
      data: payload as any 
    });
  } else {
    updated = await db.userProfile.create({
      data: {
        ...payload,
        experienceLevel: data.experienceLevel ?? "Beginner",
        hasEcmeter: data.hasEcmeter ?? false,
        hasScales: data.hasScales ?? false,
        hasClimateHub: data.hasClimateHub ?? false,
        activeFeedLine: data.activeFeedLine ?? "ff-trio"
      } as any
    });
  }

  revalidatePath("/settings");
  revalidatePath("/");
  return updated;
}

/**
 * NUTRIENT BLUEPRINT MANAGEMENT (Direct SQL Layer for custom overrides)
 */
export async function getCustomBlueprints() {
  try {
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

/**
 * FORCES AN IMMEDIATE REMOTE TELEMETRY SYNC FROM CONNECTED SMART HARDWARE
 */
export async function forceHardwareTelemetrySync(brand: string) {
  try {
    if (!brand) {
      return { success: false, error: "No active smart controller selected." };
    }

    // Pull the logged profile credentials saved by the settings form layout
    const profile = await db.userProfile.findFirst();
    if (!profile) return { success: false, error: "Grower profile layout not found." };

    let liveMetrics = { temperatureF: 75.0, humidity: 55.0, vpd: 1.1 };

    // Route handshakes dynamically based on client brand selection rules
    if (brand === "vivosun") {
      if (!profile.controllerUsername || !profile.controllerPassword) {
        return { success: false, error: "Missing required Vivosun email login credentials." };
      }
      liveMetrics = await TelemetryClientMatrix.fetchLiveVivosun(
        profile.controllerUsername,
        profile.controllerPassword
      );
    } else if (brand === "ac-infinity") {
      if (!profile.controllerUsername || !profile.controllerPassword) {
        return { success: false, error: "Missing required AC Infinity login credentials." };
      }
      liveMetrics = await TelemetryClientMatrix.fetchLiveAcInfinity(
        profile.controllerUsername,
        profile.controllerPassword
      );
    } else {
      // Fallback fallback rule for custom webhooks / unconfigured devices
      return { success: false, error: `Live endpoint integrations for ${brand} are coming soon.` };
    }

    // 💾 COMMIT THE GENUINE RAW SENSOR READING DIRECTLY INTO YOUR PRISMA DATABASE HISTORY LOG
    await db.historyLog.create({
      data: {
        stage: "Live Telemetry Sink",
        dry_back: 0, // This table tracks drybacks and environments; default dryback to neutral
        runoff_ec: 0,
        vpd: liveMetrics.vpd,
        // If your database history schema supports explicit air temp / humidity parameters, map them here:
        // temp_f: liveMetrics.temperatureF,
        // humidity: liveMetrics.humidity,
        user_id: undefined
      } as any
    });

    // Revalidate Next.js cache rings so charts render the live hardware line instantly
    revalidatePath("/settings");
    revalidatePath("/");

    return { 
      success: true, 
      brand,
      timestamp: new Date().toLocaleTimeString() 
    };
  } catch (error: any) {
    console.error("Hardware Gateway integration run crash:", error);
    return { 
      success: false, 
      error: error.message || "Failed to parse streaming credentials against manufacturer gateway." 
    };
  }
}