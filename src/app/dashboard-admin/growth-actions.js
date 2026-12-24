"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireInternalAdmin } from "@/lib/auth/session";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { addLeadHistory } from "@/lib/admin/lead-lifecycle";
import { GROWTH_CONFIG_KEY, LEAD_STAGE_IDS, LOSS_REASONS, normalizeChannel, parseBahiaDateTime, stageLabel } from "@/lib/admin/growth-core.mjs";
import { enqueueGoogleOfflineConversion } from "@/lib/tracking/service";
import { deterministicMetaEventId, normalizeMarketingAttribution } from "@/lib/tracking/core.mjs";

const LEADS = "clinica_marketing_leads";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const text = (formData, key, max = 500) => String(formData.get(key) || "").trim().slice(0, max);

function refresh(id) {
  revalidatePath("/dashboard-admin", "layout");
  if (id) revalidatePath(`/dashboard-admin/leads/${id}`);
}

export async function setClinicAiAction(formData) {
  await requireInternalAdmin();
  const id = text(formData, "clinica_id", 40);
  const mode = text(formData, "ia", 10);
  if (!UUID.test(id) || !["ligar", "desligar"].includes(mode)) redirect("/dashboard-admin/clinicas?erro=ia");
  const { data, error } = await supabaseAdmin.from("clinicas")
    .update({ ai_disabled_at: mode === "desligar" ? new Date().toISOString() : null })
    .eq("id", id).select("id").maybeSingle();
  if (error || !data) {
    console.error("clinic_ai_switch_failed", { code: error?.code || "not_found" });
    redirect("/dashboard-admin/clinicas?erro=ia");
  }
  refresh();
}

async function loadLeadForChange(id) {
  if (!UUID.test(String(id || ""))) throw new Error("Contato não encontrado.");
  const { data, error } = await supabaseAdmin.from(LEADS)
    .select("id, status, nome, email, whatsapp, primeiro_contato_em, first_touch, last_touch, utm_source, utm_medium, utm_campaign, utm_content, utm_term, gclid, gbraid, wbraid, consent, registered_clinica_id")
    .eq("id", id).maybeSingle();
  if (error) throw error;
  if (!data) throw new Error("Contato não encontrado.");
  return data;
}

async function saveLead(id, values) {
  const { error } = await supabaseAdmin.from(LEADS).update(values).eq("id", id);
  if (error) throw error;
}

export async function moveLeadAction(id, status, reason = "") {
  const user = await requireInternalAdmin();
  if (!LEAD_STAGE_IDS.includes(status)) return { ok: false, message: "Etapa inválida." };
  if (status === "perdido" && !LOSS_REASONS.includes(reason)) return { ok: false, message: "Escolha o motivo." };
  try {
    const lead = await loadLeadForChange(id);
    if (lead.status === status) return { ok: true };
    const now = new Date().toISOString();
    await saveLead(id, {
      status,
      motivo_perda: status === "perdido" ? reason : null,
      ...(status === "convertido" ? { convertido_em: now } : {}),
      ...(["convertido", "perdido"].includes(status) ? { proxima_acao: null, proxima_acao_em: null } : {}),
      ...(!["novo", "perdido"].includes(status) && !lead.primeiro_contato_em ? { primeiro_contato_em: now, ultimo_contato_em: now } : {}),
    });
    await addLeadHistory(id, "etapa", `De ${stageLabel(lead.status)} para ${stageLabel(status)}${status === "perdido" ? `. Motivo: ${reason}` : ""}.`, user.email);
    if (status === "qualificado" && !["teste", "convertido"].includes(lead.status)) {
      await enqueueGoogleOfflineConversion({ clinicId: lead.registered_clinica_id, marketingLeadId: lead.id, sourceType: "marketing_lead_mql", sourceId: lead.id, eventName: "MQL", eventId: deterministicMetaEventId("mql", lead.id), eventTime: new Date(), attribution: normalizeMarketingAttribution(lead), contactEmail: lead.email, contactPhone: lead.whatsapp, fullName: lead.nome })
        .catch((error) => console.error("google_mql_enqueue_failed", { code: error?.code || "unknown" }));
    }
    refresh(id);
    return { ok: true };
  } catch (error) {
    console.error("lead_move_failed", { code: error?.code || "unknown" });
    return { ok: false, message: "Não foi possível mover agora. Tente de novo." };
  }
}

export async function registerLeadContactAction(id, label = "") {
  const user = await requireInternalAdmin();
  const lead = await loadLeadForChange(id);
  const now = new Date().toISOString();
  await saveLead(id, { ultimo_contato_em: now, ...(lead.primeiro_contato_em ? {} : { primeiro_contato_em: now }), ...(lead.status === "novo" ? { status: "contatado" } : {}) });
  await addLeadHistory(id, "contato", `Abriu o WhatsApp${label ? `: ${String(label).slice(0, 80)}` : ""}.`, user.email);
  refresh(id);
  return { ok: true };
}

export async function addLeadNoteAction(formData) {
  const user = await requireInternalAdmin();
  const id = text(formData, "id", 40);
  const note = text(formData, "nota", 1000);
  await loadLeadForChange(id);
  if (note) await addLeadHistory(id, "nota", note, user.email);
  refresh(id);
}

