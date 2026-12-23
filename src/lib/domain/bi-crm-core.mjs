const FUNNEL = [
  ["lead", "Lead"],
  ["avaliacao_marcada", "Avaliação marcada"],
  ["em_negociacao", "Em negociação"],
  ["convertido", "Convertido"],
];
const RANK_BY_STATUS = { lead: 1, avaliacao_marcada: 2, em_negociacao: 3, convertido: 4 };
const RANK_BY_SEMANTIC_KEY = { new: 1, contacted: 1, qualified: 1, evaluation_scheduled: 2, negotiation: 3 };

function amount(value) {
  const number = Number(value || 0);
  return Number.isFinite(number) ? number : 0;
}

// Mesma regra de crm_move_opportunity: a etapa define a situação da oportunidade.
export function crmStatusForStage(stage) {
  if (stage?.tipo === "won") return "convertido";
  if (stage?.tipo === "lost") return "perdido";
  if (stage?.semantic_key === "evaluation_scheduled") return "avaliacao_marcada";
  if (stage?.semantic_key === "negotiation") return "em_negociacao";
  return "lead";
}

// "won", "lost" ou "open"; oportunidades antigas sem etapa usam a situação gravada.
export function crmOutcome(opportunity, stageMap) {
  const stage = stageMap.get(opportunity?.stage_id);
  if (stage) return stage.tipo;
  if (opportunity?.status === "convertido") return "won";
  if (opportunity?.status === "perdido") return "lost";
  return "open";
}

function openStageRank(stage, stages) {
  const own = RANK_BY_SEMANTIC_KEY[stage.semantic_key];
  if (own) return own;
  // Etapa criada pela clínica: vale a última etapa conhecida que vem antes dela no funil.
  return stages.reduce((rank, item) => (
    item.pipeline_id === stage.pipeline_id && item.tipo === "open" && Number(item.ordem) <= Number(stage.ordem)
      ? Math.max(rank, RANK_BY_SEMANTIC_KEY[item.semantic_key] || 1)
      : rank
  ), 1);
}

// Conta quem chegou até cada etapa, e não só quem está nela agora. Assim cada etapa
// nunca passa da anterior. Uma perda conta até a etapa em que a oportunidade estava.
export function buildCrmFunnel(opportunities = [], stages = [], lostFromStage = new Map()) {
  const stageMap = new Map(stages.map((stage) => [stage.id, stage]));
  const rows = [...FUNNEL, ["perdido", "Perdido"]].map(([status, nome], index) => ({ status, nome, ordem: index + 1, quantidade: 0, valor: 0 }));
  for (const item of opportunities) {
    const outcome = crmOutcome(item, stageMap);
    let rank;
    if (outcome === "won") rank = 4;
    else if (outcome === "lost") {
      const from = stageMap.get(lostFromStage.get(item.id));
      rank = from?.tipo === "won" ? 4 : from?.tipo === "open" ? openStageRank(from, stages) : 1;
    } else {
      const stage = stageMap.get(item.stage_id);
      rank = stage ? openStageRank(stage, stages) : RANK_BY_STATUS[item.status] || 1;
    }
    const reached = rows.slice(0, rank);
    if (outcome === "lost") reached.push(rows[4]);
    for (const row of reached) {
      row.quantidade += 1;
      row.valor += amount(item.valor_estimado);
    }
  }
  return rows;
}
