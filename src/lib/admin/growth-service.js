import "server-only";

import { supabaseAdmin } from "@/lib/supabase/admin";
import { bahiaDateKey, DEFAULT_MONTHLY_GOAL, GROWTH_CONFIG_KEY, LEAD_STAGE_IDS, mergeCampaigns, safeSearch } from "./growth-core.mjs";

const LEADS = "clinica_marketing_leads";
const LEAD_FIELDS = "id, nome, whatsapp, email, clinica_nome, profissionais_qtd, plano_interesse, origem, status, observacoes, utm_source, utm_medium, utm_campaign, utm_content, segmento_interesse, registered_clinica_id, registered_at, proxima_acao, proxima_acao_em, primeiro_contato_em, ultimo_contato_em, convertido_em, motivo_perda, session_id, pagina, consent, created_at, updated_at";
const CLINIC_FIELDS = "id, nome, slug, email, billing_email, telefone, cidade, estado, status, plano, assinatura_status, trial_ends_at, proxima_cobranca_em, bloqueio_motivo, asaas_customer_id, asaas_subscription_id, plan_entitlements_mode, created_at, ai_disabled_at";

function unwrap({ data, error, count }) {
  if (error) throw error;
  return count === undefined || count === null ? data : { rows: data || [], count };
}

export async function loadGrowthReport(from, to) {
  return unwrap(await supabaseAdmin.rpc("admin_growth_report", { p_from: from, p_to: to }));
}

export async function loadSubscriptionSnapshot() {
  return unwrap(await supabaseAdmin.rpc("admin_subscription_snapshot"));
}

export async function loadCampaigns({ from, to }) {
  const [report, spends] = await Promise.all([
    supabaseAdmin.rpc("admin_campaign_report", { p_from: from, p_to: to }),
    supabaseAdmin.from("clinica_marketing_investimentos").select("id, dia, canal, campanha, valor, cliques, impressoes")
      .gte("dia", bahiaDateKey(from)).lte("dia", bahiaDateKey(to)).order("dia", { ascending: false }).limit(1000),
  ]);
  const rows = unwrap(report) || [];
  const entries = unwrap(spends) || [];
  return { campaigns: mergeCampaigns(rows, entries), spends: entries };
}

export async function loadPageReport({ from, to }) {
  return unwrap(await supabaseAdmin.rpc("admin_page_report", { p_from: from, p_to: to }));
}

export async function loadMonthlyGoal() {
  const { data } = await supabaseAdmin.from("app_configuracoes").select("valor").eq("chave", GROWTH_CONFIG_KEY).maybeSingle();
  const goal = Number(data?.valor?.receita_mensal);
  return Number.isFinite(goal) && goal > 0 ? goal : DEFAULT_MONTHLY_GOAL;
}

function filteredLeads(columns, { q, campanha } = {}, options) {
  let query = supabaseAdmin.from(LEADS).select(columns, options);
  const term = safeSearch(q);
  if (term) {
    const digits = term.replace(/\D/g, "");
    const filters = [`nome.ilike.%${term}%`, `clinica_nome.ilike.%${term}%`, `email.ilike.%${term}%`];
    if (digits.length >= 4) filters.push(`whatsapp.ilike.%${digits}%`);
    query = query.or(filters.join(","));
  }
  if (campanha) query = query.eq("utm_campaign", String(campanha).slice(0, 160));
  return query;
}

export async function loadLeadBoard(filters, perStage = 40) {
  const stages = await Promise.all(LEAD_STAGE_IDS.map(async (status) => {
    const result = unwrap(await filteredLeads(LEAD_FIELDS, filters, { count: "exact" }).eq("status", status)
      .order("created_at", { ascending: false }).limit(perStage));
    return [status, result];
  }));
  return Object.fromEntries(stages);
}

export async function loadLeadPage(filters, page = 1, pageSize = 50) {
  const start = (page - 1) * pageSize;
  let query = filteredLeads(LEAD_FIELDS, filters, { count: "exact" });
  if (LEAD_STAGE_IDS.includes(filters.status)) query = query.eq("status", filters.status);
  return unwrap(await query.order("created_at", { ascending: false }).range(start, start + pageSize - 1));
}

// O Supabase devolve no máximo 1.000 linhas por consulta: a exportação busca em partes.
export async function loadLeadsForExport(filters, max = 20000) {
  const rows = [];
  while (rows.length < max) {
    let query = filteredLeads(LEAD_FIELDS, filters);
    if (LEAD_STAGE_IDS.includes(filters.status)) query = query.eq("status", filters.status);
    const page = unwrap(await query.order("created_at", { ascending: false }).order("id").range(rows.length, rows.length + 999)) || [];
    rows.push(...page);
    if (page.length < 1000) break;
  }
  return rows;
}

export async function loadLeadCampaignNames() {
  const { data } = await supabaseAdmin.from(LEADS).select("utm_campaign").not("utm_campaign", "is", null).order("created_at", { ascending: false }).limit(1000);
  return [...new Set((data || []).map((row) => row.utm_campaign))].slice(0, 40);
}

