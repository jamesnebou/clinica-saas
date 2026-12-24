import { NextResponse } from "next/server";
import { DEMO_EMAIL, DEMO_PASSWORD, ensureDemoAccountAndReset } from "@/lib/demo/demo-account";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { cleanText } from "@/lib/tracking/core.mjs";
import { createClient } from "@/lib/supabase/server";
import { consumePublicRateLimit, publicRateLimitResponse } from "@/lib/security/public-antiabuse";

export const maxDuration = 60;

export async function GET(request) {
  try {
    const rateLimit = await consumePublicRateLimit({ scope: "demo_access", headers: request.headers });
    if (!rateLimit.allowed) return publicRateLimitResponse(rateLimit);
    await ensureDemoAccountAndReset();
    const supabase = await createClient();
    const { error } = await supabase.auth.signInWithPassword({ email: DEMO_EMAIL, password: DEMO_PASSWORD });
    if (error) throw error;

    const label = (key, max = 160) => cleanText(request.nextUrl.searchParams.get(key), max);
    await supabaseAdmin.from("clinica_marketing_eventos").insert({
      event_name: "demo_access",
      pagina: "/demo",
      session_id: label("sid", 100),
      utm_source: label("utm_source"),
      utm_medium: label("utm_medium"),
      utm_campaign: label("utm_campaign"),
      utm_content: label("utm_content"),
      metadata: { automatic_login: true },
    });

    return NextResponse.redirect(new URL("/dashboard?tour=1", request.url));
  } catch {
    console.error("demo_access_failed");
    return NextResponse.redirect(new URL("/login-cliente?erro=demo", request.url));
  }
}
