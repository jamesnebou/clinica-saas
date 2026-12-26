import "server-only";

import { supabaseAdmin } from "@/lib/supabase/admin";
import { marketingPhoneCandidates } from "@/lib/tracking/core.mjs";
import { sendAutomationEmail } from "@/lib/automations/email";
import { formatPhone } from "./growth-core.mjs";
import { leadNotice } from "./push-core.mjs";
import { sendAdminPush } from "./push";

const LEADS = "clinica_marketing_leads";
const REPEAT_WINDOW_DAYS = 30;

export async function addLeadHistory(leadId, tipo, descricao, autor = null) {
  const { error } = await supabaseAdmin.from("clinica_marketing_lead_historico").insert({ lead_id: leadId, tipo, descricao: String(descricao).slice(0, 1000), autor });
  if (error) console.error("lead_history_failed", { code: error.code || "unknown" });
}

// A mesma pessoa enviando de novo não vira outro contato na fila.
export async function findRecentLead({ whatsapp, email }) {
  const since = new Date(Date.now() - REPEAT_WINDOW_DAYS * 86_400_000).toISOString();
  const phones = marketingPhoneCandidates(whatsapp);
  const search = (column, values) => supabaseAdmin.from(LEADS).select("id, nome, email, status, registered_clinica_id").in(column, values).gte("created_at", since).order("created_at", { ascending: false }).limit(1);
  if (phones.length) {
    const { data } = await search("whatsapp", phones);
    if (data?.[0]) return data[0];
  }
  if (email) {
    const { data } = await search("email", [email]);
    if (data?.[0]) return data[0];
  }
  return null;
}

// Quem cria a conta direto também entra na fila comercial, mesmo sem passar pelo formulário.
export async function registerSignupLead({ name, email, phone, plan, attribution = {}, sessionId, ipHash }) {
  try {
    const known = await findRecentLead({ whatsapp: phone, email });
    if (known) {
      if (!known.email) await supabaseAdmin.from(LEADS).update({ email }).eq("id", known.id);
      await addLeadHistory(known.id, "cadastro", "Criou a conta no site. Falta confirmar o e-mail e cadastrar a clínica.");
      return known.id;
    }
    const { data, error } = await supabaseAdmin.from(LEADS).insert({
      nome: name, whatsapp: phone, email,
      plano_interesse: ["starter", "growth", "premium"].includes(plan) ? plan : "nao_sei",
      origem: "cadastro",
      utm_source: attribution.utm_source || null, utm_medium: attribution.utm_medium || null, utm_campaign: attribution.utm_campaign || null,
      utm_content: attribution.utm_content || null, utm_term: attribution.utm_term || null,
      fbclid: attribution.fbclid || null, fbc: attribution.fbc || null, fbp: attribution.fbp || null,
      gclid: attribution.gclid || null, gbraid: attribution.gbraid || null, wbraid: attribution.wbraid || null,
      consent: attribution.consent || {}, first_touch: attribution.first_touch || {}, last_touch: attribution.last_touch || {},
      segmento_interesse: attribution.segment || null, pagina: attribution.first_page || "/cadastro", referrer: attribution.first_referrer || null,
      session_id: sessionId, ip_hash: ipHash, metadata: { captura: "cadastro" },
    }).select("id").single();
    if (error) throw error;
    await addLeadHistory(data.id, "entrada", "Criou a conta no site. Falta confirmar o e-mail e cadastrar a clínica.");
    return data.id;
  } catch (error) {
    console.error("signup_lead_failed", { code: error?.code || "unknown" });
    return null;
  }
}

// Clínica criada: o contato passa para "Em teste" sozinho.
export async function markLeadTrial(leadId, clinicName) {
  if (!leadId) return;
  const { data, error } = await supabaseAdmin.from(LEADS).update({ status: "teste" }).eq("id", leadId).in("status", ["novo", "contatado", "qualificado", "perdido"]).select("id");
  if (error) { console.error("lead_trial_failed", { code: error.code || "unknown" }); return; }
  if (data?.length) await addLeadHistory(leadId, "cadastro", `Começou o teste grátis com a clínica ${clinicName}.`);
}

