"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { after } from "next/server";
import { getCurrentUser } from "@/lib/auth/session";
import { normalizeSelectedPlan, normalizeSignupPhone } from "@/lib/auth/self-service.mjs";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { markLeadTrial } from "@/lib/admin/lead-lifecycle";
import { SEGMENT_OPTIONS } from "@/lib/segments/registry";
import { deterministicMetaEventId, resolveOnboardingMarketingAttribution } from "@/lib/tracking/core.mjs";
import { deliverMetaConversionRecord, enqueueClinicLifecycleMetaEvent, queueAndDeliverMetaConversionEvent, saveClinicMarketingAttribution } from "@/lib/tracking/service";
import { getTrustedAppOrigin } from "@/lib/security/app-origin";

function text(formData, key) {
  return String(formData.get(key) || "").trim();
}


async function trackingRequestContext(pathname) {
  const headerStore = await headers();
  const forwarded = headerStore.get("x-forwarded-for")?.split(",")[0]?.trim();
  return {
    eventSourceUrl: new URL(pathname, await getTrustedAppOrigin()).toString(),
    clientIpAddress: forwarded || headerStore.get("x-real-ip") || null,
    clientUserAgent: headerStore.get("user-agent") || null,
  };
}

function scheduleTrackingDelivery(result, logCode) {
  if (!result?.record?.id && !result?.input) return;
  after(async () => {
    try {
      if (result.record?.id) await deliverMetaConversionRecord(result.record);
      else if (result.input) await queueAndDeliverMetaConversionEvent(result.input);
    } catch (error) {
      console.error(logCode, { code: error?.code || "unknown" });
    }
  });
}

function parseRawMarketingAttribution(value) {
  try {
    const parsed = JSON.parse(String(value || "{}"));
    return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed : {};
  } catch {
    return {};
  }
}

function slugify(value) {
  return String(value || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48);
}