export async function scheduleLeadAction(formData) {
  const user = await requireInternalAdmin();
  const id = text(formData, "id", 40);
  await loadLeadForChange(id);
  if (formData.get("limpar")) {
    await saveLead(id, { proxima_acao: null, proxima_acao_em: null });
    await addLeadHistory(id, "agenda", "Retorno concluído.", user.email);
  } else {
    const when = parseBahiaDateTime(text(formData, "quando", 16));
    if (!when) return;
    const what = text(formData, "acao", 160) || "Retornar no WhatsApp";
    await saveLead(id, { proxima_acao: what, proxima_acao_em: when });
    await addLeadHistory(id, "agenda", `Retorno marcado para ${new Date(when).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short", timeZone: "America/Bahia" })}: ${what}`, user.email);
  }
  refresh(id);
}

export async function createLeadAction(formData) {
  const user = await requireInternalAdmin();
  const nome = text(formData, "nome", 100);
  const whatsapp = text(formData, "whatsapp", 40).replace(/\D/g, "");
  if (nome.length < 2 || whatsapp.length < 10 || whatsapp.length > 15) redirect("/dashboard-admin/leads?erro=dados");
  const { data, error } = await supabaseAdmin.from(LEADS).insert({
    nome, whatsapp, email: text(formData, "email", 254).toLowerCase() || null, clinica_nome: text(formData, "clinica", 120) || null,
    profissionais_qtd: Math.min(500, Math.max(1, Number.parseInt(text(formData, "profissionais", 4), 10) || 1)),
    origem: "manual", utm_source: normalizeChannel(text(formData, "canal", 60)), metadata: { captura: "manual" },
  }).select("id").single();
  if (error) throw error;
  await addLeadHistory(data.id, "entrada", "Contato adicionado pelo painel.", user.email);
  refresh();
  redirect(`/dashboard-admin/leads/${data.id}`);
}

export async function deleteLeadAction(formData) {
  await requireInternalAdmin();
  const lead = await loadLeadForChange(text(formData, "id", 40));
  const { error } = await supabaseAdmin.from(LEADS).delete().eq("id", lead.id);
  if (error) throw error;
  refresh();
  redirect("/dashboard-admin/leads?ok=excluido");
}

export async function saveSpendAction(formData) {
  await requireInternalAdmin();
  const dia = text(formData, "dia", 10);
  const valor = Number(text(formData, "valor", 16).replace(/\.(?=\d{3}(\D|$))/g, "").replace(",", "."));
  const canal = normalizeChannel(text(formData, "canal", 60));
  const campanha = text(formData, "campanha", 160);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dia) || !Number.isFinite(valor) || valor < 0) redirect("/dashboard-admin/campanhas?erro=gasto");
  const count = (key) => { const value = Number.parseInt(text(formData, key, 12).replace(/\D/g, ""), 10); return Number.isFinite(value) ? value : null; };
  const { error } = await supabaseAdmin.from("clinica_marketing_investimentos")
    .upsert({ dia, canal, campanha, valor, cliques: count("cliques"), impressoes: count("impressoes"), updated_at: new Date().toISOString() }, { onConflict: "dia,canal,campanha" });
  if (error) redirect("/dashboard-admin/campanhas?erro=gasto");
  refresh();
  redirect("/dashboard-admin/campanhas?ok=gasto");
}

export async function deleteSpendAction(formData) {
  await requireInternalAdmin();
  const id = text(formData, "id", 40);
  if (UUID.test(id)) {
    const { error } = await supabaseAdmin.from("clinica_marketing_investimentos").delete().eq("id", id);
    if (error) throw error;
  }
  refresh();
}

export async function saveGoalAction(formData) {
  await requireInternalAdmin();
  const goal = Number(text(formData, "meta", 16).replace(/\D/g, ""));
  if (!Number.isFinite(goal) || goal < 100 || goal > 10_000_000) return;
  const { error } = await supabaseAdmin.from("app_configuracoes").upsert({ chave: GROWTH_CONFIG_KEY, valor: { receita_mensal: goal }, updated_at: new Date().toISOString() }, { onConflict: "chave" });
  if (error) throw error;
  refresh();
}

// Mais 7 dias de teste, contados de hoje quando o teste já terminou. Não mexe em quem já paga.
export async function extendTrialAction(formData) {
  await requireInternalAdmin();
  const id = text(formData, "clinica_id", 40);
  if (!UUID.test(id)) return;
  const { data: clinic, error } = await supabaseAdmin.from("clinicas").select("id, status, trial_ends_at").eq("id", id).maybeSingle();
  if (error) throw error;
  if (clinic?.status !== "trial") return;
  const base = Math.max(Date.now(), Date.parse(clinic.trial_ends_at) || 0);
  const { error: updateError } = await supabaseAdmin.from("clinicas").update({ trial_ends_at: new Date(base + 7 * 86_400_000).toISOString() }).eq("id", id).eq("status", "trial");
  if (updateError) throw updateError;
  refresh();
}
