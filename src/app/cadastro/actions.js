"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { after } from "next/server";
import { DEMO_EMAIL } from "@/lib/demo/demo-account";
import {
  buildSelfServiceUserMetadata,
  friendlySignupError,
  validateSelfServiceSignup,
} from "@/lib/auth/self-service.mjs";
import { parseInternalAdminEmails } from "@/lib/saas/plans";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { cleanText, normalizeMarketingAttribution } from "@/lib/tracking/core.mjs";
import { getTrustedAppOrigin } from "@/lib/security/app-origin";
import { notifyNewLead, registerSignupLead } from "@/lib/admin/lead-lifecycle";
import { consumePublicRateLimit, publicRequestFingerprint } from "@/lib/security/public-antiabuse";
import { looksLikeAutomatedForm, validPublicForm } from "@/lib/security/public-antiabuse-core.mjs";

function parseAttribution(value) {
  try {
    return normalizeMarketingAttribution(JSON.parse(String(value || "{}")));
  } catch {
    return {};
  }
}

async function requestContext() {
  const headerStore = await headers();
  return {
    baseUrl: await getTrustedAppOrigin(),
    headers: headerStore,
    userAgent: cleanText(headerStore.get("user-agent"), 300),
  };
}

async function recordSignupEvent({ eventName, ipHash, attribution, sessionId, selectedPlan, userAgent, authUserId = null }) {
  const { error } = await supabaseAdmin.from("clinica_marketing_eventos").insert({
    event_name: eventName,
    session_id: cleanText(sessionId, 100),
    pagina: "/cadastro",
    referrer: attribution.first_referrer || attribution.last_touch?.referrer || null,
    utm_source: attribution.utm_source || null,
    utm_medium: attribution.utm_medium || null,
    utm_campaign: attribution.utm_campaign || null,
    utm_content: attribution.utm_content || null,
    utm_term: attribution.utm_term || null,
    gclid: attribution.gclid || null,
    gbraid: attribution.gbraid || null,
    wbraid: attribution.wbraid || null,
    consent: attribution.consent,
    ip_hash: ipHash,
    metadata: {
      selected_plan: selectedPlan,
      signup_source: "self_service",
      user_agent: userAgent,
      ...(authUserId ? { auth_user_id: authUserId } : {}),
    },
  });
  if (error) console.error("self_service_signup_event_failed", { eventName, code: error.code || "unknown" });
}

export async function signUpAction(_previousState, formData) {
  if (!validPublicForm(formData)) return { ok: false, message: "Dados inválidos." };
  if (looksLikeAutomatedForm(formData)) {
    return { ok: true, message: "Cadastro recebido." };
  }

  const validation = validateSelfServiceSignup({
    name: formData.get("name"),
    email: formData.get("email"),
    phone: formData.get("phone"),
    password: formData.get("password"),
    passwordConfirm: formData.get("password_confirm"),
    acceptedTerms: formData.get("terms"),
    selectedPlan: formData.get("selected_plan"),
  }, {
    demoEmail: DEMO_EMAIL,
    internalAdminEmails: parseInternalAdminEmails(),
  });

  if (!validation.ok) return validation;

  const { name, email, phone, password, selectedPlan } = validation.value;
  const attribution = parseAttribution(formData.get("marketing_attribution"));
  const sessionId = cleanText(formData.get("marketing_session_id"), 100);
  const context = await requestContext();

  const signupRateLimit = await consumePublicRateLimit({ scope: "signup", headers: context.headers, target: email });
  if (!signupRateLimit.allowed) {
    return { ok: false, message: "Muitas tentativas foram realizadas. Aguarde alguns minutos e tente novamente." };
  }
  context.ipHash = publicRequestFingerprint(context.headers);

  await recordSignupEvent({
    eventName: "signup_started",
    ipHash: context.ipHash,
    attribution,
    sessionId,
    selectedPlan,
    userAgent: context.userAgent,
  });

  const supabase = await createClient();
  const onboardingPath = `/onboarding?plan=${encodeURIComponent(selectedPlan)}&signup=completed`;
  const emailRedirectTo = `${context.baseUrl}/onboarding`;
  const metadata = {
    ...buildSelfServiceUserMetadata({ name, phone, selectedPlan }),
    marketing_attribution: attribution,
    marketing_session_id: sessionId,
  };
  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: { data: metadata, emailRedirectTo },
  });

  if (error) {
    console.error("self_service_signup_failed", {
      name: error?.name || null,
      code: error?.code || null,
      status: error?.status || null,
    });
    return { ok: false, message: friendlySignupError(error) };
  }

  await recordSignupEvent({
    eventName: "signup_completed",
    ipHash: context.ipHash,
    attribution,
    sessionId,
    selectedPlan,
    userAgent: context.userAgent,
    authUserId: data.user?.id || null,
  });

  // Conta que já existia volta sem identidade nova: nesse caso não há contato novo para registrar.
  if (data.user?.identities?.length !== 0) {
    const leadId = await registerSignupLead({ name, email, phone, plan: selectedPlan, attribution, sessionId, ipHash: context.ipHash });
    if (leadId) after(() => notifyNewLead({ id: leadId, nome: name, whatsapp: phone, utm_campaign: attribution.utm_campaign }, "cadastro"));
  }

  if (data.session) redirect(onboardingPath);

  return {
    ok: true,
    requiresEmailConfirmation: true,
    message: "Conta criada. Abra o e-mail de confirmação para continuar o cadastro do seu negócio.",
  };
}
