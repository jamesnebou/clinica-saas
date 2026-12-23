import { crmStatusForStage } from "@/lib/domain/bi-crm-core.mjs";

// crm_create_opportunity grava sempre "lead", mesmo quando a oportunidade nasce em outra etapa.
// Aqui a situação passa a seguir a etapa escolhida, como já acontece ao mover no funil.
export async function syncOpportunityStatusWithStage(supabase, clinicId, opportunity) {
  if (!opportunity?.id || !opportunity.stage_id) return null;
  const { data: stage, error: stageError } = await supabase.from("crm_pipeline_stages").select("tipo,semantic_key").eq("clinica_id", clinicId).eq("id", opportunity.stage_id).maybeSingle();
  if (stageError) return stageError;
  const status = crmStatusForStage(stage);
  if (!stage || status === opportunity.status) return null;
  const now = new Date().toISOString();
  const changes = { status };
  if (status === "convertido") Object.assign(changes, { won_at: now, convertido_em: now, valor_fechado: Number(opportunity.valor_estimado || 0) });
  if (status === "perdido") changes.lost_at = now;
  const { error } = await supabase.from("crm_oportunidades").update(changes).eq("clinica_id", clinicId).eq("id", opportunity.id);
  return error;
}
