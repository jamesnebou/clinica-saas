// Mesma ordem usada pelo banco ao liquidar um recebimento (finance_liquidar_recebivel).
export function commissionRuleFor(rules = [], { professionalId, procedureId = null, date = "" } = {}) {
  const day = String(date || "").slice(0, 10);
  return (rules || [])
    .filter((rule) => rule.ativa !== false
      && (!rule.profissional_id || rule.profissional_id === professionalId)
      && (!rule.procedimento_id || rule.procedimento_id === procedureId)
      && (!day || !rule.vigencia_inicio || rule.vigencia_inicio <= day)
      && (!day || !rule.vigencia_fim || rule.vigencia_fim >= day))
    .sort((left, right) => Number(Boolean(right.profissional_id)) - Number(Boolean(left.profissional_id))
      || Number(Boolean(right.procedimento_id)) - Number(Boolean(left.procedimento_id))
      || Number(right.prioridade || 0) - Number(left.prioridade || 0))[0] || null;
}

export function commissionAmount(paid, rule, defaultPercent = 0) {
  const value = Math.max(0, Number(paid || 0));
  if (!value) return 0;
  if (rule?.tipo === "fixo") return Math.min(value, Number(rule.valor_fixo || 0));
  const percent = rule ? Number(rule.percentual || 0) : Number(defaultPercent || 0);
  return Math.round(value * percent) / 100;
}
