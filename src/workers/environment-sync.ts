import { z } from "zod";

export const controllerReadingSchema = z.object({
  controllerId: z.string().min(1),
  temperatureF: z.number(),
  humidity: z.number().min(0).max(100),
  vpd: z.number().min(0),
  co2Ppm: z.number().optional(),
  lightPpfd: z.number().optional(),
  recordedAt: z.string().datetime().optional()
});

export type ControllerReading = z.infer<typeof controllerReadingSchema>;

/**
 * 1. NATIVE HARDWARE SYNC RUNNER
 */
export async function fetchControllerReading(endpoint: string, apiKey: string): Promise<ControllerReading> {
  const response = await fetch(endpoint, {
    headers: {
      Authorization: `Bearer ${apiKey}`,
      Accept: "application/json"
    },
    cache: "no-store"
  });

  if (!response.ok) {
    throw new Error(`Controller sync failed with ${response.status}`);
  }

  return controllerReadingSchema.parse(await response.json());
}

/**
 * 2. CROP-STEERING TELEMETRY WRITER
 */
export async function saveTelemetryToDatabase(reading: ControllerReading) {
  const apiKey = process.env.TELEMETRY_EDGE_API_KEY ?? process.env.CONTROLLER_TOKEN;
  if (!apiKey) {
    console.warn("Telemetry worker skipped: missing TELEMETRY_EDGE_API_KEY or CONTROLLER_TOKEN.");
    return;
  }

  const response = await fetch(`${getTelemetryFunctionUrl()}?api_key=${encodeURIComponent(apiKey)}`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${getSupabaseFunctionKey()}`,
    },
    body: JSON.stringify({
      api_key: apiKey,
      controllerId: reading.controllerId,
      temperatureF: reading.temperatureF,
      humidity: reading.humidity,
      vpd: reading.vpd,
      recordedAt: reading.recordedAt,
      source: "environment-sync-worker",
    }),
    cache: "no-store",
  });

  if (!response.ok) {
    const payload = await response.json().catch(() => null);
    throw new Error(payload?.error ?? `Telemetry worker Edge ingestion failed with ${response.status}`);
  }
}

/**
 * 3. DEMO MOCK LOG INJECTOR
 */
export async function generateMockTelemetrySnapshot() {
  const baseTemp = 78.5;
  const baseHumidity = 60.0;
  const variance = Math.sin(Date.now() / 100000) * 2; 

  const mockReading: ControllerReading = {
    controllerId: "DEMO-HARDWARE-HUB",
    temperatureF: Number((baseTemp + variance).toFixed(1)),
    humidity: Number((baseHumidity - (variance * 1.5)).toFixed(1)),
    vpd: Number((1.2 + (variance * 0.05)).toFixed(2)),
    recordedAt: new Date().toISOString()
  };

  console.log("📡 Generating mock cultivation telemetry snapshot:", mockReading);
  await saveTelemetryToDatabase(mockReading);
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
