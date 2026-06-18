// src/app/api/telemetry/v1/route.ts
import { NextResponse } from "next/server";
import { db } from "@/lib/db"; // Point to your actual Prisma client deployment

/**
 * PRODUCTION OPEN TELEMETRY SINK
 * Allows any hardware bridge (Home Assistant, Node-RED, local Python scripts)
 * to instantly push live environmental packets directly into your dashboard database.
 */
export async function POST(request: Request) {
  try {
    // 1. Authenticate the incoming stream via url parameters
    const { searchParams } = new URL(request.url);
    const apiKey = searchParams.get("api_key");

    if (!apiKey) {
      return NextResponse.json({ error: "Unauthorized: Missing secure api_key string parameter." }, { status: 401 });
    }

    // Lookup the user profile that owns this specific webhook stream key
    const userProfile = await db.userProfile.findFirst({
      where: { controllerToken: apiKey }
    });

    if (!userProfile) {
      return NextResponse.json({ error: "Invalid API Key: No facility mapped to this token." }, { status: 403 });
    }

    // 2. Parse the genuine hardware payload packet
    const body = await request.json();
    const { temperatureF, humidity, vpd, brand, runoff_ec, dry_back } = body;

    if (temperatureF === undefined || humidity === undefined) {
      return NextResponse.json({ error: "Bad Request: Payload must include numerical temperatureF and humidity parameters." }, { status: 400 });
    }

    // 3. Compute VPD if the incoming bridge didn't calculate it automatically
    const finalVpd = vpd !== undefined ? parseFloat(vpd) : calculateVpdFromSensors(parseFloat(temperatureF), parseFloat(humidity));

    // 4. Commit the live hardware stream record straight into your Prisma database
    const newLog = await db.historyLog.create({
      data: {
        stage: `VEG`,
        dry_back: dry_back !== undefined ? parseFloat(dry_back) : 0,
        runoff_ec: runoff_ec !== undefined ? parseFloat(runoff_ec) : 0,
        vpd: finalVpd,
        temperature: parseFloat(temperatureF), 
        humidity: parseFloat(humidity),
        user_id: userProfile.id
      } as any
    });

    // Mark the profile as actively receiving smart climate streams
    await db.userProfile.update({
      where: { id: userProfile.id },
      data: { hasClimateHub: true, controllerBrand: brand || "webhook-hub" }
    });

    return NextResponse.json({ 
      success: true, 
      message: "Data packet ingested successfully.",
      timestamp: new Date().toISOString(),
      recordId: newLog.id 
    }, { status: 200 });

  } catch (err: any) {
    console.error("Critical webhook stream parsing crash:", err.message);
    return NextResponse.json({ error: "Internal Server Processing Error" }, { status: 500 });
  }
}

/**
 * Mathematical atmospheric saturation vapor pressure fallback calculator
 */
function calculateVpdFromSensors(tempF: number, rh: number): number {
  const tempC = (tempF - 32) * 5 / 9;
  const vpsat = 0.61078 * Math.exp((17.27 * tempC) / (tempC + 237.3));
  const vpair = vpsat * (rh / 100);
  return Math.max(0.1, parseFloat((vpsat - vpair).toFixed(2)));
}