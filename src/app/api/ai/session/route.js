import { createHash } from "node:crypto";
import { getUserClinics, resolveClinicPlanEntitlements } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { canUseClinicAi } from "@/lib/ai/access.mjs";
import { createClinicAiSourceGuard } from "@/lib/ai/source-access";
import { noStoreJson } from "@/lib/security/public-antiabuse";

export const runtime = "nodejs";

export async function GET(request) {
  try {
    const context = await getUserClinics();
    if (!context.user) return noStoreJson({ error: "AI_FORBIDDEN" }, { status: 401 });
    const clinic = await resolveClinicPlanEntitlements(context);
    if (!canUseClinicAi(context, clinic)) return noStoreJson({ error: "AI_FORBIDDEN" }, { status: 403 });
    const supabase = await createClient();
    const sourceParams = new URL(request?.url || "http://localhost/api/ai/session").searchParams.getAll("source");
    if (sourceParams.length > 5 || new Set(sourceParams).size !== sourceParams.length) {
      return noStoreJson({ error: "AI_FORBIDDEN" }, { status: 403 });
    }
    if (sourceParams.length) {
      const sourcesAllowed = await createClinicAiSourceGuard({ context, clinic, supabase });
      if (!sourcesAllowed(sourceParams)) return noStoreJson({ error: "AI_FORBIDDEN" }, { status: 403 });
    }
    const scopeKey = createHash("sha256").update("clinic-ai\0").update(context.user.id).update("\0").update(clinic.id).digest("hex");
    return noStoreJson({ scopeKey });
  } catch {
    return noStoreJson({ error: "AI_UNAVAILABLE" }, { status: 503 });
  }
}
