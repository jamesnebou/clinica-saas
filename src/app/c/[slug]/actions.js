"use server";

import { placeText } from "@/lib/public-site/place.mjs";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { after } from "next/server";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { createAsaasCustomerForPatient, createAsaasPaymentForBooking, isAsaasConfigured } from "@/lib/asaas/client";
import { createInfinitePayCheckout } from "@/lib/infinitepay/client";
import { resolveClinicPaymentProvider } from "@/lib/payments/provider";
import { notifyClinicPublicBooking } from "@/lib/notifications/booking";
import { notifyClinicDevicesOfBooking } from "@/lib/notifications/clinic-push";
import { clinicTimeZone, dateFromClinicLocal, isWithinWorkingPeriods, getWorkingPeriods, weekdayFromDateKey, localTimeFromDate, dateKeyInTimeZone } from "@/lib/clinic/schedule";
import { canPerformProcedures, isProfessionalOnline, isProfessionalWorking, onlineBookingWindow, professionalConfig } from "@/lib/clinic/booking-rules";
import { totalAppointmentMinutes } from "@/lib/domain/schedule-core.mjs";
import { decryptClinicSecrets } from "@/lib/security/clinic-secrets";
import { emitDomainEvent, upsertTransactionalConsent } from "@/lib/whatsapp/events";
import { getTrustedAppOrigin } from "@/lib/security/app-origin";
import { consumePublicRateLimit, hashPublicRateLimitValue } from "@/lib/security/public-antiabuse";
import { isUuid, isValidPublicSlug, looksLikeAutomatedForm, validPublicForm } from "@/lib/security/public-antiabuse-core.mjs";
import { canAcceptPublicOperation } from "@/lib/saas/public-access.mjs";
import { syncOpportunityStatusWithStage } from "@/lib/crm/stage-status";

function text(formData, key, max = 500) {
  return String(formData.get(key) || "").trim().slice(0, max);
}

function nullableText(formData, key, max = 500) {
  const value = text(formData, key, max);
  return value || null;
}

function uniqueTexts(formData, key) {
  return Array.from(new Set(formData.getAll(key).map((value) => String(value || "").trim()).filter(Boolean)));
}

function procedureSummary(procedimentos) {
  return procedimentos.map((item) => item.nome).join(", ");
}

function calculateTotalDeposit(procedimentos) {
  return Number(procedimentos.reduce((total, item) => total + calculateDeposit(item), 0).toFixed(2));
}

function attributionFromForm(formData) {
  return {
    source: nullableText(formData, "source"),
    medium: nullableText(formData, "medium"),
    campaign: nullableText(formData, "campaign"),
    content: nullableText(formData, "content"),
    term: nullableText(formData, "term"),
    referrer: nullableText(formData, "referrer"),
    landing_page: nullableText(formData, "landing_page"),
  };
}

async function insertAttributedOpportunity(payload, attribution) {
  const enriched = { ...payload, ...attribution, origem: attribution.source || payload.origem };
  const { error } = await supabaseAdmin.from("crm_oportunidades").insert(enriched);
  if (!error) return null;
  if (!["42703", "PGRST204"].includes(error.code)) return error;
  const { error: legacyError } = await supabaseAdmin.from("crm_oportunidades").insert(payload);
  return legacyError;
}

async function createCrm2Opportunity({ payload, attribution, semanticKey = "new", procedureId = null }) {
  const ensured = await supabaseAdmin.rpc("crm_ensure_default_pipeline", { p_clinica_id: payload.clinica_id });
  if (ensured.error && ["42883", "PGRST202"].includes(ensured.error.code)) {
    const legacyError = await insertAttributedOpportunity(payload, attribution);
    return { data: null, error: legacyError };
  }
  if (ensured.error) return { data: null, error: ensured.error };
  const { data: stage, error: stageError } = await supabaseAdmin.from("crm_pipeline_stages").select("id").eq("clinica_id", payload.clinica_id).eq("pipeline_id", ensured.data).eq("semantic_key", semanticKey).eq("ativo", true).maybeSingle();
  if (stageError) return { data: null, error: stageError };
  const created = await supabaseAdmin.rpc("crm_create_opportunity", {
    p_clinica_id: payload.clinica_id,
    p_cliente_id: payload.cliente_id || null,
    p_nome: payload.nome,
    p_titulo: payload.titulo || payload.proxima_acao || "Nova oportunidade",
    p_telefone: payload.telefone || null,
    p_email: payload.email || null,
    p_origem: attribution.source || payload.origem || "site",
    p_valor: Number(payload.valor_estimado || 0),
    p_pipeline_id: ensured.data,
    p_stage_id: stage?.id || null,
    p_procedimento_id: procedureId,
    p_responsavel_id: null,
    p_temperatura: "morno",
    p_score: attribution.campaign ? 65 : 50,
    p_observacoes: payload.observacoes || null,
    p_attribution: attribution,
    p_identificador_externo: payload.identificador_externo || null,
  });
  if (!created.error) {
    const statusError = await syncOpportunityStatusWithStage(supabaseAdmin, payload.clinica_id, created.data);
    if (statusError) console.error("crm_stage_status_failed", { clinicId: payload.clinica_id, code: statusError.code || "unknown" });
  }
  return created;
}

