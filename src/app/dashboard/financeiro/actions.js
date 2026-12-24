"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireClinicCapability, requireClinicSection } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { clinicTimeZone, dateKeyInTimeZone } from "@/lib/clinic/schedule";
import { operationKey } from "@/lib/finance/operation-key.mjs";

const text = (fd,key) => String(fd.get(key) || "").trim();
const nullable = (fd,key) => text(fd,key) || null;
const number = (fd,key) => Number(fd.get(key) || 0);
async function scope(capability = null) { const context=capability ? await requireClinicCapability("financeiro",capability) : await requireClinicSection("financeiro"); return { supabase:await createClient(), clinicId:context.activeClinic.id, timeZone:clinicTimeZone(context.activeClinic) }; }
function refresh() { revalidatePath("/dashboard/financeiro", "layout"); }

export async function createReceivableAction(fd) {
  const installments=Math.max(1,number(fd,"parcelas"));
  if (installments > 1) await requireClinicCapability("financeiro", "financeiro_avancado", { redirectOnDenied: true });
  const {supabase,clinicId}=await scope();
  const {error}=await supabase.rpc("finance_criar_recebivel_parcelado",{p_clinica_id:clinicId,p_descricao:text(fd,"descricao"),p_origem_tipo:"manual",p_origem_id:operationKey(fd.get("operation_key")),p_valor:number(fd,"valor"),p_primeiro_vencimento:text(fd,"vencimento"),p_parcelas:installments,p_categoria_codigo:text(fd,"categoria_codigo")||"REC_SERVICOS",p_cliente_id:nullable(fd,"cliente_id"),p_metadata:{manual:true}});
  if(error) throw error; refresh();
}
export async function createPayableAction(fd) {
  const {supabase,clinicId}=await scope("financeiro_avancado");
  const {error}=await supabase.rpc("finance_criar_pagavel",{p_clinica_id:clinicId,p_descricao:text(fd,"descricao"),p_origem_tipo:"manual",p_origem_id:operationKey(fd.get("operation_key")),p_valor:number(fd,"valor"),p_primeiro_vencimento:text(fd,"vencimento"),p_categoria_id:text(fd,"categoria_id"),p_centro_custo_id:nullable(fd,"centro_custo_id"),p_fornecedor_id:nullable(fd,"fornecedor_id"),p_competencia:nullable(fd,"competencia"),p_parcelas:Math.max(1,number(fd,"parcelas")),p_metadata:{manual:true}});
  if(error) throw error; refresh();
}
export async function settlePayableAction(fd) {
  await requireClinicCapability("financeiro", "financeiro_avancado");
  const {supabase,clinicId}=await scope(); const {error}=await supabase.rpc("finance_liquidar_pagavel",{p_clinica_id:clinicId,p_pagavel_id:text(fd,"pagavel_id"),p_valor:number(fd,"valor"),p_conta_id:nullable(fd,"conta_id"),p_forma_pagamento:nullable(fd,"forma_pagamento"),p_data_liquidacao:new Date().toISOString(),p_idempotency_key:operationKey(fd.get("operation_key")),p_metadata:{source:"dashboard"}}); if(error) throw error; refresh();
}
export async function settleReceivableAction(fd) {
  const {supabase,clinicId}=await scope();
  const {error}=await supabase.rpc("finance_liquidar_recebivel",{p_clinica_id:clinicId,p_recebivel_id:text(fd,"recebivel_id"),p_valor:number(fd,"valor"),p_conta_id:nullable(fd,"conta_id"),p_forma_pagamento:nullable(fd,"forma_pagamento"),p_taxa:number(fd,"taxa"),p_idempotency_key:operationKey(fd.get("operation_key")),p_metadata:{source:"dashboard"}});
  if(error) throw error; refresh();
}
export async function transferAction(fd) {
  await requireClinicCapability("financeiro", "financeiro_avancado");
  const {supabase,clinicId}=await scope(); const {error}=await supabase.rpc("finance_transferir",{p_clinica_id:clinicId,p_conta_origem_id:text(fd,"conta_origem_id"),p_conta_destino_id:text(fd,"conta_destino_id"),p_valor:number(fd,"valor"),p_data:new Date().toISOString(),p_descricao:text(fd,"descricao")||"Transferência entre contas",p_idempotency_key:operationKey(fd.get("operation_key"))}); if(error) throw error; refresh();
}
export async function reconcileAction(fd) {
  await requireClinicCapability("financeiro", "conciliacao");
  const { supabase } = await scope();
  const id = text(fd, "id");
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) {
    redirect("/dashboard/financeiro/conciliacao?erro=registro_invalido");
  }

  const { error } = await supabase.rpc("finance_conciliar_liquidacao", { p_conciliacao_id: id });
  if (error) {
    if (error.code === "42501") redirect("/dashboard/financeiro/conciliacao?erro=sem_permissao");
    if (error.code === "23505") redirect("/dashboard/financeiro/conciliacao?erro=ja_conciliado");
    if (["22023", "P0002"].includes(error.code)) redirect("/dashboard/financeiro/conciliacao?erro=divergencia");
    throw error;
  }

  refresh();
  redirect("/dashboard/financeiro/conciliacao?resultado=conciliado");
}
export async function saveFinanceSettingsAction(fd) { await requireClinicCapability("financeiro", "financeiro_avancado"); const {supabase,clinicId}=await scope(); const {error}=await supabase.from("finance_configuracoes").upsert({clinica_id:clinicId,regime:text(fd,"regime")||"caixa",dia_fechamento:Math.min(28,Math.max(1,number(fd,"dia_fechamento"))),reconhecer_receita_agendamento_em:text(fd,"reconhecer_receita_agendamento_em")||"conclusao",comissao_padrao_percentual:number(fd,"comissao_padrao_percentual")}); if(error) throw error; refresh(); }
export async function createAccountAction(fd) { await requireClinicCapability("financeiro", "financeiro_avancado"); const {supabase,clinicId}=await scope(); const {error}=await supabase.from("finance_contas").insert({clinica_id:clinicId,nome:text(fd,"nome"),tipo:text(fd,"tipo")||"banco",instituicao:nullable(fd,"instituicao"),saldo_inicial:number(fd,"saldo_inicial")}); if(error) throw error; refresh(); }
export async function recognizePackageSessionAction(fd) { await requireClinicCapability("financeiro", "financeiro_avancado"); const {supabase,clinicId,timeZone}=await scope(); const {error}=await supabase.rpc("finance_reconhecer_sessao_pacote",{p_clinica_id:clinicId,p_cliente_pacote_id:text(fd,"cliente_pacote_id"),p_sessao:number(fd,"sessao"),p_competencia:nullable(fd,"competencia")||dateKeyInTimeZone(new Date(),timeZone)}); if(error) throw error; refresh(); }

