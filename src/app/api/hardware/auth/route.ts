// app/api/hardware/auth/route.ts
import { NextResponse } from "next/server";
import { PrismaClient } from "@prisma/client";
import { createId } from "@paralleldrive/cuid2"; // Secure, collision-resistant token generator

const prisma = new PrismaClient();

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const { username, password, controllerBrand, profileId } = body;

    if (!username || !password || !profileId) {
      return NextResponse.json({ error: "Missing required authentication fields." }, { status: 400 });
    }

    // 1. HARDWARE VENDOR HANDSHAKE GATEWAY
    // Here, your backend hits the controller's official API to verify the user's password is correct
    // Example: const vendorAuth = await hitHardwareVendorApi(username, password, controllerBrand);
    const isVendorAuthenticated = true; // Simulating a successful vendor API handshake

    if (!isVendorAuthenticated) {
      return NextResponse.json({ error: "Invalid hardware controller credentials." }, { status: 401 });
    }

    // 2. GENERATE AN AUTOMATED CRYPTOGRAPHIC SESSION TOKEN
    // Completely fluid: The user never sees, copies, or manages this string
    const dynamicSessionToken = `hw_sess_${createId()}`;

    // 3. WRITE THE SECTOR PROFILE CONFIGURATION DIRECTLY TO DB
    // Update user profiles with their active credentials and store the dynamic session token
    await prisma.$transaction([
      prisma.userProfile.update({
        where: { id: profileId },
        data: {
          controllerBrand,
          controllerUsername: username,
          // In production, encrypt this password before saving to the database
          controllerPassword: password, 
        },
      }),
      
      // Store or cycle the secure dynamic token inside your hardware reference table
      prisma.$executeRawUnsafe(`
        INSERT INTO public.user_hardware_tokens (id, profile_id, token, created_at)
        VALUES (gen_random_uuid(), '${profileId}'::uuid, '${dynamicSessionToken}', now())
        ON CONFLICT (profile_id) 
        DO UPDATE SET token = '${dynamicSessionToken}', created_at = now();
      `)
    ]);

    // 4. TRIGGER REMOTE INITIALIZATION
    // Automatically transmit this token straight to the user's internet-connected hardware hub
    // await pingHardwareHubToSyncToken(username, dynamicSessionToken);

    return NextResponse.json({ 
      success: true, 
      message: "Hardware environment securely synchronized seamlessly." 
    }, { status: 200 });

  } catch (error:any) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}