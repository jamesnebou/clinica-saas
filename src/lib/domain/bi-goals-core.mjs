const GOALS = {
  receita: { label: "Receita recebida", unit: "money" },
  atendimentos: { label: "Atendimentos", unit: "number" },
  conversao: { label: "Conversão", unit: "percent" },
  ticket_medio: { label: "Ticket médio", unit: "money" },
  ocupacao: { label: "Ocupação", unit: "percent" },
  no_show: { label: "No-show máximo", unit: "percent" },
};
// Nomes usados antes de os tipos serem padronizados.
const ALIASES = { faturamento: "receita", agendamentos: "atendimentos" };

export function goalType(tipo) {
  return ALIASES[tipo] || tipo;
}

export function goalDefinition(tipo) {
  return GOALS[goalType(tipo)] || { label: String(tipo || "Meta").replaceAll("_", " "), unit: "number" };
}

// Metas com as mesmas datas e o mesmo profissional dividem uma única consulta.
export function groupGoals(goals = []) {
  const groups = new Map();
  for (const goal of goals) {
    const key = [goal.periodo_inicio, goal.periodo_fim, goal.profissional_id || ""].join("|");
    if (!groups.has(key)) groups.set(key, { inicio: goal.periodo_inicio, fim: goal.periodo_fim, profissionalId: goal.profissional_id || null, goals: [] });
    groups.get(key).goals.push(goal);
  }
  return [...groups.values()];
}

// No-show é um teto: chegar perto do valor é ruim, então o resultado é "dentro" ou "acima" do limite.
export function goalResult(tipo, value, target) {
  if (value === null || value === undefined || !Number.isFinite(Number(value))) return { state: "unavailable", percentage: null, bar: 0 };
  const current = Number(value);
  const goal = Number(target) || 0;
  const percentage = goal > 0 ? (current / goal) * 100 : null;
  if (goalType(tipo) === "no_show") {
    const above = current > goal;
    return { state: above ? "above_limit" : "within_limit", percentage, bar: above ? 100 : Math.max(0, percentage || 0) };
  }
  return { state: goal > 0 && current >= goal ? "reached" : "in_progress", percentage: percentage ?? 0, bar: Math.max(0, Math.min(100, percentage || 0)) };
}