export async function payCommissionsAction(fd) {
  const { supabase, clinicId } = await scope("comissoes");
  const commissionIds = Array.from(new Set(fd.getAll("comissao_id").map((value) => String(value || "").trim()).filter(Boolean)));
  if (!commissionIds.length) throw new Error("Selecione ao menos uma comissão para efetuar o repasse.");
  const paymentDate = nullable(fd, "data_pagamento");
  const { error } = await supabase.rpc("finance_pagar_comissoes", {
    p_clinica_id: clinicId,
    p_comissao_ids: commissionIds,
    p_conta_id: nullable(fd, "conta_id"),
    p_forma_pagamento: text(fd, "forma_pagamento") || "pix",
    p_data_pagamento: paymentDate ? new Date(`${paymentDate}T12:00:00`).toISOString() : new Date().toISOString(),
    p_idempotency_key: `dashboard:${clinicId}:comissoes:${operationKey(fd.get("operation_key"))}`,
  });
  if (error) throw new Error(error.message);
  refresh();
}

export async function createFinanceCategoryAction(fd) {
  const { supabase, clinicId } = await scope("financeiro_avancado");
  const { error } = await supabase.from("finance_categorias").insert({
    clinica_id: clinicId,
    nome: text(fd, "nome"),
    codigo: nullable(fd, "codigo"),
    tipo: text(fd, "tipo") || "despesa",
    grupo_dre: text(fd, "grupo_dre") || "despesas_operacionais",
  });
  if (error) throw error;
  refresh();
}

