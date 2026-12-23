import { buildDeterministicInsights } from "@/lib/domain/bi-core.mjs";
import { buildCrmFunnel, crmOutcome } from "@/lib/domain/bi-crm-core.mjs";
import { goalType, groupGoals } from "@/lib/domain/bi-goals-core.mjs";
import { buildBIRpcParams } from "@/lib/domain/bi-query-core.mjs";
import { appointmentFilterScope, removeExternalPayments, scopeAppointmentRevenue, timelineTotals } from "@/lib/domain/bi-revenue-core.mjs";
import { resolveBIPeriod } from "@/lib/bi/periods";
import { getWorkingPeriods, inactiveDateFor, weekdayFromDateKey } from "@/lib/clinic/schedule";

const PAGE_SIZE = 1000;
const GOAL_CONCURRENCY = 4;

// O Supabase devolve no máximo 1.000 linhas por consulta; buildQuery precisa ordenar por uma coluna única.
async function fetchAll(buildQuery) {
  const rows = [];
  for (let offset = 0; ; offset += PAGE_SIZE) {
    const { data, error } = await buildQuery().range(offset, offset + PAGE_SIZE - 1);
    if (error) return { data: null, error };
    rows.push(...(data || []));
    if ((data || []).length < PAGE_SIZE) return { data: rows, error: null };
  }
}

function addDays(dateKey, amount) {
  const date = new Date(`${dateKey}T12:00:00Z`);
  date.setUTCDate(date.getUTCDate() + amount);
  return date.toISOString().slice(0, 10);
}

function availableMinutes(schedule, startKey, endKey, timeZone) {
  let total = 0;
  for (let key = startKey; key <= endKey; key = addDays(key, 1)) {
    if (inactiveDateFor(schedule, key, timeZone)) continue;
    for (const period of getWorkingPeriods(schedule, weekdayFromDateKey(key))) {
      total += Math.max(0, period.end - period.start);
    }
  }
  return total;
}

function withDerivedMetrics(data, clinic, period) {
  const schedule = clinic?.metadata?.horario_funcionamento || {};
  const currentAvailable = availableMinutes(schedule, period.current.startKey, period.current.endKey, period.timeZone);
  const previousAvailable = availableMinutes(schedule, period.previous.startKey, period.previous.endKey, period.timeZone);
  const current = data?.atual || {};
  const previous = data?.anterior || {};

  data.atual = {
    ...current,
    minutos_disponiveis: currentAvailable,
    taxa_ocupacao: currentAvailable > 0 ? Math.min(100, (Number(current.minutos_ocupados || 0) / currentAvailable) * 100) : null,
  };
  data.anterior = {
    ...previous,
    minutos_disponiveis: previousAvailable,
    taxa_ocupacao: previousAvailable > 0 ? Math.min(100, (Number(previous.minutos_ocupados || 0) / previousAvailable) * 100) : null,
  };
  data.insights = buildDeterministicInsights(data.atual, data.anterior);
  return data;
}

function crmStageMatchesFilter(item, stageMap, filter) {
  if (!filter) return true;
  const outcome = crmOutcome(item, stageMap);
  if (filter === "convertido") return outcome === "won";
  if (filter === "perdido") return outcome === "lost";
  const stage = stageMap.get(item.stage_id);
  if (filter === "avaliacao_marcada") return stage ? stage.semantic_key === "evaluation_scheduled" : item.status === filter;
  if (filter === "em_negociacao") return stage ? stage.semantic_key === "negotiation" : item.status === filter;
  return outcome === "open";
}

function scopeCrm(rows, stageMap, filters) {
  return rows.filter((item) => crmStageMatchesFilter(item, stageMap, filters.crmStatus)
    && (!filters.origem || item.origem === filters.origem || item.source === filters.origem));
}

function summarizeCrm2(scoped, stageMap) {
  const won = scoped.filter((item) => crmOutcome(item, stageMap) === "won");
  const lost = scoped.filter((item) => crmOutcome(item, stageMap) === "lost");
  const open = scoped.filter((item) => crmOutcome(item, stageMap) === "open");
  const closed = won.length + lost.length;
  const openValue = open.reduce((sum, item) => sum + Number(item.valor_estimado || 0), 0);
  return {
    leads: scoped.length,
    convertidos: won.length,
    pipeline: openValue,
    oportunidades: scoped.length,
    oportunidades_abertas: open.length,
    oportunidades_ganhas: won.length,
    oportunidades_perdidas: lost.length,
    valor_pipeline: openValue,
    valor_ganho: won.reduce((sum, item) => sum + Number(item.valor_fechado ?? item.valor_estimado ?? 0), 0),
    taxa_conversao: closed ? (won.length / closed) * 100 : 0,
  };
}