async function recordPublicEvent({ clinicId, clienteId = null, eventName, attribution, metadata = {} }) {
  const { error } = await supabaseAdmin.from("eventos_analiticos").insert({
    clinica_id: clinicId,
    contato_id: clienteId,
    event_name: eventName,
    ...attribution,
    metadata,
  });
  if (error && !["42P01", "PGRST205"].includes(error.code)) console.error(`Erro ao registrar evento ${eventName}:`, error.message);
}

function publicRedirect(slug, params, returnTo = "") {
  const query = new URLSearchParams(params).toString();
  const pathname = returnTo === "agendamento" ? `/c/${slug}/agendamento` : `/c/${slug}`;
  redirect(`${pathname}${query ? `?${query}` : ""}#agendar`);
}

async function publicAppOrigin() {
  return getTrustedAppOrigin();
}

function publicLeadRedirect(slug, params) {
  const query = new URLSearchParams(params).toString();
  redirect(`/c/${slug}${query ? `?${query}` : ""}#form`);
}

function calculateDeposit(procedimento) {
  const price = Number(procedimento?.preco_promocional ?? procedimento?.preco ?? 0);
  const fixed = Number(procedimento?.sinal_valor || 0);
  const percent = Number(procedimento?.sinal_percentual || 0);
  const value = fixed > 0 ? fixed : percent > 0 ? price * (percent / 100) : 0;
  return Math.max(0, Math.min(price, Number(value.toFixed(2))));
}

function assertWorkingHours({ clinic, start, end, slug, timeZone, returnTo }) {
  const schedule = clinic?.metadata?.horario_funcionamento || {};

  if (!isWithinWorkingPeriods({ schedule, startDate: start, endDate: end, timeZone })) {
    publicRedirect(slug, { erro: "agenda", mensagem: placeText("Este horário está fora do expediente da clínica.", clinic.metadata?.primary_segment) }, returnTo);
  }
}

async function assertSlotAvailable({ clinicId, profissionalId, startISO, endISO, slug, returnTo }) {
  if (!profissionalId) return;

  const { data, error } = await supabaseAdmin
    .from("agendamentos")
    .select("id")
    .eq("clinica_id", clinicId)
    .eq("profissional_id", profissionalId)
    .not("status", "eq", "cancelado")
    .lt("inicio", endISO)
    .gt("fim", startISO)
    .limit(1);

  if (error) throw error;
  if (data?.length) {
    publicRedirect(slug, { erro: "agenda", mensagem: "Este horário acabou de ser preenchido. Escolha outro horário." }, returnTo);
  }
}

