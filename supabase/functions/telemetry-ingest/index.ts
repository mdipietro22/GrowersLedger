//src/supabase/functions/telemetry-ingest/index.ts

import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.38.4";
import { z } from "https://esm.sh/zod@3.25.64";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-api-key",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const numeric = z.union([z.number(), z.string()]).transform((value: number | string, ctx: { addIssue: (issue: Record<string, unknown>) => void }) => {
  const parsed = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(parsed)) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, message: "Expected a finite number." });
    return z.NEVER;
  }
  return parsed;
});

const telemetryPayloadSchema = z.object({
  facilityId: z.string().trim().min(1).optional(),
  roomId: z.string().trim().min(1).optional(),
  controllerId: z.string().trim().min(1).optional(),
  tempF: numeric.optional(),
  temperatureF: numeric.optional(),
  rh: numeric.optional(),
  humidity: numeric.optional(),
  vpd: numeric.optional(),
  runoffEc: numeric.optional(),
  runoff_ec: numeric.optional(),
  weightLbs: numeric.optional(),
  mediaWeightLbs: numeric.optional(),
  dry_back: numeric.optional(),
  brand: z.string().trim().min(1).optional(),
  source: z.string().trim().min(1).optional(),
  secretToken: z.string().trim().min(1).optional(),
  api_key: z.string().trim().min(1).optional(),
  recordedAt: z.string().datetime().optional(),
  legacyHistoryRollup: z.boolean().optional(),
}).passthrough();

type SupabaseClient = ReturnType<typeof createClient>;

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });

  if (req.method !== "POST") {
    return json({ error: "Method not allowed." }, 405);
  }

  try {
    // SECURE INITIALIZATION: Service Role key bypasses RLS safely because 
    // we explicitly validate the hardware token right below.
    const supabaseClient = createClient(
      Deno.env.get("SUPABASE_URL") ?? "",
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "",
      { auth: { persistSession: false } },
    );

    const url = new URL(req.url);
    const body = telemetryPayloadSchema.parse(await req.json());
    const token = extractToken(req, url, body);

    if (!token) {
      return json({ error: "Unauthorized: Missing hardware token." }, 401);
    }

    const profileId = await resolveProfileId(supabaseClient, token);
    if (!profileId) {
      return json({ error: "Access denied: Invalid or revoked hardware token." }, 401);
    }

    const temperatureF = body.temperatureF ?? body.tempF;
    const humidity = body.humidity ?? body.rh;

    if (temperatureF === undefined || humidity === undefined) {
      return json({ error: "Bad request: temperatureF/tempF and humidity/rh are required." }, 400);
    }

    if (temperatureF < 40 || temperatureF > 115 || humidity <= 0 || humidity > 100) {
      return json({ error: "Dropped: Sensor reading anomaly." }, 422);
    }

    const calculatedVpd = body.vpd ?? calculateLeafVpd(temperatureF, humidity);
    if (calculatedVpd < 0 || calculatedVpd > 6) {
      return json({ error: "Dropped: VPD reading outside accepted bounds." }, 422);
    }

    const runoffEc = body.runoffEc ?? body.runoff_ec ?? 0;
    if (runoffEc < 0 || runoffEc > 20) {
      return json({ error: "Dropped: Runoff EC reading outside accepted bounds." }, 422);
    }

    const mediaWeightLbs = body.weightLbs ?? body.mediaWeightLbs ?? body.dry_back ?? null;
    if (mediaWeightLbs !== null && mediaWeightLbs < 0) {
      return json({ error: "Dropped: Media weight must be non-negative." }, 422);
    }

    const temperatureCelsius = (temperatureF - 32) * 5 / 9;
    const facilityId = body.facilityId ?? "legacy-webhook";
    const roomId = body.roomId ?? body.controllerId ?? "default-room";
    const source = body.source ?? body.brand ?? "hardware_api";

    const { data, error } = await supabaseClient
      .from("telemetry_packets")
      .insert([{
        user_id: profileId,
        facility_id: facilityId,
        room_id: roomId,
        profile_id: profileId,
        recorded_at: body.recordedAt ?? new Date().toISOString(),
        temperature_celsius: round(temperatureCelsius, 2),
        relative_humidity: round(humidity, 2),
        calculated_vpd: round(calculatedVpd, 3),
        runoff_ec: round(runoffEc, 2),
        media_weight_lbs: mediaWeightLbs === null ? null : round(mediaWeightLbs, 2),
        source,
      }])
      .select("id, recorded_at")
      .single();

    if (error) throw error;

    await supabaseClient
      .from("user_hardware_tokens")
      .update({ 
        last_seen_at: new Date().toISOString(),
        updated_at: new Date().toISOString() 
      })
      .eq("hardware_api_token", token)
      .eq("is_active", true)
      .is("revoked_at", null);

    if (body.legacyHistoryRollup) {
      await insertCompatibilityLedgerRow(supabaseClient, {
        profileId,
        recordedAt: data.recorded_at,
        vpd: calculatedVpd,
        temperatureF,
        humidity,
        runoffEc,
        mediaWeightLbs,
      });
    }

    return json({
      success: true,
      packetId: data.id,
      recordId: data.id,
      timestamp: data.recorded_at,
    }, 201);
  } catch (err) {
    console.error("Ingestion crash details:", err);
    const message = err instanceof Error ? err.message : "Unknown telemetry ingestion error.";
    const isValidationError = err instanceof z.ZodError;

    return json({ error: isValidationError ? "Invalid telemetry payload." : message,
      details: err // <--- This will dump the exact database error/column mismatch to your terminal
    }, isValidationError ? 400 : 500);
  }
});