export async function createClinicAction(_prevState, formData) {
  const user = await getCurrentUser();

  if (!user) {
    redirect("/login-cliente");
  }

  // Quem já tem negócio não cria outro por engano se cair aqui.
  const { data: memberships, error: membershipsError } = await supabaseAdmin
    .from("usuarios_clinica")
    .select("id")
    .eq("user_id", user.id)
    .eq("ativo", true)
    .limit(1);
  if (membershipsError) return { ok: false, message: "Não foi possível confirmar o seu acesso agora. Tente novamente em instantes." };
  if (memberships?.length) redirect("/dashboard");

  const nome = text(formData, "nome");
  const email = text(formData, "email") || user.email;
  const selectedPlan = normalizeSelectedPlan(formData.get("selected_plan") || user.user_metadata?.selected_plan);
  const contactPhone = normalizeSignupPhone(text(formData, "telefone") || user.user_metadata?.phone) || null;
  const validSegments = new Set(SEGMENT_OPTIONS.map((item) => item.slug));
  const primarySegment = validSegments.has(text(formData, "segmento_principal")) ? text(formData, "segmento_principal") : "estetica";
  const additionalSegments = [...new Set(formData.getAll("segmentos_adicionais").map(String).filter((slug) => validSegments.has(slug) && slug !== primarySegment))];
  const selectedSlugs = [primarySegment, ...additionalSegments];

  if (!nome) {
    return { ok: false, message: "Informe o nome do negócio." };
  }

  const baseSlug = slugify(text(formData, "slug") || nome);
  const slug = baseSlug || `clinica-${Date.now()}`;

  const { data: existing } = await supabaseAdmin
    .from("clinicas")
    .select("id")
    .eq("slug", slug)
    .maybeSingle();

  if (existing?.id) {
    return { ok: false, message: "Este identificador já está em uso. Escolha outro." };
  }

  const { data: clinica, error: clinicaError } = await supabaseAdmin
    .from("clinicas")
    .insert({
      nome,
      slug,
      email,
      telefone: contactPhone,
      cidade: text(formData, "cidade") || null,
      estado: text(formData, "estado") || null,
      documento: text(formData, "documento") || null,
      status: "trial",
      // O teste já abre o plano escolhido, para a clínica experimentar o que vai assinar.
      plano: selectedPlan,
      assinatura_status: "trial",
      trial_ends_at: new Date(Date.now() + 14 * 24 * 60 * 60 * 1000).toISOString(),
      billing_email: email,
      metadata: {
        selected_plan_intent: selectedPlan,
        signup_source: user.user_metadata?.signup_source || "onboarding",
        primary_segment: primarySegment,
        segments: selectedSlugs,
        // Salão, manicure e maquiadora também entram em Estética, por isso o site novo nasce com uma frase neutra.
        ...(primarySegment === "estetica" ? { site_publico: { eyebrow: "Atendimento com hora marcada" } } : {}),
      },
    })
    .select("id")
    .single();

  if (clinicaError) {
    return { ok: false, message: clinicaError.message || "Erro ao criar o seu espaço." };
  }

  const { error: membershipError } = await supabaseAdmin
    .from("usuarios_clinica")
    .insert({
      clinica_id: clinica.id,
      user_id: user.id,
      nome: user.user_metadata?.name || user.email || "Administrador",
      email: user.email,
      papel: "owner",
      ativo: true,
      accepted_at: new Date().toISOString(),
    });

  if (membershipError) {
    await supabaseAdmin.from("clinicas").delete().eq("id", clinica.id);
    return { ok: false, message: membershipError.message || "Negócio criado, mas não foi possível vincular usuário." };
  }

  const { data: segmentRows, error: segmentQueryError } = await supabaseAdmin
    .from("segmentos")
    .select("id, slug")
    .in("slug", selectedSlugs);

  const foundSlugs = new Set((segmentRows || []).map((segment) => segment.slug));
  const missingSegment = selectedSlugs.some((slug) => !foundSlugs.has(slug));
  if (segmentQueryError || missingSegment || !foundSlugs.has(primarySegment)) {
    await supabaseAdmin.from("clinicas").delete().eq("id", clinica.id);
    return { ok: false, message: "Não foi possível configurar a área de atuação. Tente novamente antes de acessar o sistema." };
  }

  const { error: segmentInsertError } = await supabaseAdmin.from("clinica_segmentos").insert(
    segmentRows.map((segment) => ({ clinica_id: clinica.id, segmento_id: segment.id, principal: segment.slug === primarySegment })),
  );
  if (segmentInsertError) {
    await supabaseAdmin.from("clinicas").delete().eq("id", clinica.id);
    return { ok: false, message: "Não foi possível salvar os segmentos do negócio." };
  }


  // Persistimos a origem comercial antes do redirect. Falha de tracking nunca desfaz a criação da clínica.
  try {
    const attribution = resolveOnboardingMarketingAttribution({
      formAttribution: parseRawMarketingAttribution(formData.get("marketing_attribution")),
      userMetadataAttribution: user.user_metadata?.marketing_attribution || {},
    });
    const registrationEventId = deterministicMetaEventId("complete_registration", clinica.id);
    const contactEmail = email || user.email || null;
    const savedAttribution = await saveClinicMarketingAttribution({
      clinicId: clinica.id,
      email: contactEmail,
      phone: contactPhone,
      attribution,
      segment: primarySegment,
      registrationEventId,
    });
    const requestContext = await trackingRequestContext("/onboarding");
    const tracking = await enqueueClinicLifecycleMetaEvent({
      clinicId: clinica.id,
      eventName: "CompleteRegistration",
      eventId: registrationEventId,
      eventSourceUrl: requestContext.eventSourceUrl,
      segment: primarySegment,
      sourceType: "clinic_registration",
      sourceId: clinica.id,
      clientIpAddress: requestContext.clientIpAddress,
      clientUserAgent: requestContext.clientUserAgent,
      contactEmail,
      contactPhone,
      fullName: user.user_metadata?.name || null,
      externalId: user.id,
    });
    scheduleTrackingDelivery(tracking, "meta_capi_registration_delivery_failed");

    if (savedAttribution?.leadId) {
      await markLeadTrial(savedAttribution.leadId, nome);
      await supabaseAdmin.from("clinica_marketing_eventos").insert({
        event_name: "registration_complete",
        lead_id: savedAttribution.leadId,
        pagina: "/onboarding",
        utm_source: savedAttribution.attribution?.utm_source || null,
        utm_medium: savedAttribution.attribution?.utm_medium || null,
        utm_campaign: savedAttribution.attribution?.utm_campaign || null,
        utm_content: savedAttribution.attribution?.utm_content || null,
        utm_term: savedAttribution.attribution?.utm_term || null,
        gclid: savedAttribution.attribution?.gclid || null,
        gbraid: savedAttribution.attribution?.gbraid || null,
        wbraid: savedAttribution.attribution?.wbraid || null,
        consent: savedAttribution.attribution?.consent || {},
        metadata: { clinica_id: clinica.id, segment: primarySegment, meta_event_id: registrationEventId },
      });
    }
  } catch (trackingError) {
    console.error("marketing_registration_tracking_failed", { code: trackingError?.code || "unknown" });
  }

  revalidatePath("/dashboard");
  redirect("/dashboard");
}