export async function createPublicBookingAction(formData) {
  if (!validPublicForm(formData) || !isValidPublicSlug(formData.get("slug"))) redirect("/");
  const slug = text(formData, "slug", 80);
  const returnTo = text(formData, "return_to") === "agendamento" ? "agendamento" : "";
  const procedimentoIds = uniqueTexts(formData, "procedimento_ids");
  const procedimentoId = procedimentoIds[0] || text(formData, "procedimento_id", 36);
  const profissionalId = nullableText(formData, "profissional_id", 36) || nullableText(formData, "profissional_disponivel_id", 36);
  const nome = text(formData, "nome", 120);
  const telefone = nullableText(formData, "telefone", 40);
  const email = nullableText(formData, "email", 254)?.toLowerCase() || null;
  const cpf = nullableText(formData, "cpf", 30);
  const dataHora = text(formData, "data_hora", 32);
  const consentimento = formData.get("consentimento_lgpd") === "on";
  const whatsappTransactionalOptIn = formData.get("whatsapp_transactional_opt_in") === "on";
  const attribution = attributionFromForm(formData);

  if (looksLikeAutomatedForm(formData)) {
    publicRedirect(slug, { ok: "agendamento", mensagem: "Solicitação recebida." }, returnTo);
  }

  if (!isValidPublicSlug(slug) || !isUuid(procedimentoId) || procedimentoIds.length > 50
    || procedimentoIds.some((id) => !isUuid(id)) || (profissionalId && !isUuid(profissionalId))
    || !nome || nome.length < 2 || !telefone || !email || !/^\S+@\S+\.\S+$/.test(email)
    || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(dataHora)) {
    publicRedirect(slug || "", { erro: "dados", mensagem: "Preencha nome, WhatsApp e e-mail para concluir o agendamento." }, returnTo);
  }

  if (!consentimento) {
    publicRedirect(slug, { erro: "lgpd", mensagem: "Aceite a política de privacidade para concluir o agendamento." }, returnTo);
  }

  const { data: clinic, error: clinicError } = await supabaseAdmin
    .from("clinicas")
    .select("id, nome, slug, status, assinatura_status, trial_ends_at, plan_entitlements_mode, plan_entitlements_version, email, telefone, metadata")
    .eq("slug", slug)
    .maybeSingle();

  if (clinicError) throw clinicError;
  if (!canAcceptPublicOperation(clinic)) publicRedirect(slug, { erro: "clínica", mensagem: "Agendamento online indisponível no momento." }, returnTo);

  const bookingRateLimit = await consumePublicRateLimit({
    scope: "booking_create",
    headers: await headers(),
    tenantId: clinic.id,
    target: String(telefone || "").replace(/\D/g, ""),
  });
  if (!bookingRateLimit.allowed) {
    publicRedirect(slug, { erro: "limite", mensagem: "Muitas tentativas. Aguarde alguns instantes e tente novamente." }, returnTo);
  }

  const { data: integration, error: integrationError } = await supabaseAdmin
    .from("clinica_integracoes")
    .select("clinica_id, pagamento_gateway, asaas_ativo, asaas_api_key, asaas_base_url, asaas_configuracao_publica, asaas_segredos_criptografados, infinitepay_ativo, infinitepay_handle, infinitepay_configuracao_publica, email_ativo, email_destino, email_remetente, whatsapp_ativo, whatsapp_provider, whatsapp_numero_destino, whatsapp_webhook_url, whatsapp_token")
    .eq("clinica_id", clinic.id)
    .maybeSingle();

  if (integrationError) throw integrationError;
  const integrationSecrets = decryptClinicSecrets(integration?.asaas_segredos_criptografados);
  const clinicIntegration = integration ? { ...integration, apiKey: integrationSecrets.apiKey || integration.asaas_api_key, baseUrl: integration.asaas_configuracao_publica?.baseUrl || integration.asaas_base_url } : { clinica_id: clinic.id };
  const paymentProvider = resolveClinicPaymentProvider(clinicIntegration);

  const siteConfig = clinic.metadata?.site_publico || {};
  if (siteConfig.publicado === false) {
    publicRedirect(slug, { erro: "site", mensagem: placeText("O agendamento online desta clínica ainda não está publicado.", clinic.metadata?.primary_segment) }, returnTo);
  }

  const selectedIds = procedimentoIds.length ? procedimentoIds : [procedimentoId];
  const { data: procedimentosSelecionados = [], error: procedimentoError } = await supabaseAdmin
    .from("procedimentos")
    .select("id, nome, descricao, duracao_minutos, intervalo_minutos, preco, preco_promocional, sinal_percentual, sinal_valor, publicado_site, ativo, crm_booking_behavior")
    .eq("clinica_id", clinic.id)
    .in("id", selectedIds)
    .eq("ativo", true)
    .eq("publicado_site", true);

  if (procedimentoError) throw procedimentoError;
  if (procedimentosSelecionados.length !== selectedIds.length) {
    publicRedirect(slug, { erro: "procedimento", mensagem: "Um ou mais procedimentos estão indisponíveis para agendamento online." }, returnTo);
  }

  const procedimentosById = new Map(procedimentosSelecionados.map((item) => [item.id, item]));
  const procedimentos = selectedIds.map((id) => procedimentosById.get(id)).filter(Boolean);
  const procedimento = procedimentos[0];
  const procedimentosTexto = procedureSummary(procedimentos);

  const timeZone = clinicTimeZone(clinic);
  const start = dateFromClinicLocal(dataHora, timeZone);
  if (!start || start < new Date() || dateKeyInTimeZone(start, timeZone) !== dataHora.slice(0, 10)) {
    publicRedirect(slug, { erro: "agenda", mensagem: "Escolha uma data futura válida." }, returnTo);
  }

  const duracaoTotal = totalAppointmentMinutes(procedimentos, { defaultDuration: 60, includeIntervals: true });
  const end = new Date(start.getTime() + duracaoTotal * 60000);
  assertWorkingHours({ clinic, start, end, slug, timeZone, returnTo });
  const startMinutes = localTimeFromDate(start, timeZone);
  const periods = getWorkingPeriods(clinic.metadata?.horario_funcionamento || {}, weekdayFromDateKey(dateKeyInTimeZone(start, timeZone)));
  if (!periods.some((period) => startMinutes >= period.start && (startMinutes - period.start) % 30 === 0)) {
    publicRedirect(slug, { erro: "agenda", mensagem: "Escolha um horário disponível." }, returnTo);
  }

  if (!profissionalId) {
    publicRedirect(slug, { erro: "agenda", mensagem: "Escolha um horário disponível para concluir o agendamento." }, returnTo);
  }

  const bookingWindow = onlineBookingWindow({ metadata: clinic.metadata, timeZone });
  if (start < bookingWindow.minStart || (bookingWindow.lastDate && dateKeyInTimeZone(start, timeZone) > bookingWindow.lastDate)) {
    publicRedirect(slug, { erro: "agenda", mensagem: placeText("Este horário está fora do prazo de agendamento online da clínica.", clinic.metadata?.primary_segment) }, returnTo);
  }
  if (!isProfessionalOnline(clinic.metadata, profissionalId)
    || !canPerformProcedures(professionalConfig(clinic.metadata, profissionalId), selectedIds)
    || !isProfessionalWorking({ metadata: clinic.metadata, professionalId: profissionalId, startDate: start, endDate: end, timeZone })) {
    publicRedirect(slug, { erro: "agenda", mensagem: "Este profissional não está disponível para a escolha feita. Selecione outro horário." }, returnTo);
  }

  const requestedOperationKey = text(formData, "booking_request_id", 80);
  const operationKey = `public:${clinic.id}:${hashPublicRateLimitValue("booking-idempotency",
    JSON.stringify([isUuid(requestedOperationKey) ? requestedOperationKey : "legacy", email, profissionalId, start.toISOString(), [...selectedIds].sort()]))}`;
  const returnExistingBooking = async (publicBookingId) => {
    const { data: existing, error } = await supabaseAdmin.from("site_agendamentos_publicos")
      .select("invoice_url, pagamento_status").eq("clinica_id", clinic.id).eq("id", publicBookingId).maybeSingle();
    if (error) throw error;
    if (existing?.invoice_url && existing.pagamento_status === "pendente") redirect(existing.invoice_url);
    publicRedirect(slug, { ok: "agendamento", mensagem: placeText("Solicitação já recebida. Consulte a clínica para acompanhar.", clinic.metadata?.primary_segment) }, returnTo);
  };
  const { data: previous, error: previousError } = await supabaseAdmin.from("agenda_booking_operations")
    .select("public_booking_id").eq("clinica_id", clinic.id).eq("idempotency_key", operationKey).maybeSingle();
  if (previousError) throw previousError;
  if (previous?.public_booking_id) await returnExistingBooking(previous.public_booking_id);

  await assertSlotAvailable({
    clinicId: clinic.id,
    profissionalId,
    startISO: start.toISOString(),
    endISO: end.toISOString(),
    slug,
    returnTo,
  });

  const valorTotal = Number(procedimentos.reduce((total, item) => total + Number(item.preco_promocional ?? item.preco ?? 0), 0).toFixed(2));
  const valorSinal = calculateTotalDeposit(procedimentos);
  const pagamentoStatus = valorSinal > 0 ? "pendente" : "sem_sinal";

  if (valorSinal > 0 && !paymentProvider) {
    publicRedirect(slug, { erro: "pagamento", mensagem: placeText("Checkout online indisponível no momento. A clínica precisa conectar Asaas ou InfinitePay para receber o sinal pelo site.", clinic.metadata?.primary_segment) }, returnTo);
  }

  const publicPayload = {
    nome, telefone, email, cpf, valor_sinal: valorSinal, pagamento_gateway: paymentProvider,
    payload: {
      procedimentos: procedimentos.map((item) => ({ id: item.id, nome: item.nome, preco: Number(item.preco_promocional ?? item.preco ?? 0), duracao_minutos: Number(item.duracao_minutos || 60), intervalo_minutos: Number(item.intervalo_minutos || 0), sinal: calculateDeposit(item) })),
      duracao_total_minutos: duracaoTotal,
    },
  };
  const { data: bookingCore, error: agendaError } = await supabaseAdmin.rpc("agenda_criar_agendamento_atomico_v2", {
    p_clinica_id: clinic.id, p_cliente_id: null, p_profissional_id: profissionalId,
    p_procedimento_ids: selectedIds, p_inicio: start.toISOString(), p_fim: end.toISOString(), p_valor: valorTotal,
    p_observacoes: `Agendamento criado pelo site público. Procedimentos: ${procedimentosTexto}. Duração total: ${duracaoTotal} min.`,
    p_idempotency_key: operationKey, p_public_booking: publicPayload,
  });

  if (agendaError?.code === "23P01") {
    publicRedirect(slug, { erro: "horario", mensagem: "Este horário acabou de ser ocupado. Escolha outra opção disponível." }, returnTo);
  }
  if (agendaError) throw agendaError;
  // Only the RPC winner may issue a charge or downstream notifications.
  if (bookingCore.idempotente === true) await returnExistingBooking(bookingCore.public_booking_id);
  const agendamento = { id: bookingCore.agendamento_id };
  const clienteId = bookingCore.cliente_id;
  const publicBookingId = bookingCore.public_booking_id;

  if (whatsappTransactionalOptIn) {
    await upsertTransactionalConsent({ clinicId: clinic.id, clientId: clienteId, phone: telefone, accepted: true, source: "public_booking" }).catch((error) => {
      console.error("whatsapp_consent_registration_failed", { clinicId: clinic.id, code: error?.code || "unknown" });
    });
  }

  let invoiceUrl = null;
  let asaasPaymentId = null;
  let paymentExternalId = null;
  let paymentPayload = {};

  if (valorSinal > 0 && paymentProvider) {
    try {
      if (paymentProvider === "asaas" && isAsaasConfigured(clinicIntegration)) {
        const customer = await createAsaasCustomerForPatient({ clinicId: clinic.id, nome, email, telefone, cpf, integration: clinicIntegration });
        const payment = await createAsaasPaymentForBooking({
          customerId: customer.id,
          value: valorSinal,
          description: `Sinal ${procedimentosTexto} - ${clinic.nome}`,
          externalReference: agendamento.id,
          billingType: "UNDEFINED",
          integration: clinicIntegration,
        });
        invoiceUrl = payment.invoiceUrl || payment.bankSlipUrl || null;
        asaasPaymentId = payment.id || null;
        paymentExternalId = asaasPaymentId;
        paymentPayload = payment || {};
      } else if (paymentProvider === "infinitepay") {
        const origin = await publicAppOrigin();
        const orderNsu = `agendamento:${agendamento.id}`;
        const bookingPath = `/c/${slug}${returnTo === "agendamento" ? "/agendamento" : ""}`;
        const checkout = await createInfinitePayCheckout({
          handle: clinicIntegration.infinitepay_handle,
          orderNsu,
          redirectUrl: `${origin}${bookingPath}?pagamento=retorno#agendar`,
          webhookUrl: `${origin}/api/webhooks/infinitepay`,
          items: [{
            quantity: 1,
            price: Math.round(valorSinal * 100),
            description: `Sinal ${procedimentosTexto} - ${clinic.nome}`,
          }],
          customer: { name: nome, email, phone: telefone },
        });
        invoiceUrl = checkout.url;
        paymentExternalId = orderNsu;
        paymentPayload = checkout;
      }
    } catch {
      await supabaseAdmin.from("site_agendamentos_publicos").update({ pagamento_status: "erro" }).eq("clinica_id", clinic.id).eq("id", publicBookingId);
      publicRedirect(slug, { erro: "pagamento", mensagem: placeText("Não foi possível gerar o checkout do sinal. Consulte a clínica antes de tentar novamente.", clinic.metadata?.primary_segment) }, returnTo);
    }
  }

  const { data: publicBooking, error: publicError } = await supabaseAdmin.from("site_agendamentos_publicos").update({
    pagamento_status: invoiceUrl ? "pendente" : pagamentoStatus,
    pagamento_gateway: paymentProvider, pagamento_external_id: paymentExternalId, asaas_payment_id: asaasPaymentId, invoice_url: invoiceUrl,
    payload: { ...publicPayload.payload, pagamento: paymentPayload, pagamento_gateway: paymentProvider },
  }).eq("clinica_id", clinic.id).eq("id", publicBookingId).select("id, nome, telefone, email, data_hora, valor_total, valor_sinal, pagamento_status, payload").single();

  if (publicError) throw publicError;

  const crmBehavior = procedimentos.find((item) => ["direct_sale", "opportunity", "evaluation"].includes(item.crm_booking_behavior))?.crm_booking_behavior || "none";
  const crmSemanticKey = crmBehavior === "evaluation" ? "evaluation_scheduled" : crmBehavior === "direct_sale" ? "negotiation" : "new";
  const crmResult = crmBehavior === "none" ? { data: null, error: null } : await createCrm2Opportunity({ payload: {
    clinica_id: clinic.id,
    cliente_id: clienteId,
    nome,
    titulo: `${crmBehavior === "direct_sale" ? "Venda" : "Interesse"}: ${procedimentosTexto}`,
    telefone,
    email,
    origem: "site",
    status: "avaliacao_marcada",
    valor_estimado: valorTotal,
    proxima_acao_em: start.toISOString(),
    proxima_acao: `Atendimento agendado: ${procedimentosTexto}`,
    observacoes: invoiceUrl ? `Criado automaticamente pelo site público com checkout de sinal via ${paymentProvider === "infinitepay" ? "InfinitePay" : "Asaas"}. Procedimentos: ${procedimentosTexto}.` : `Criado automaticamente pelo site público. Procedimentos: ${procedimentosTexto}.`,
  }, attribution, semanticKey: crmSemanticKey, procedureId: procedimento.id });
  if (crmResult.error) console.error("crm_public_booking_failed", { clinicId: clinic.id, code: crmResult.error.code || "unknown" });
  const crmOpportunityId = crmResult.data?.id || null;
  if (crmOpportunityId) {
    const linkResults = await Promise.all([
      supabaseAdmin.from("agendamentos").update({ crm_oportunidade_id: crmOpportunityId }).eq("clinica_id", clinic.id).eq("id", agendamento.id),
      supabaseAdmin.from("site_agendamentos_publicos").update({ crm_oportunidade_id: crmOpportunityId }).eq("clinica_id", clinic.id).eq("id", publicBooking.id),
      supabaseAdmin.from("crm_opportunity_appointments").upsert({ clinica_id: clinic.id, opportunity_id: crmOpportunityId, agendamento_id: agendamento.id }, { onConflict: "opportunity_id,agendamento_id" }),
    ]);
    const linkError = linkResults.map((result) => result.error).find(Boolean);
    if (linkError) console.error("crm_public_booking_link_failed", { clinicId: clinic.id, code: linkError.code || "unknown" });
  }

  await recordPublicEvent({
    clinicId: clinic.id,
    clienteId,
    eventName: "booking_created",
    attribution,
    metadata: { agendamento_id: agendamento.id, valor_total: valorTotal, valor_sinal: valorSinal, gateway: paymentProvider, quantidade_procedimentos: procedimentos.length },
  });

  if (invoiceUrl) {
    await emitDomainEvent({
      clinicId: clinic.id,
      eventName: "payment.pending",
      aggregateId: agendamento.id,
      payload: { source: paymentProvider, public_booking_id: publicBooking.id },
      idempotencyKey: `payment.pending:${agendamento.id}:${paymentExternalId || publicBooking.id}`,
    }).catch((error) => {
      console.error("whatsapp_payment_pending_event_failed", { clinicId: clinic.id, code: error?.code || "unknown" });
    });
  }

  revalidatePath(`/c/${slug}`);
  revalidatePath(`/c/${slug}/agendamento`);
  revalidatePath("/dashboard");
  revalidatePath("/dashboard/agenda");

  // Depois da resposta: a cliente não espera o aviso chegar ao celular da equipe.
  after(() => notifyClinicDevicesOfBooking({ clinic, booking: publicBooking }));
  await notifyClinicPublicBooking({
    clinic,
    booking: publicBooking,
    procedimento: { ...procedimento, nome: procedimentosTexto },
    invoiceUrl,
    integration: clinicIntegration,
  });

  if (invoiceUrl) {
    redirect(invoiceUrl);
  }

  publicRedirect(slug, { ok: "agendamento", mensagem: "Agendamento solicitado com sucesso." }, returnTo);
}