function crmOpportunities(supabase, clinicId, range, filters) {
  return fetchAll(() => {
    let query = supabase.from("crm_oportunidades")
      .select("id,stage_id,status,valor_estimado,valor_fechado,origem,source,medium,created_at")
      .eq("clinica_id", clinicId)
      .gte("created_at", range.start.toISOString())
      .lt("created_at", range.end.toISOString())
      .order("id");
    if (filters.canal) query = query.eq("medium", filters.canal);
    return query;
  });
}

function crmStages(supabase, clinicId) {
  return supabase.from("crm_pipeline_stages").select("id,pipeline_id,ordem,tipo,semantic_key").eq("clinica_id", clinicId);
}

// Etapa em que cada oportunidade perdida estava antes da perda.
async function lostFromStages(supabase, clinicId, since, stageMap) {
  const { data, error } = await fetchAll(() => supabase.from("crm_opportunity_events").select("id,opportunity_id,data,occurred_at")
    .eq("clinica_id", clinicId).eq("event_type", "opportunity_lost").gte("occurred_at", since.toISOString())
    .order("occurred_at").order("id"));
  if (error) console.error("bi_lost_stages_failed", { clinicId, code: error.code || "unknown" });
  const result = new Map();
  for (const event of data || []) {
    const from = event.data?.from_stage_id;
    if (from && stageMap.get(from)?.tipo !== "lost") result.set(event.opportunity_id, from);
  }
  return result;
}

// Recebimentos sem atendimento, que bi_resumo_clinica soma mesmo com filtro de profissional ou procedimento.
function externalPayments(supabase, clinicId, range, paymentMethod) {
  const start = range.start.toISOString();
  const end = range.end.toISOString();
  return fetchAll(() => {
    let query = supabase.from("pagamentos_clinica").select("id,valor_pago,forma_pagamento")
      .eq("clinica_id", clinicId).is("agendamento_id", null).eq("status", "pago")
      .or(`and(data_pagamento.gte."${start}",data_pagamento.lt."${end}"),and(data_pagamento.is.null,created_at.gte."${start}",created_at.lt."${end}")`)
      .order("id");
    if (paymentMethod) query = query.eq("forma_pagamento", paymentMethod);
    return query;
  });
}

const receivedTotal = (payments) => (payments || []).reduce((sum, item) => sum + Number(item.valor_pago || 0), 0);

function applyFinance(summary, finance) {
  if (finance.error || !finance.data) return summary || {};
  return { ...(summary || {}), recebido: Number(finance.data.receber?.recebido || 0),
    pendente: Number(finance.data.receber?.aberto || 0), financeiro: finance.data };
}

