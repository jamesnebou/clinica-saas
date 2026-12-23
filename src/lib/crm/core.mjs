export const CRM_TEMPERATURES = [
  { value: "frio", label: "Frio" },
  { value: "morno", label: "Morno" },
  { value: "quente", label: "Quente" },
];

export const CRM_ACTIVITY_TYPES = [
  ["ligacao", "Ligação"], ["whatsapp", "WhatsApp"], ["email", "E-mail"],
  ["reuniao", "Reunião"], ["avaliacao", "Avaliação"], ["follow_up", "Follow-up"],
  ["tarefa", "Tarefa"], ["nota", "Nota"], ["outro", "Outro"],
];

const CRM_ACTIVITY_TYPE_LABELS = new Map(CRM_ACTIVITY_TYPES);
const CRM_EVENT_LABELS = {
  created: "Oportunidade criada",
  opportunity_created: "Oportunidade criada",
  opportunity_updated: "Dados da oportunidade atualizados",
  opportunity_won: "Oportunidade ganha",
  opportunity_lost: "Oportunidade perdida",
  stage_changed: "Etapa alterada",
  activity_created: "Atividade criada",
  activity_completed: "Atividade concluída",
  legacy_backfilled: "Oportunidade importada do CRM anterior",
};
const APPOINTMENT_STATUS_LABELS = {
  agendado: "Agendado",
  confirmado: "Confirmado",
  em_atendimento: "Em atendimento",
  concluido: "Concluído",
  faltou: "Faltou",
  cancelado: "Cancelado",
};

function readableCode(value) {
  const words = String(value || "").replaceAll("_", " ").trim();
  return words ? words[0].toLocaleUpperCase("pt-BR") + words.slice(1) : "-";
}

export function crmActivityTypeLabel(type) {
  return CRM_ACTIVITY_TYPE_LABELS.get(type) || readableCode(type);
}

export function crmEventLabel(type) {
  return CRM_EVENT_LABELS[type] || readableCode(type);
}

export function crmAppointmentStatusLabel(status) {
  return APPOINTMENT_STATUS_LABELS[status] || readableCode(status);
}

export const CRM_ORIGINS = [
  ["site", "Site"], ["whatsapp", "WhatsApp"], ["instagram", "Instagram"],
  ["google", "Google"], ["trafego_pago", "Tráfego pago"], ["indicacao", "Indicação"], ["outro", "Outro"],
];

export function normalizeCrmPhone(value) {
  const digits = String(value || "").replace(/\D/g, "");
  if (!digits) return "";
  return digits.startsWith("55") ? digits : `55${digits}`;
}

export function normalizeCrmEmail(value) {
  return String(value || "").trim().toLowerCase();
}

export const CRM_CONTACT_REASONS = Object.freeze([
  "Quer agendar",
  "Pediu preço ou orçamento",
  "Tirar dúvidas sobre o procedimento",
  "Primeira avaliação",
  "Retorno ou manutenção",
  "Viu uma campanha ou promoção",
  "Remarcar ou cancelar",
  "Outro assunto",
]);

export function crmContactReason(opportunity) {
  return String(opportunity?.metadata?.motivo_contato || "").trim();
}

// Em Convertido, a conquista mais recente aparece primeiro; nas demais etapas vale a ordem definida pela equipe.
export function sortStageOpportunities(items = [], stage = null) {
  if (stage?.tipo !== "won") return items;
  const wonTime = (item) => Date.parse(item.won_at || item.updated_at || item.created_at || "") || 0;
  return [...items].sort((left, right) => wonTime(right) - wonTime(left));
}

export function opportunityProbability(opportunity, stage) {
  return Number(opportunity?.probabilidade_override ?? stage?.probabilidade ?? 0);
}

export function calculateCrmMetrics(opportunities = [], stages = [], activities = [], now = new Date()) {
  const stageMap = new Map(stages.map((stage) => [stage.id, stage]));
  const open = opportunities.filter((item) => stageMap.get(item.stage_id)?.tipo === "open");
  const won = opportunities.filter((item) => stageMap.get(item.stage_id)?.tipo === "won");
  const lost = opportunities.filter((item) => stageMap.get(item.stage_id)?.tipo === "lost");
  const closed = won.length + lost.length;
  return {
    openCount: open.length,
    pipelineValue: open.reduce((sum, item) => sum + Number(item.valor_estimado || 0), 0),
    weightedValue: open.reduce((sum, item) => sum + Number(item.valor_estimado || 0) * opportunityProbability(item, stageMap.get(item.stage_id)) / 100, 0),
    wonCount: won.length,
    lostCount: lost.length,
    conversionRate: closed ? (won.length / closed) * 100 : 0,
    averageTicket: won.length ? won.reduce((sum, item) => sum + Number(item.valor_fechado ?? item.valor_estimado ?? 0), 0) / won.length : 0,
    overdueActivities: activities.filter((item) => item.status === "pending" && item.due_at && new Date(item.due_at) < now).length,
    withoutNextActivity: open.filter((item) => !item.next_activity_at).length,
  };
}

export function legacyStatusForStage(stage) {
  if (stage?.tipo === "won") return "convertido";
  if (stage?.tipo === "lost") return "perdido";
  if (stage?.semantic_key === "evaluation_scheduled") return "avaliacao_marcada";
  if (stage?.semantic_key === "negotiation") return "em_negociacao";
  return "lead";
}