export async function loadLead(id) {
  if (!/^[0-9a-f-]{36}$/i.test(String(id))) return null;
  const lead = unwrap(await supabaseAdmin.from(LEADS).select(LEAD_FIELDS).eq("id", id).maybeSingle());
  if (!lead) return null;
  const [history, clinic, visits] = await Promise.all([
    supabaseAdmin.from("clinica_marketing_lead_historico").select("id, tipo, descricao, autor, created_at").eq("lead_id", id).order("created_at", { ascending: false }).limit(200),
    lead.registered_clinica_id ? supabaseAdmin.from("clinicas").select(CLINIC_FIELDS).eq("id", lead.registered_clinica_id).maybeSingle() : { data: null },
    lead.session_id ? supabaseAdmin.from("clinica_marketing_eventos").select("event_name, pagina, created_at").eq("session_id", lead.session_id).order("created_at", { ascending: true }).limit(40) : { data: [] },
  ]);
  const health = clinic.data ? (await loadClinicHealth([clinic.data.id])).get(clinic.data.id) : null;
  return { lead, history: history.data || [], clinic: clinic.data, health, visits: visits.data || [] };
}

export async function loadClinicHealth(ids) {
  if (!ids.length) return new Map();
  const rows = unwrap(await supabaseAdmin.rpc("admin_clinic_health", { p_ids: ids })) || [];
  return new Map(rows.map((row) => [row.clinica_id, row]));
}

export async function loadClinicPage({ q, situacao, plano, page = 1, pageSize = 25 } = {}) {
  let query = supabaseAdmin.from("clinicas").select(CLINIC_FIELDS, { count: "exact" });
  const term = safeSearch(q);
  if (term) query = query.or(`nome.ilike.%${term}%,email.ilike.%${term}%,slug.ilike.%${term}%,cidade.ilike.%${term}%`);
  const now = new Date().toISOString();
  if (situacao === "teste") query = query.eq("status", "trial").eq("plan_entitlements_mode", "catalog_v1").gt("trial_ends_at", now);
  else if (situacao === "vencido") query = query.eq("status", "trial").eq("plan_entitlements_mode", "catalog_v1").or(`trial_ends_at.is.null,trial_ends_at.lte.${now}`);
  else if (situacao === "pagante") query = query.eq("status", "ativa").eq("assinatura_status", "ativa").eq("plan_entitlements_mode", "catalog_v1");
  else if (situacao === "atrasada") query = query.or("status.eq.inadimplente,assinatura_status.eq.atrasada");
  else if (situacao === "cancelada") query = query.or("status.eq.cancelada,assinatura_status.eq.cancelada");
  if (["starter", "growth", "premium", "ilimitado"].includes(plano)) query = query.eq("plano", plano);
  const start = (page - 1) * pageSize;
  const result = unwrap(await query.order(situacao === "teste" ? "trial_ends_at" : "created_at", { ascending: situacao === "teste" }).range(start, start + pageSize - 1));
  const health = await loadClinicHealth(result.rows.map((row) => row.id));
  return { count: result.count, rows: result.rows.map((row) => ({ ...row, health: health.get(row.id) || {} })) };
}

// Fila do dia: quem precisa de atenção agora, do mais urgente para o menos urgente.
export async function loadTodayQueue(limit = 6) {
  const now = new Date();
  const soon = new Date(now.getTime() + 3 * 86_400_000).toISOString();
  const iso = now.toISOString();
  const open = ["novo", "contatado", "qualificado", "teste"];
  const realTrial = (query) => query.eq("status", "trial").eq("plan_entitlements_mode", "catalog_v1");
  const [waiting, overdue, ending, late] = await Promise.all([
    supabaseAdmin.from(LEADS).select(LEAD_FIELDS, { count: "exact" }).eq("status", "novo").is("primeiro_contato_em", null).order("created_at", { ascending: false }).limit(limit),
    supabaseAdmin.from(LEADS).select(LEAD_FIELDS, { count: "exact" }).in("status", open).lte("proxima_acao_em", iso).order("proxima_acao_em", { ascending: true }).limit(limit),
    realTrial(supabaseAdmin.from("clinicas").select(CLINIC_FIELDS, { count: "exact" })).gt("trial_ends_at", iso).lte("trial_ends_at", soon).order("trial_ends_at", { ascending: true }).limit(limit),
    supabaseAdmin.from("clinicas").select(CLINIC_FIELDS, { count: "exact" }).or("status.eq.inadimplente,assinatura_status.eq.atrasada").order("proxima_cobranca_em", { ascending: true }).limit(limit),
  ]);
  return { waiting: unwrap(waiting), overdue: unwrap(overdue), ending: unwrap(ending), late: unwrap(late) };
}

export async function countWaitingLeads() {
  const { count, error } = await supabaseAdmin.from(LEADS).select("id", { count: "exact", head: true }).eq("status", "novo").is("primeiro_contato_em", null);
  return error ? 0 : count || 0;
}

export async function loadTrackingHealth() {
  const since = new Date(Date.now() - 7 * 86_400_000).toISOString();
  const count = async (build) => {
    const { count: total, error } = await build(supabaseAdmin.from("meta_conversion_events").select("id", { count: "exact", head: true }).gte("created_at", since));
    return error ? null : total || 0;
  };
  const [sent, waiting, failed] = await Promise.all([
    count((query) => query.eq("status", "sent")),
    count((query) => query.in("status", ["pending", "processing", "retry"])),
    count((query) => query.eq("status", "dead")),
  ]);
  return {
    sent, waiting, failed,
    pixel: Boolean(process.env.NEXT_PUBLIC_META_PIXEL_ID),
    server: Boolean(process.env.META_CAPI_ACCESS_TOKEN && (process.env.META_CAPI_DATASET_ID || process.env.NEXT_PUBLIC_META_PIXEL_ID)),
    testMode: Boolean(String(process.env.META_CAPI_TEST_EVENT_CODE || "").trim()),
  };
}
