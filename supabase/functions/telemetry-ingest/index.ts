// supabase/functions/telemetry-ingest/index.ts
import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.38.4";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });

  try {
    const supabaseClient = createClient(
      Deno.env.get("SUPABASE_URL") ?? "",
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "",
      { auth: { persistSession: false } }
    );

    const rawBody = await req.json();
    const { facilityId, roomId, tempF, rh, runoffEc, weightLbs, secretToken } = rawBody;

    // 🔒 MULTI-TENANT SECURITY CHECK
    // Instead of checking a global secret, look up which user owns this token!
    const { data: tokenRecord, error: tokenError } = await supabaseClient
      .from("user_hardware_tokens")
      .select("profile_id")
      .eq("token", secretToken)
      .single();

    if (tokenError || !tokenRecord) {
      return new Response(JSON.stringify({ error: "Access Denied: Invalid or revoked Hardware API Token." }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Now we extract the exact user ID that owns this physical sensor hardware
    const derivedProfileId = tokenRecord.profile_id;

    // THERMODYNAMIC CALCULATION ENGINE (Tetens Formula)
    const tempC = ((tempF - 32) * 5) / 9;
    const leafTempC = tempC - 2.0; 
    const esLeaf = 0.61078 * Math.exp((17.27 * leafTempC) / (leafTempC + 237.3));
    const esAir = 0.61078 * Math.exp((17.27 * tempC) / (tempC + 237.3));
    const eaAir = esAir * (rh / 100);
    let calculatedVpd = parseFloat((esLeaf - eaAir).toFixed(3));
    if (calculatedVpd < 0) calculatedVpd = 0;

    // LAYER 3 CROP GUARDRAILS
    if (tempF < 40 || tempF > 115 || rh <= 0 || rh > 100) {
      return new Response(JSON.stringify({ error: "Dropped: Sensor reading anomaly." }), {
        status: 422,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // WRITE LOG SECURELY UNDER THE SENSOR OWNER'S ACCOUNT ID
    const { data, error } = await supabaseClient
      .from("telemetry_packets")
      .insert([
        {
          facility_id: facilityId,
          room_id: roomId,
          profile_id: derivedProfileId, // 🔒 Linked automatically to the user account
          temperature_celsius: parseFloat(tempC.toFixed(2)),
          relative_humidity: parseFloat(rh.toFixed(2)),
          calculated_vpd: calculatedVpd,
          runoff_ec: runoffEc ? parseFloat(runoffEc.toFixed(2)) : 0.0,
          media_weight_lbs: weightLbs ? parseFloat(weightLbs.toFixed(2)) : null,
          source: "hardware_api"
        }
      ])
      .select();

    if (error) throw error;

    return new Response(JSON.stringify({ success: true, packetId: data[0].id }), {
      status: 201,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });

  } catch (err) {
    return new Response(JSON.stringify({ error: err.message }), {
      status: 400,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});