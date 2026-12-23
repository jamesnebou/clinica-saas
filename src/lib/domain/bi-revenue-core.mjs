function amount(value) {
  const number = Number(value || 0);
  return Number.isFinite(number) ? number : 0;
}
const cents = (value) => Math.round(value * 100) / 100;

// Filtros que recortam os atendimentos. Origem, canal e CRM recortam só as oportunidades.
const APPOINTMENT_FILTERS = ["profissional", "procedimento", "categoria", "status", "formaPagamento"];

export function appointmentFilterScope(filters = {}) {
  const active = APPOINTMENT_FILTERS.filter((key) => String(filters[key] || "").trim());
  if (!active.length) return "none";
  return active.length === 1 && active[0] === "formaPagamento" ? "payment" : "appointments";
}

export function timelineTotals(timeline = []) {
  return {
    previsto: cents(timeline.reduce((sum, item) => sum + amount(item.previsto), 0)),
    recebido: cents(timeline.reduce((sum, item) => sum + amount(item.recebido), 0)),
  };
}

// O resumo do banco soma também pagamentos sem atendimento (pedidos, pacotes). Eles não têm
// profissional nem procedimento, então saem da conta quando o filtro recorta atendimentos.
// No filtro só por forma de pagamento eles continuam valendo em "recebido".
export function scopeAppointmentRevenue(summary = {}, externalReceived = 0, scope = "appointments") {
  const fromAppointments = cents(Math.max(0, amount(summary.recebido) - amount(externalReceived)));
  const recebido = scope === "payment" ? amount(summary.recebido) : fromAppointments;
  const atendimentos = amount(summary.atendimentos);
  return {
    ...summary,
    recebido,
    pendente: cents(Math.max(0, amount(summary.previsto) - fromAppointments)),
    ticket_medio: atendimentos > 0 ? recebido / atendimentos : 0,
  };
}

export function removeExternalPayments(rows = [], externalPayments = []) {
  const byMethod = new Map();
  for (const payment of externalPayments) {
    if (amount(payment.valor_pago) <= 0) continue;
    const key = payment.forma_pagamento || "não informada";
    const current = byMethod.get(key) || { recebido: 0, registros: 0 };
    current.recebido += amount(payment.valor_pago);
    current.registros += 1;
    byMethod.set(key, current);
  }
  return rows.map((row) => {
    const external = byMethod.get(row.forma);
    if (!external) return row;
    return { ...row, recebido: cents(amount(row.recebido) - external.recebido), registros: amount(row.registros) - external.registros };
  }).filter((row) => row.recebido > 0).sort((a, b) => b.recebido - a.recebido);
}