function extractToken(
  req: Request,
  url: URL,
  body: Record<string, string | number | boolean | undefined>,
): string | undefined {
  const apiKey = req.headers.get("x-api-key");
  const authHeader = req.headers.get("authorization");
  const bearerToken = authHeader?.match(/^Bearer\s+(.+)$/i)?.[1];

  const token = (
    body.secretToken ??
    body.api_key ??
    url.searchParams.get("secretToken") ??
    url.searchParams.get("api_key") ??
    apiKey ??
    bearerToken ??
    undefined
  );

  return typeof token === "string" ? token : undefined;
}

// CLEANED: Checks only the single source of truth table
async function resolveProfileId(supabaseClient: SupabaseClient, token: string) {
  const { data: tokenRecord, error: tokenError } = await supabaseClient
    .from("user_hardware_tokens")
    .select("user_id")
    .eq("hardware_api_token", token)
    .eq("is_active", true)
    .is("revoked_at", null)
    .maybeSingle();

  console.log("Token Lookup Result:", { tokenRecord, tokenError });

  return tokenRecord?.user_id ? (tokenRecord.user_id as string) : null;
}

async function insertCompatibilityLedgerRow(
  supabaseClient: SupabaseClient,
  values: {
    profileId: string;
    recordedAt: string;
    vpd: number;
    temperatureF: number;
    humidity: number;
    runoffEc: number;
    mediaWeightLbs: number | null;
  },
) {
  await supabaseClient
    .from("history_logs")
    .insert([{
      user_id: values.profileId,
      created_at: values.recordedAt,
      stage: "Telemetry Rollup",
      vpd: round(values.vpd, 3),
      temperature: round(values.temperatureF, 2),
      humidity: round(values.humidity, 2),
      dry_back: values.mediaWeightLbs === null ? 0 : round(values.mediaWeightLbs, 2),
      runoff_ec: round(values.runoffEc, 2),
      notes: "Compatibility row from Edge telemetry ingestion.",
    }]);
}

function calculateLeafVpd(tempF: number, rh: number) {
  const tempC = (tempF - 32) * 5 / 9;
  const leafTempC = tempC - 2.0;
  const esLeaf = 0.61078 * Math.exp((17.27 * leafTempC) / (leafTempC + 237.3));
  const esAir = 0.61078 * Math.exp((17.27 * tempC) / (tempC + 237.3));
  const eaAir = esAir * (rh / 100);
  return Math.max(0, round(esLeaf - eaAir, 3));
}

function round(value: number, places: number) {
  return Number(value.toFixed(places));
}

function json(payload: Record<string, unknown>, status: number) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}