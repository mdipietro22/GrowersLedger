import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.38.4";

serve(async (req) => {
  try {
    const supabaseAdmin = createClient(
      Deno.env.get("SUPABASE_URL") ?? "",
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "",
      { auth: { persistSession: false } }
    );

    // Grab ALL active hardware connections across ALL ecosystems for ALL users
    const { data: connections, error: connError } = await supabaseAdmin
      .from("user_hardware_connections")
      .select("id, user_id, provider_id, credentials")
      .eq("is_active", true);

    if (connError) throw connError;
    if (!connections || connections.length === 0) {
      return new Response(JSON.stringify({ message: "No active connections to poll." }), { status: 200 });
    }

    // Process all connections concurrently
    const pollingTasks = connections.map(async (connection) => {
      let telemetryPayload = null;
      
      try {
        // --- THE FACTORY PATTERN: Route based on provider type ---
        switch (connection.provider_id) {
          
          case "vivosun": {
            const { api_key, secret, device_id } = connection.credentials;
            const res = await fetch(`https://api-usa.vivosun.com/v1/devices/status?deviceId=${device_id}`, {
              headers: { "X-Vivosun-API-Key": api_key, "X-Vivosun-Secret": secret }
            });
            if (!res.ok) throw new Error("Vivosun authentication failed.");
            const data = await res.json();
            
            telemetryPayload = {
              tempF: data.data.current_temp,
              humidity: data.data.current_rh,
              facilityId: "automated-sync",
              roomId: device_id,
              source: "hardware_api"
            };
            break;
          }

          case "ac_infinity": {
            // SCALABILITY PROOF: When you add AC Infinity, you just drop its API code right here
            const { token, mac_address } = connection.credentials;
            // const res = await fetch(...)
            // telemetryPayload = { tempF: ..., humidity: ... }
            break;
          }

          default:
            throw new Error(`Unsupported integration provider: ${connection.provider_id}`);
        }

        // If telemetry was cleanly scraped, forward it directly to your existing ingest function
        if (telemetryPayload) {
          const ingestUrl = `${Deno.env.get("SUPABASE_URL")}/functions/v1/telemetry-ingest`;
          const ingestRes = await fetch(ingestUrl, {
            method: "POST",
            headers: {
              "Authorization": `Bearer ${Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")}`,
              "Content-Type": "application/json"
            },
            body: JSON.stringify(telemetryPayload)
          });

          if (!ingestRes.ok) throw new Error("Telemetry ingestion endpoint rejected payload.");

          // Update connection status on success
          await supabaseAdmin
            .from("user_hardware_connections")
            .update({ last_sync_at: new Date().toISOString(), sync_error_message: null })
            .eq("id", connection.id);
        }

      } catch (err) {
        console.error(`Error processing connection ${connection.id}:`, err.message);
        // Save the error on the connection table so you can show it to the user in their dashboard UI!
        await supabaseAdmin
          .from("user_hardware_connections")
          .update({ sync_error_message: err.message })
          .eq("id", connection.id);
      }
    });

    await Promise.all(pollingTasks);

    return new Response(JSON.stringify({ success: true, processed: connections.length }), {
      status: 200,
      headers: { "Content-Type": "application/json" }
    });

  } catch (globalError) {
    return new Response(JSON.stringify({ error: globalError.message }), { status: 500 });
  }
});