export async function createCostCenterAction(fd) {
  const { supabase, clinicId } = await scope("financeiro_avancado");
  const { error } = await supabase.from("finance_centros_custo").insert({ clinica_id: clinicId, nome: text(fd, "nome"), codigo: nullable(fd, "codigo") });
  if (error) throw error;
  refresh();
}

export async function createSupplierAction(fd) {
  const { supabase, clinicId } = await scope("financeiro_avancado");
  const { error } = await supabase.from("finance_fornecedores").insert({ clinica_id: clinicId, nome: text(fd, "nome"), documento: nullable(fd, "documento"), telefone: nullable(fd, "telefone"), email: nullable(fd, "email") });
  if (error) throw error;
  refresh();
}

export async function createCommissionRuleAction(fd) {
  const { supabase, clinicId } = await scope("comissoes");
  const ruleType = text(fd, "tipo") || "percentual";
  const { error } = await supabase.from("finance_comissao_regras").insert({
    clinica_id: clinicId,
    profissional_id: nullable(fd, "profissional_id"),
    procedimento_id: nullable(fd, "procedimento_id"),
    tipo: ruleType,
    percentual: ruleType === "percentual" ? number(fd, "percentual") : 0,
    valor_fixo: ruleType === "fixo" ? number(fd, "valor_fixo") : 0,
    base_calculo: text(fd, "base_calculo") || "recebido_liquido",
    prioridade: number(fd, "prioridade"),
    vigencia_inicio: nullable(fd, "vigencia_inicio"),
    vigencia_fim: nullable(fd, "vigencia_fim"),
  });
  if (error) throw error;
  refresh();
}

export async function createRecurrenceAction(fd) {
  const { supabase, clinicId } = await scope("financeiro_avancado");
  const nextDue = text(fd, "proximo_vencimento");
  const { error } = await supabase.from("finance_recorrencias").insert({
    clinica_id: clinicId,
    tipo: text(fd, "tipo") || "pagar",
    descricao: text(fd, "descricao"),
    fornecedor_id: nullable(fd, "fornecedor_id"),
    categoria_id: text(fd, "categoria_id"),
    centro_custo_id: nullable(fd, "centro_custo_id"),
    conta_financeira_id: nullable(fd, "conta_financeira_id"),
    valor: number(fd, "valor"),
    periodicidade: text(fd, "periodicidade") || "mensal",
    dia_vencimento: number(fd, "dia_vencimento") || Number(nextDue.slice(8, 10)),
    proxima_competencia: text(fd, "proxima_competencia") || `${nextDue.slice(0, 7)}-01`,
    proximo_vencimento: nextDue,
    termina_em: nullable(fd, "termina_em"),
  });
  if (error) throw error;
  refresh();
}

export async function saveBudgetAction(fd) {
  const { supabase, clinicId } = await scope("financeiro_avancado");
  const categoryId = text(fd, "categoria_id");
  const centerId = nullable(fd, "centro_custo_id");
  const competence = text(fd, "competencia");
  let existingQuery = supabase.from("finance_orcamentos").select("id").eq("clinica_id", clinicId).eq("categoria_id", categoryId).eq("competencia", competence);
  existingQuery = centerId ? existingQuery.eq("centro_custo_id", centerId) : existingQuery.is("centro_custo_id", null);
  const { data: existing, error: readError } = await existingQuery.maybeSingle();
  if (readError) throw readError;
  const payload = {
    clinica_id: clinicId,
    categoria_id: categoryId,
    centro_custo_id: centerId,
    competencia: competence,
    valor_planejado: number(fd, "valor_planejado"),
    observacoes: nullable(fd, "observacoes"),
  };
  const { error } = existing
    ? await supabase.from("finance_orcamentos").update(payload).eq("clinica_id", clinicId).eq("id", existing.id)
    : await supabase.from("finance_orcamentos").insert(payload);
  if (error) throw error;
  refresh();
}
