// src/app/actions.ts
"use server";

import { db } from "@/lib/db";
import { revalidatePath } from "next/cache";
import { TelemetryClientMatrix } from "@/lib/telemetry-clients";

/**
 * FETCH ACTIONS (Read)
 * Cleanly coerces Decimal fields to standard numbers and satisfies frontend type expectations.
 */
export async function getDashboardData() {
  const rawLogs = await db.historyLog.findMany({
    where: {
      stage: {
        not: "Telemetry Rollup"
      }
    },
    orderBy: { created_at: "desc" },
    take: 30,
  }) || [];

  const rawTelemetryPackets = await db.telemetryPacket.findMany({
    orderBy: { recordedAt: "desc" },
    take: 60,
  }) || [];

  const chronologicalLogs = [...rawLogs].reverse();
  const chronologicalTelemetry = [...rawTelemetryPackets].reverse();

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

    environmentReadings: chronologicalTelemetry.map((packet) => ({
      id: packet.id,
      temperatureF: Number(packet.temperatureCelsius) * 9 / 5 + 32,
      temperature: Number(packet.temperatureCelsius) * 9 / 5 + 32,
      humidity: Number(packet.relativeHumidity),
      vpd: Number(packet.calculatedVpd),
      runoff_ec: packet.runoffEc ? Number(packet.runoffEc) : 0,
      dry_back: packet.mediaWeightLbs ? Number(packet.mediaWeightLbs) : null,
      recordedAt: packet.recordedAt ? new Date(packet.recordedAt).toISOString() : new Date().toISOString()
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

    if (!profile.controllerToken) {
      return { success: false, error: "Missing controller token for Edge telemetry ingestion." };
    }

    await ingestTelemetryViaEdgeFunction({
      apiKey: profile.controllerToken,
      brand,
      temperatureF: liveMetrics.temperatureF,
      humidity: liveMetrics.humidity,
      vpd: liveMetrics.vpd,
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

async function ingestTelemetryViaEdgeFunction(payload: {
  apiKey: string;
  brand: string;
  temperatureF: number;
  humidity: number;
  vpd: number;
}) {
  const edgeUrl = getTelemetryFunctionUrl();
  const response = await fetch(`${edgeUrl}?api_key=${encodeURIComponent(payload.apiKey)}`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${getSupabaseFunctionKey()}`,
    },
    body: JSON.stringify({
      api_key: payload.apiKey,
      brand: payload.brand,
      temperatureF: payload.temperatureF,
      humidity: payload.humidity,
      vpd: payload.vpd,
      source: "manual-hardware-sync",
    }),
    cache: "no-store",
  });

  if (!response.ok) {
    const errorPayload = await response.json().catch(() => null);
    throw new Error(errorPayload?.error ?? `Edge ingestion failed with ${response.status}`);
  }
}

function getTelemetryFunctionUrl() {
  const explicitUrl = process.env.SUPABASE_TELEMETRY_INGEST_URL;
  if (explicitUrl) return explicitUrl;

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL ?? process.env.SUPABASE_URL;
  if (!supabaseUrl) {
    throw new Error("Missing SUPABASE_URL or NEXT_PUBLIC_SUPABASE_URL for telemetry ingestion.");
  }

  return `${supabaseUrl.replace(/\/$/, "")}/functions/v1/telemetry-ingest`;
}

function getSupabaseFunctionKey() {
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY ?? process.env.SUPABASE_ANON_KEY;
  if (!key) {
    throw new Error("Missing SUPABASE_SERVICE_ROLE_KEY or SUPABASE_ANON_KEY for Edge Function invocation.");
  }
  return key;
}