export async function createPublicLeadAction(formData) {
  if (!validPublicForm(formData) || !isValidPublicSlug(formData.get("slug"))) redirect("/");
  const slug = text(formData, "slug", 80);
  const nome = text(formData, "nome", 120);
  const telefone = nullableText(formData, "telefone", 40);
  const email = nullableText(formData, "email", 254)?.toLowerCase() || null;
  const mensagem = nullableText(formData, "mensagem", 1200);
  const leadRequestId = text(formData, "lead_request_id", 80);
  const attribution = attributionFromForm(formData);

  if (looksLikeAutomatedForm(formData)) {
    publicLeadRedirect(slug, { lead: "ok" });
  }

  if (!isValidPublicSlug(slug) || !nome || nome.length < 2 || !telefone || (email && !/^\S+@\S+\.\S+$/.test(email))) {
    publicLeadRedirect(slug || "", { lead_erro: "dados", mensagem: "Informe nome completo e telefone para enviar sua solicitação." });
  }

  const { data: clinic, error: clinicError } = await supabaseAdmin
    .from("clinicas")
    .select("id, nome, slug, status, assinatura_status, trial_ends_at, plan_entitlements_mode, plan_entitlements_version, metadata")
    .eq("slug", slug)
    .maybeSingle();

  if (clinicError) throw clinicError;
  if (!canAcceptPublicOperation(clinic)) publicLeadRedirect(slug, { lead_erro: "clinica", mensagem: "Não estamos recebendo solicitações agora." });

  const leadRateLimit = await consumePublicRateLimit({
    scope: "clinic_lead_create",
    headers: await headers(),
    tenantId: clinic.id,
    target: String(telefone || "").replace(/\D/g, ""),
  });
  if (!leadRateLimit.allowed) {
    publicLeadRedirect(slug, { lead_erro: "limite", mensagem: "Muitas tentativas. Aguarde alguns instantes e tente novamente." });
  }

  const siteConfig = clinic.metadata?.site_publico || {};
  if (siteConfig.publicado === false) {
    publicLeadRedirect(slug, { lead_erro: "site", mensagem: placeText("O site desta clínica ainda não está publicado.", clinic.metadata?.primary_segment) });
  }

  let contactQuery = supabaseAdmin.from("clientes").select("id").eq("clinica_id", clinic.id).limit(1);
  contactQuery = email ? contactQuery.eq("email", email) : contactQuery.eq("telefone", telefone);
  const { data: existingContact, error: contactReadError } = await contactQuery.maybeSingle();
  if (contactReadError) throw contactReadError;
  let contactId = existingContact?.id || null;
  if (!contactId) {
    const { data: createdContact, error: contactCreateError } = await supabaseAdmin.from("clientes").insert({ clinica_id: clinic.id, nome, telefone, email, origem: "Site", status: "lead", observacoes: mensagem || "Solicitou mais informações pelo site." }).select("id").single();
    if (contactCreateError) throw contactCreateError;
    contactId = createdContact.id;
  }
  const result = await createCrm2Opportunity({ payload: {
    clinica_id: clinic.id,
    cliente_id: contactId,
    nome,
    titulo: "Solicitação de informações pelo site",
    telefone,
    email,
    origem: "site",
    status: "lead",
    proxima_acao: "Responder solicitação enviada pelo site.",
    observacoes: mensagem || "Lead solicitou mais informações pelo site público.",
    identificador_externo: isUuid(leadRequestId) ? `site:${leadRequestId}` : null,
  }, attribution, semanticKey: "new" });

  if (result.error) {
    publicLeadRedirect(slug, { lead_erro: "crm", mensagem: "Não foi possível enviar sua solicitação agora. Tente novamente." });
  }

  await recordPublicEvent({ clinicId: clinic.id, eventName: "lead_created", attribution, metadata: { channel: "public_site_form" } });

  revalidatePath("/dashboard/crm");
  revalidatePath(`/c/${slug}`);
  publicLeadRedirect(slug, { lead: "ok" });
}
