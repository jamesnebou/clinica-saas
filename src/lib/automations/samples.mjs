import { getEventDefinition } from "./registry/events.mjs";

// Só os campos que as condições podem consultar: observações e dados clínicos não saem do servidor.
export const SAMPLE_SOURCES = Object.freeze({
  crm_opportunity: { table: "crm_oportunidades", key: "opportunity", columns: "id,nome,titulo,stage_id,responsavel_id,valor_estimado,valor_fechado,temperatura,score,status,first_response_at,lost_reason_id,created_at", order: "created_at" },
  booking: { table: "agendamentos", key: "booking", columns: "id,status,inicio,pagamento_status,valor,profissional_id,cliente_id,procedimento_id", order: "inicio" },
  finance_receivable: { table: "finance_recebiveis", key: "receivable", columns: "id,descricao,status,vencimento,valor_total,valor_recebido,cliente_id,agendamento_id,created_at", order: "created_at" },
});

export function sampleSourceFor(triggerType) {
  return SAMPLE_SOURCES[getEventDefinition(triggerType)?.entity] || null;
}

export function buildSampleContext(triggerType, row = null, payload = {}) {
  const context = { event: { type: triggerType, payload: row ? payload : {} }, opportunity: {}, booking: {}, receivable: {} };
  const source = sampleSourceFor(triggerType);
  if (source && row) context[source.key] = row;
  return context;
}
