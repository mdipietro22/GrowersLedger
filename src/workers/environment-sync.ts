import { z } from "zod";
import { db } from "@/lib/db"; // Make sure this matches your project's Prisma import path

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
  const historyLogClient = (db as any).historyLog;
  if (!historyLogClient) {
    console.warn("Database client not synced yet.");
    return;
  }

  await historyLogClient.create({
    data: {
      stage: "Veg-Room-1",
      vpd: reading.vpd,
      dry_back: 0,
      runoff_ec: 0,
      user_id: "00000000-0000-0000-0000-000000000000",
      notes: `Automated Telemetry Sync: Temp ${reading.temperatureF}°F | RH ${reading.humidity}%`,
      created_at: reading.recordedAt ? new Date(reading.recordedAt) : new Date(),
    }
  });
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