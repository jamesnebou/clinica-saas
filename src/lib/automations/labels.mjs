import { ACTION_REGISTRY } from "./registry/actions.mjs";
import { EVENT_REGISTRY } from "./registry/events.mjs";

export const RUN_STATUS_LABELS = Object.freeze({
  queued: "Na fila",
  running: "Em execução",
  waiting: "Aguardando",
  completed: "Concluída",
  failed: "Com falha",
  cancelled: "Cancelada",
  skipped: "Ignorada",
});

export const ENTITY_LABELS = Object.freeze({
  crm_opportunity: "Oportunidade",
  booking: "Agendamento",
  finance_receivable: "Recebível",
});

const STEP_STATUS_LABELS = { ...RUN_STATUS_LABELS, pending: "Pendente", blocked: "Bloqueada", unavailable: "Indisponível" };
const STEP_TYPE_LABELS = { trigger: "Evento recebido", action: "Ação", wait: "Espera", condition: "Condição", branch: "Condição com senão" };
const RISK_LABELS = { LOW: "baixo", MEDIUM: "médio", HIGH: "alto" };
const OPTION_LABELS = {
  follow_up: "Follow-up", tarefa: "Tarefa", ligacao: "Ligação", whatsapp: "WhatsApp", email: "E-mail", interno: "Aviso interno",
  agendado: "Agendado", confirmado: "Confirmado", concluido: "Concluído", faltou: "Faltou", cancelado: "Cancelado",
  booking_created: "Agendamento criado", booking_payment_pending: "Pagamento pendente", payment_confirmed: "Pagamento confirmado",
  payment_expiring: "Pagamento perto de expirar", payment_expired: "Pagamento expirado", appointment_reminder_24h: "Lembrete 24 horas antes",
  appointment_reminder_3h: "Lembrete 3 horas antes", booking_cancelled: "Agendamento cancelado", booking_rescheduled: "Agendamento reagendado",
};

export const automationEventLabel = (type) => EVENT_REGISTRY[type]?.label || type || "Evento não informado";
export const runStatusLabel = (status) => RUN_STATUS_LABELS[status] || status;
export const stepStatusLabel = (status) => STEP_STATUS_LABELS[status] || status;
export const entityLabel = (type) => ENTITY_LABELS[type] || type || "Sem registro vinculado";
export const riskLabel = (risk) => RISK_LABELS[risk] || risk;
export const actionOptionLabel = (option) => OPTION_LABELS[option] || option;

export function stepLabel(step) {
  if (step?.step_type === "trigger") return STEP_TYPE_LABELS.trigger;
  return ACTION_REGISTRY[step?.action_type]?.label || STEP_TYPE_LABELS[step?.step_type] || step?.action_type || step?.step_type;
}
