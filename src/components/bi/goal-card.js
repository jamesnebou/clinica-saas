import { goalDefinition, goalResult, goalType } from "@/lib/domain/bi-goals-core.mjs";

const TONES = {
  in_progress: { bar: "bg-[var(--clinic-primary)]", text: "text-neutral-500" },
  reached: { bar: "bg-emerald-600", text: "text-emerald-700" },
  within_limit: { bar: "bg-emerald-600", text: "text-emerald-700" },
  above_limit: { bar: "bg-rose-600", text: "text-rose-700" },
  unavailable: { bar: "bg-neutral-300", text: "text-neutral-500" },
};

function format(value, unit) {
  const number = Number(value || 0);
  if (unit === "money") return number.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
  const text = number.toLocaleString("pt-BR", { maximumFractionDigits: 1 });
  return unit === "percent" ? `${text}%` : text;
}

function date(key) { return key.split("-").reverse().join("/"); }

function resultText(goal, result) {
  if (result.state === "unavailable") return goalType(goal.tipo) === "ocupacao" ? "Não calculada: confira o horário de funcionamento" : "Não foi possível calcular agora";
  if (result.state === "within_limit") return "Dentro do limite";
  if (result.state === "above_limit") return "Acima do limite";
  const percentage = `${result.percentage.toLocaleString("pt-BR", { maximumFractionDigits: 1 })}%`;
  return result.state === "reached" ? `Meta atingida · ${percentage} do objetivo` : `${percentage} atingido`;
}

export function GoalCard({ goal, professionalName, action }) {
  const definition = goalDefinition(goal.tipo);
  const result = goalResult(goal.tipo, goal.valor_atual, goal.valor_meta);
  const tone = TONES[result.state];
  const isLimit = goalType(goal.tipo) === "no_show";
  // O CRM não liga a oportunidade a um profissional da agenda, então a conversão é sempre da clínica.
  const clinicOnly = goalType(goal.tipo) === "conversao" && goal.profissional_id;
  return (
    <div className="rounded-lg border border-neutral-200 bg-white p-4">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="font-black">{definition.label}</p>
          <p className="mt-1 text-xs text-neutral-500">{goal.profissional_id ? professionalName || "Profissional inativo" : "Meta geral"} · {date(goal.periodo_inicio)} a {date(goal.periodo_fim)}</p>
        </div>
        {action}
      </div>
      <p className="mt-4 text-sm text-neutral-600"><strong className="text-lg font-black text-neutral-950">{result.state === "unavailable" ? "–" : format(goal.valor_atual, definition.unit)}</strong> {isLimit ? "de no máximo" : "de"} {format(goal.valor_meta, definition.unit)}</p>
      <div className="mt-2 h-2 overflow-hidden rounded-full bg-neutral-100"><div className={`h-full rounded-full ${tone.bar}`} style={{ width: `${result.bar}%` }} /></div>
      <p className={`mt-2 text-xs font-semibold ${tone.text}`}>{resultText(goal, result)}</p>
      {clinicOnly ? <p className="mt-1 text-xs text-neutral-500">A conversão considera a clínica inteira, pois o CRM não separa por profissional.</p> : null}
    </div>
  );
}