// Pagamento confirmado: o contato vira cliente sem ninguém precisar arrastar o cartão.
export async function markLeadCustomer(clinicId) {
  if (!clinicId) return;
  const { data, error } = await supabaseAdmin.from(LEADS).update({ status: "convertido", convertido_em: new Date().toISOString(), proxima_acao_em: null, proxima_acao: null })
    .eq("registered_clinica_id", clinicId).neq("status", "convertido").select("id");
  if (error) { console.error("lead_customer_failed", { code: error.code || "unknown" }); return; }
  for (const lead of data || []) await addLeadHistory(lead.id, "pagamento", "Primeiro pagamento confirmado. Virou cliente.");
}

export const ALERTS_CONFIG_KEY = "admin_avisos";

// Quem recebe: o e-mail escolhido no painel ou, sem escolha, o primeiro administrador.
export async function getAlertEmail() {
  const { data } = await supabaseAdmin.from("app_configuracoes").select("valor").eq("chave", ALERTS_CONFIG_KEY).maybeSingle();
  return data?.valor?.email || String(process.env.INTERNAL_ADMIN_EMAILS || "").split(",").map((item) => item.trim()).find(Boolean) || "";
}

async function deliverAlert({ push, email }) {
  const [pushed, mailed] = await Promise.allSettled([sendAdminPush(push), getAlertEmail().then((to) => sendAutomationEmail({ to, ...email }))]);
  for (const result of [pushed, mailed]) if (result.status === "rejected") console.error("lead_notification_failed", { code: result.reason?.code || "unknown" });
  const devices = pushed.status === "fulfilled" ? pushed.value : 0;
  const emailed = mailed.status === "fulfilled" && mailed.value?.status === "completed";
  if (!emailed && mailed.status === "fulfilled") console.error("lead_notification_failed", { code: mailed.value?.reason || "EMAIL_NOT_SENT" });
  return { devices, emailed };
}

// Aviso interno, no celular e por e-mail, para o administrador responder rápido. Não vai para o contato.
export async function notifyNewLead(lead, kind = "novo") {
  const title = leadNotice(lead, kind);
  // Reenvios seguidos do mesmo formulário contam como um aviso só por hora.
  const hour = kind === "retorno" ? `-${new Date().toISOString().slice(0, 13)}` : "";
  return deliverAlert({
    push: { title, body: `WhatsApp ${formatPhone(lead.whatsapp)}. Toque para responder.`, url: `/dashboard-admin/leads/${lead.id}`, tag: `lead-${lead.id}` },
    email: {
      subject: title,
      message: [
        kind === "cadastro" ? `${lead.nome} criou a conta para testar a NexaWi.` : `${lead.nome} quer conhecer a NexaWi.`,
        `WhatsApp: ${formatPhone(lead.whatsapp)}`,
        lead.clinica_nome ? `Clínica: ${lead.clinica_nome}` : null,
        lead.profissionais_qtd ? `Profissionais: ${lead.profissionais_qtd}` : null,
        lead.utm_campaign ? `Campanha: ${lead.utm_campaign}` : null,
        "Responda pelo painel administrativo, em Leads. Quanto antes, melhor.",
      ].filter(Boolean).join("\n"),
      idempotencyKey: `lead-${lead.id}-${kind}${hour}`,
    },
  });
}

export async function sendTestAlert() {
  const { devices, emailed } = await deliverAlert({
    push: { title: "Aviso de teste", body: "É assim que um novo contato vai aparecer.", url: "/dashboard-admin/leads", tag: "teste" },
    email: { subject: "Aviso de teste da NexaWi", message: "Se você recebeu este e-mail, os avisos de novos contatos chegam aqui.", idempotencyKey: `teste-${Date.now()}` },
  });
  const parts = [devices ? `Enviado para ${devices} ${devices === 1 ? "aparelho" : "aparelhos"}.` : "Nenhum aparelho recebeu.", emailed ? "E-mail enviado. Se não achar, olhe o spam." : "O e-mail não saiu."];
  return { ok: Boolean(devices && emailed), message: parts.join(" ") };
}
