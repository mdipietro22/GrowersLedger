import { NextResponse } from "next/server";
import { z } from "zod";

const numeric = z.union([z.number(), z.string()]).transform((value, ctx) => {
  const parsed = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(parsed)) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, message: "Expected a finite number." });
    return z.NEVER;
  }
  return parsed;
});

const legacyTelemetrySchema = z.object({
  facilityId: z.string().min(1).optional(),
  roomId: z.string().min(1).optional(),
  controllerId: z.string().min(1).optional(),
  temperatureF: numeric.optional(),
  tempF: numeric.optional(),
  humidity: numeric.optional(),
  rh: numeric.optional(),
  vpd: numeric.optional(),
  brand: z.string().min(1).optional(),
  runoff_ec: numeric.optional(),
  runoffEc: numeric.optional(),
  dry_back: numeric.optional(),
  weightLbs: numeric.optional(),
  mediaWeightLbs: numeric.optional(),
  recordedAt: z.string().datetime().optional(),
}).passthrough();

export async function POST(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const apiKey = searchParams.get("api_key");

    if (!apiKey) {
      return NextResponse.json(
        { error: "Unauthorized: Missing secure api_key string parameter." },
        { status: 401 },
      );
    }

    const body = legacyTelemetrySchema.parse(await request.json());
    const temperatureF = body.temperatureF ?? body.tempF;
    const humidity = body.humidity ?? body.rh;

    if (temperatureF === undefined || humidity === undefined) {
      return NextResponse.json(
        { error: "Bad Request: Payload must include numerical temperatureF and humidity parameters." },
        { status: 400 },
      );
    }

    const edgeUrl = getTelemetryFunctionUrl();
    const edgeResponse = await fetch(`${edgeUrl}?api_key=${encodeURIComponent(apiKey)}`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${getSupabaseFunctionKey()}`,
      },
      body: JSON.stringify({
        ...body,
        api_key: apiKey,
        temperatureF,
        humidity,
        source: body.brand ?? "legacy-next-webhook",
      }),
      cache: "no-store",
    });

    const payload = await edgeResponse.json().catch(() => ({}));

    if (!edgeResponse.ok) {
      return NextResponse.json(payload, { status: edgeResponse.status });
    }

    return NextResponse.json({
      success: true,
      message: "Data packet ingested successfully.",
      timestamp: payload.timestamp ?? new Date().toISOString(),
      recordId: payload.recordId ?? payload.packetId,
      packetId: payload.packetId ?? payload.recordId,
    }, { status: 200 });
  } catch (err) {
    if (err instanceof z.ZodError) {
      return NextResponse.json({ error: "Bad Request: Invalid telemetry payload." }, { status: 400 });
    }

    const message = err instanceof Error ? err.message : "Internal Server Processing Error";
    console.error("Telemetry compatibility proxy failure:", message);
    return NextResponse.json({ error: "Internal Server Processing Error" }, { status: 500 });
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