export async function getBIData({ supabase, clinic, period, filters = {} }) {
  const scope = appointmentFilterScope(filters);
  // O resumo do Financeiro é da clínica inteira: com filtro de atendimento ele não serve.
  const revenueQueries = scope === "none"
    ? [
      supabase.rpc("finance_resumo_clinica", { p_clinica_id: clinic.id, p_inicio: period.current.startKey, p_fim: period.current.endKey }),
      supabase.rpc("finance_resumo_clinica", { p_clinica_id: clinic.id, p_inicio: period.previous.startKey, p_fim: period.previous.endKey }),
    ]
    : [
      externalPayments(supabase, clinic.id, period.current, filters.formaPagamento),
      externalPayments(supabase, clinic.id, period.previous, filters.formaPagamento),
    ];
  const [biResult, revenueCurrent, revenuePrevious, stagesResult, crmCurrent, crmPrevious] = await Promise.all([
    supabase.rpc("bi_resumo_clinica", buildBIRpcParams({ clinicId: clinic.id, period, filters })),
    ...revenueQueries,
    crmStages(supabase, clinic.id),
    crmOpportunities(supabase, clinic.id, period.current, filters),
    crmOpportunities(supabase, clinic.id, period.previous, filters),
  ]);

  const { data, error } = biResult;

  if (error) return { data: null, error };
  const mergedData = data || {};
  if (scope === "none") {
    mergedData.atual = applyFinance(mergedData.atual, revenueCurrent);
    mergedData.anterior = applyFinance(mergedData.anterior, revenuePrevious);
  } else {
    const paymentError = revenueCurrent.error || revenuePrevious.error;
    if (paymentError) return { data: null, error: paymentError };
    mergedData.atual = scopeAppointmentRevenue(mergedData.atual, receivedTotal(revenueCurrent.data), scope);
    mergedData.anterior = scopeAppointmentRevenue(mergedData.anterior, receivedTotal(revenuePrevious.data), scope);
    if (scope === "appointments") mergedData.receita_forma_pagamento = removeExternalPayments(mergedData.receita_forma_pagamento, revenueCurrent.data);
  }
  if (!stagesResult.error && !crmCurrent.error && !crmPrevious.error) {
    const stages = stagesResult.data || [];
    const stageMap = new Map(stages.map((stage) => [stage.id, stage]));
    const scopedCurrent = scopeCrm(crmCurrent.data, stageMap, filters);
    const currentCrm = summarizeCrm2(scopedCurrent, stageMap);
    const previousCrm = summarizeCrm2(scopeCrm(crmPrevious.data, stageMap, filters), stageMap);
    mergedData.atual = { ...(mergedData.atual || {}), ...currentCrm, crm2: currentCrm };
    mergedData.anterior = { ...(mergedData.anterior || {}), ...previousCrm, crm2: previousCrm };
    const lostFrom = currentCrm.oportunidades_perdidas ? await lostFromStages(supabase, clinic.id, period.current.start, stageMap) : new Map();
    mergedData.funil_crm = buildCrmFunnel(scopedCurrent, stages, lostFrom);
  }
  return { data: withDerivedMetrics(mergedData, clinic, period), error: null };
}

async function goalGroupValues({ supabase, clinic, group }) {
  const period = resolveBIPeriod({ preset: "custom", customStart: group.inicio, customEnd: group.fim, clinic });
  const types = new Set(group.goals.map((goal) => goalType(goal.tipo)));
  const needsSummary = ["receita", "atendimentos", "ticket_medio", "ocupacao", "no_show"].some((type) => types.has(type));
  const [summary, finance, stages, opportunities] = await Promise.all([
    needsSummary ? supabase.rpc("bi_resumo_clinica", buildBIRpcParams({ clinicId: clinic.id, period, filters: { profissional: group.profissionalId } })) : null,
    types.has("receita") && !group.profissionalId ? supabase.rpc("finance_resumo_clinica", { p_clinica_id: clinic.id, p_inicio: group.inicio, p_fim: group.fim }) : null,
    types.has("conversao") ? crmStages(supabase, clinic.id) : null,
    types.has("conversao") ? crmOpportunities(supabase, clinic.id, period.current, {}) : null,
  ]);
  const values = {};
  if (summary && !summary.error) {
    const current = summary.data?.atual || {};
    const appointments = Number(current.atendimentos || 0);
    const fromAppointments = timelineTotals(summary.data?.timeline).recebido;
    const available = availableMinutes(clinic?.metadata?.horario_funcionamento || {}, period.current.startKey, period.current.endKey, period.timeZone);
    values.atendimentos = appointments;
    values.no_show = Number(current.taxa_no_show || 0);
    values.ocupacao = available > 0 ? Math.min(100, (Number(current.minutos_ocupados || 0) / available) * 100) : null;
    values.receita = group.profissionalId ? fromAppointments : finance ? applyFinance(current, finance).recebido : Number(current.recebido || 0);
    values.ticket_medio = group.profissionalId ? (appointments > 0 ? fromAppointments / appointments : 0) : Number(current.ticket_medio || 0);
  }
  if (stages && opportunities && !stages.error && !opportunities.error) {
    values.conversao = summarizeCrm2(opportunities.data, new Map((stages.data || []).map((stage) => [stage.id, stage]))).taxa_conversao;
  }
  const failure = summary?.error || stages?.error || opportunities?.error;
  if (failure) console.error("bi_goal_progress_failed", { clinicId: clinic.id, code: failure.code || "unknown" });
  return group.goals.map((goal) => ({ ...goal, valor_atual: values[goalType(goal.tipo)] ?? null }));
}

