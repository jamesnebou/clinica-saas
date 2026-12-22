import { validateSummaryDays } from "./clinic-summary-core.mjs";
import { buildClinicSummaryModelPayload } from "./summary-generation.mjs";

export function confirmedSummaryFacts(snapshot) {
  const data = buildClinicSummaryModelPayload(snapshot);
  const facts = [
    { evidenceId: "agenda.total", label: "Agendamentos", value: data.agenda.total, kind: "count" },
    { evidenceId: "agenda.completed", label: "Concluídos", value: data.agenda.completed, kind: "count" },
    { evidenceId: "agenda.noShows", label: "Faltas", value: data.agenda.noShows, kind: "count" },
    { evidenceId: "agenda.canceled", label: "Cancelamentos", value: data.agenda.canceled, kind: "count" },
    { evidenceId: "finance.realizedEntries", label: "Entradas realizadas", value: data.finance.realizedEntries, kind: "currency" },
    { evidenceId: "finance.realizedExits", label: "Saídas realizadas", value: data.finance.realizedExits, kind: "currency" },
    { evidenceId: "customers.total", label: "Clientes", value: data.customers.total, kind: "count" },
    { evidenceId: "customers.newInPeriod", label: "Novos no período", value: data.customers.newInPeriod, kind: "count" },
  ];
  if (data.trends.appointmentsPercent !== null) facts.push({ evidenceId: "trends.appointmentsPercent", label: "Variação de agendamentos", value: data.trends.appointmentsPercent, kind: "percent" });
  if (data.trends.receivedPercent !== null) facts.push({ evidenceId: "trends.receivedPercent", label: "Variação de entradas", value: data.trends.receivedPercent, kind: "percent" });
  return facts;
}

export async function runClinicSummary({ days, clinic, user, limiter, snapshot, generate, model }) {
  validateSummaryDays(days);
  if (!clinic?.id || !user?.id) throw new Error("AI_FORBIDDEN");
  if (!model) throw new Error("AI_NOT_CONFIGURED");
  const limit = await limiter(clinic.id);
  if (!limit?.allowed || limit.unavailable) throw new Error(limit?.limited ? "AI_RATE_LIMITED" : "AI_UNAVAILABLE");
  const data = await snapshot(clinic, days);
  const facts = confirmedSummaryFacts(data);
  let analysis;
  let notice = null;
  try {
    analysis = await generate(data, model);
  } catch {
    analysis = { title: "Resumo de gestão", executiveSummary: "A interpretação adicional está indisponível. Consulte os indicadores confirmados abaixo.",
      highlights: [], alerts: [], opportunities: [], recommendedActions: [] };
    notice = "A interpretação adicional não pôde ser exibida com segurança.";
  }
  return { analysis, facts, notice, period: data.period, generatedAt: new Date().toISOString(),
    sources: ["Agenda", "Financeiro", "Clientes", ...(data.procedures?.length ? ["Procedimentos"] : [])] };
}
