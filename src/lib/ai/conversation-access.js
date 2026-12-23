import { getUserClinics, resolveClinicPlanEntitlements } from "@/lib/auth/session";
import { isDemoLoginEmail } from "@/lib/demo/config";
import { canUseClinicAi } from "@/lib/ai/access.mjs";
import { createConversationStore } from "@/lib/ai/conversation-store.mjs";
import { createClinicAiSourceGuard } from "@/lib/ai/source-access";
import { noStoreJson } from "@/lib/security/public-antiabuse";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

// O login do Demo é o mesmo para todos os visitantes: guardar ali mostraria as perguntas de um para o outro.
export function conversationStoreFor(user, clinic) {
  if (isDemoLoginEmail(user.email)) return null;
  return createConversationStore({ client: supabaseAdmin, userId: user.id, clinicId: clinic.id });
}

export async function withConversationStore(request, action) {
  const origin = request.headers.get("origin");
  if (origin && origin !== new URL(request.url).origin) return noStoreJson({ error: "AI_FORBIDDEN" }, { status: 403 });
  try {
    const context = await getUserClinics();
    if (!context.user) return noStoreJson({ error: "AI_FORBIDDEN" }, { status: 401 });
    const clinic = await resolveClinicPlanEntitlements(context);
    if (!canUseClinicAi(context, clinic)) return noStoreJson({ error: "AI_FORBIDDEN" }, { status: 403 });
    const store = conversationStoreFor(context.user, clinic);
    // Uma conversa só reaparece se todas as áreas usadas nela continuam liberadas para a pessoa.
    const readable = async () => {
      const guard = await createClinicAiSourceGuard({ context, clinic, supabase: await createClient() });
      return (sources) => !sources.length || guard(sources);
    };
    return await action({ store, readable });
  } catch (error) {
    console.error("ai_history_failed", { code: error?.code || "unknown" });
    return noStoreJson({ error: "AI_UNAVAILABLE" }, { status: 503 });
  }
}