// Cada meta é medida nas próprias datas e no próprio profissional, sem depender dos filtros da tela.
export async function getBIGoalsProgress({ supabase, clinic, goals = [] }) {
  const groups = groupGoals(goals);
  const measured = new Map();
  for (let index = 0; index < groups.length; index += GOAL_CONCURRENCY) {
    const results = await Promise.all(groups.slice(index, index + GOAL_CONCURRENCY).map((group) => goalGroupValues({ supabase, clinic, group })));
    for (const goal of results.flat()) measured.set(goal.id, goal);
  }
  return goals.map((goal) => measured.get(goal.id) || goal);
}

export async function getBIFilterOptions({ supabase, clinicId }) {
  const [professionals, procedures, segments, opportunities] = await Promise.all([
    supabase.from("profissionais").select("id, nome").eq("clinica_id", clinicId).eq("ativo", true).order("nome").limit(500),
    supabase.from("procedimentos").select("id, nome, categoria").eq("clinica_id", clinicId).eq("ativo", true).order("nome").limit(500),
    supabase.from("clinica_segmentos").select("principal, segmentos(slug, nome)").eq("clinica_id", clinicId).order("principal", { ascending: false }),
    supabase.from("crm_oportunidades").select("origem, source, medium").eq("clinica_id", clinicId).order("created_at", { ascending: false }).limit(1000),
  ]);
  const procedureRows = procedures.data || [];
  return {
    professionals: professionals.data || [],
    procedures: procedureRows,
    categories: [...new Set(procedureRows.map((item) => item.categoria).filter(Boolean))].sort((a, b) => a.localeCompare(b, "pt-BR")),
    segments: segments.data || [],
    origins: [...new Set((opportunities.data || []).flatMap((item) => [item.source, item.origem]).filter(Boolean))].sort((a, b) => a.localeCompare(b, "pt-BR")),
    channels: [...new Set((opportunities.data || []).map((item) => item.medium).filter(Boolean))].sort((a, b) => a.localeCompare(b, "pt-BR")),
  };
}

export async function getWhatsAppBI({ supabase, clinicId, period }) {
  const [messagesResult, clicksResult] = await Promise.all([
    supabase.from("whatsapp_messages").select("status,direction").eq("clinica_id", clinicId).gte("created_at", period.current.start.toISOString()).lt("created_at", period.current.end.toISOString()).limit(10000),
    supabase.from("eventos_analiticos").select("id", { count: "exact", head: true }).eq("clinica_id", clinicId).eq("event_name", "payment_link_clicked").gte("occurred_at", period.current.start.toISOString()).lt("occurred_at", period.current.end.toISOString()),
  ]);
  if (messagesResult.error && !["42P01", "PGRST205"].includes(messagesResult.error.code)) return { data: null, error: messagesResult.error };
  const messages = messagesResult.data || [];
  const outbound = messages.filter((item) => item.direction === "outbound");
  const count = (status) => outbound.filter((item) => item.status === status).length;
  return {
    data: {
      enviadas: outbound.length,
      entregues: count("delivered") + count("read"),
      lidas: count("read"),
      falhas: count("failed"),
      recebidas: messages.filter((item) => item.direction === "inbound").length,
      cliques_pagamento: clicksResult.count || 0,
    },
    error: null,
  };
}

export function serializeBIExport(data) {
  return {
    resumo: [
      ["Métrica", "Período atual", "Período anterior"],
      ["Receita prevista", data.atual?.previsto || 0, data.anterior?.previsto || 0],
      ["Receita recebida", data.atual?.recebido || 0, data.anterior?.recebido || 0],
      ["Pendente", data.atual?.pendente || 0, data.anterior?.pendente || 0],
      ["Atendimentos", data.atual?.atendimentos || 0, data.anterior?.atendimentos || 0],
      ["No-show (%)", data.atual?.taxa_no_show || 0, data.anterior?.taxa_no_show || 0],
      ["Conversão CRM (%)", data.atual?.taxa_conversao || 0, data.anterior?.taxa_conversao || 0],
    ],
    profissionais: [["Profissional", "Atendimentos", "Previsto", "Recebido", "Repasse"], ...(data.profissionais || []).map((item) => [item.nome, item.atendimentos, item.previsto, item.recebido, item.repasse])],
    procedimentos: [["Procedimento", "Quantidade", "Clientes únicos", "Previsto", "Recebido"], ...(data.procedimentos || []).map((item) => [item.nome, item.quantidade, item.clientes_unicos, item.previsto, item.recebido])],
  };
}
