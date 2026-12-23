import { getUserClinics, resolveClinicPlanEntitlements } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { canUseClinicAi } from "@/lib/ai/access.mjs";
import { getClinicSummarySnapshot } from "@/lib/ai/clinic-summary-data";
import { runClinicChat } from "@/lib/ai/chat-flow.mjs";
import { generateChatReply } from "@/lib/ai/chat-reply.mjs";
import { getClinicChatCatalog } from "@/lib/ai/chat-catalog.mjs";
import { getClinicAgendaDetails } from "@/lib/ai/agenda-details.mjs";
import { createClinicAiSourceGuard } from "@/lib/ai/source-access";
import { conversationStoreFor } from "@/lib/ai/conversation-access";
import { consumePublicRateLimit, hashPublicRateLimitValue, noStoreJson } from "@/lib/security/public-antiabuse";
import { readBoundedJson } from "@/lib/security/public-antiabuse-core.mjs";

export const runtime = "nodejs";

// O histórico nunca derruba a resposta: se não der para salvar, a conversa segue normalmente.
async function saveExchange({ user, clinic, id, question, result }) {
  try {
    return await conversationStoreFor(user, clinic)?.save({ id, question, result }) || null;
  } catch (error) {
    console.error("ai_history_save_failed", { code: error?.code || "unknown" });
    return null;
  }
}

export async function POST(request) {
  const origin = request.headers.get("origin");
  if (origin && origin !== new URL(request.url).origin) return noStoreJson({ error: "AI_FORBIDDEN" }, { status: 403 });
  const context = await getUserClinics();
  if (!context.user) return noStoreJson({ error: "AI_FORBIDDEN" }, { status: 401 });
  const clinic = await resolveClinicPlanEntitlements(context);
  if (!canUseClinicAi(context, clinic)) return noStoreJson({ error: "AI_FORBIDDEN" }, { status: 403 });
  const body = await readBoundedJson(request, 10000);
  if (!body.ok) return noStoreJson({ error: "AI_INVALID_REQUEST" }, { status: body.status });
  const { conversationId = null, ...chatBody } = body.value && typeof body.value === "object" ? body.value : {};
  try {
    const supabase = await createClient();
    let guardPromise;
    const guard = () => (guardPromise ||= createClinicAiSourceGuard({ context, clinic, supabase }));
    const sourcesAllowed = async (sources) => (await guard())(sources);
    const result = await runClinicChat({
      body: chatBody,
      clinic,
      agendaClinic: context.activeClinic,
      user: context.user,
      model: process.env.AI_GATEWAY_MODEL?.trim(),
      limiter: (clinicId) => consumePublicRateLimit({ scope: "ai_chat", headers: request.headers, tenantId: clinicId, target: clinicId }),
      snapshot: async (currentClinic, periodKey, sources) => getClinicSummarySnapshot({ supabase, clinic: currentClinic, days: periodKey, sources }),
      catalogLookup: (currentClinic, sources) => getClinicChatCatalog({ supabase, clinic: currentClinic, sources }),
      sourcesAllowed,
      canOpen: async () => (await guard()).canOpen || (() => false),
      agendaLookup: (currentClinic, agendaRequest, page, sources) => getClinicAgendaDetails({ supabase, clinic: context.activeClinic.id === currentClinic.id ? context.activeClinic : null, request: agendaRequest, page, sources }),
      generate: (args) => generateChatReply({ ...args,
        tenantHash: hashPublicRateLimitValue("ai:clinic", clinic.id),
        environment: process.env.VERCEL_ENV || process.env.NODE_ENV }),
    });
    const conversation = conversationId
      ? await saveExchange({ user: context.user, clinic, id: conversationId, question: chatBody.question, result }) : null;
    return noStoreJson(conversation ? { ...result, conversation } : result);
  } catch (error) {
    const code = error?.name === "ZodError" ? "AI_INVALID_REQUEST"
      : error?.message === "AI_FORBIDDEN" ? "AI_FORBIDDEN"
      : ["AI_NOT_CONFIGURED", "AI_RATE_LIMITED"].includes(error?.message) ? error.message : "AI_UNAVAILABLE";
    return noStoreJson({ error: code }, { status: code === "AI_INVALID_REQUEST" ? 400 : code === "AI_FORBIDDEN" ? 403 : code === "AI_RATE_LIMITED" ? 429 : 503 });
  }
}
