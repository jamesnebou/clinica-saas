"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireClinicCapability, requireClinicSection } from "@/lib/auth/session";
import { MAX_ABSENCES, normalizeAbsences } from "@/lib/clinic/booking-rules";
import { buildScheduleFromForm, clinicTimeZone, dateKeyInTimeZone, utcRangeForClinicDate } from "@/lib/clinic/schedule";
import { assertClinicOperational } from "@/lib/saas/plans";
import { supabaseAdmin } from "@/lib/supabase/admin";

const FIXED_RULE_ORIGIN = "profissionais";

function text(formData, key) {
  return String(formData.get(key) || "").trim();
}

function back(code, message) {
  redirect(`/dashboard/profissionais?${new URLSearchParams({ [code]: "agenda", mensagem: message })}`);
}

async function requireProfessional(clinicId, id) {
  const { data, error } = await supabaseAdmin.from("profissionais").select("id, nome").eq("clinica_id", clinicId).eq("id", id).maybeSingle();
  if (error) throw error;
  if (!data?.id) back("erro", "Profissional não encontrado nesta clínica.");
  return data;
}

async function countAppointmentsDuring({ clinicId, professionalId, absences, timeZone }) {
  const today = dateKeyInTimeZone(new Date(), timeZone);
  const counts = await Promise.all(absences.filter((item) => item.fim >= today).map(async (item) => {
    const start = utcRangeForClinicDate(item.inicio > today ? item.inicio : today, timeZone)?.start;
    const end = utcRangeForClinicDate(item.fim, timeZone)?.end;
    if (!start || !end) return 0;
    const { count, error } = await supabaseAdmin.from("agendamentos").select("id", { count: "exact", head: true })
      .eq("clinica_id", clinicId).eq("profissional_id", professionalId).in("status", ["agendado", "confirmado"])
      .gte("inicio", start.toISOString()).lt("inicio", end.toISOString());
    if (error) throw error;
    return Number(count || 0);
  }));
  return counts.reduce((total, value) => total + value, 0);
}

export async function saveProfessionalScheduleAction(formData) {
  const { activeClinic } = await requireClinicSection("profissionais");
  if (!activeClinic?.id) back("erro", "Nenhuma clínica vinculada ao usuário.");
  assertClinicOperational(activeClinic);
  const clinicId = activeClinic.id;
  const professional = await requireProfessional(clinicId, text(formData, "id"));

  const { data: procedures, error: proceduresError } = await supabaseAdmin.from("procedimentos").select("id").eq("clinica_id", clinicId);
  if (proceduresError) throw proceduresError;
  const validProcedures = new Set((procedures || []).map((item) => item.id));
  const selected = Array.from(new Set(formData.getAll("procedimentos").map(String))).filter((id) => validProcedures.has(id));
  const ownSchedule = formData.get("expediente_proprio") === "on";
  const { dias, dias_config: diasConfig } = buildScheduleFromForm(formData);
  if (ownSchedule && !dias.length) back("erro", `Marque ao menos um dia com horário válido para ${professional.nome}, ou desligue o horário próprio.`);
  const absences = normalizeAbsences(Array.from({ length: MAX_ABSENCES }, (_, index) => ({
    inicio: text(formData, `ausencia_${index}_inicio`),
    fim: text(formData, `ausencia_${index}_fim`),
    motivo: text(formData, `ausencia_${index}_motivo`),
  })));

  // Relê antes de gravar para não desfazer alterações feitas em outra tela.
  const { data: current, error: readError } = await supabaseAdmin.from("clinicas").select("metadata").eq("id", clinicId).single();
  if (readError) throw readError;
  const metadata = current.metadata || {};
  const { data: updated, error } = await supabaseAdmin.from("clinicas").update({
    metadata: {
      ...metadata,
      profissionais_config: {
        ...(metadata.profissionais_config || {}),
        [professional.id]: { procedimentos: selected, expediente_proprio: ownSchedule, dias_config: diasConfig, ausencias: absences },
      },
    },
  }).eq("id", clinicId).select("id").maybeSingle();
  if (error) throw error;
  if (!updated?.id) back("erro", "As preferências não foram gravadas. Tente novamente.");

  const affected = await countAppointmentsDuring({ clinicId, professionalId: professional.id, absences, timeZone: clinicTimeZone({ metadata }) });
  revalidatePath("/dashboard/profissionais");
  revalidatePath("/dashboard/agenda");
  revalidatePath(`/c/${activeClinic.slug}`);
  back("ok", affected
    ? `Preferências de ${professional.nome} salvas. Atenção: há ${affected} atendimento(s) já marcado(s) no período de folga ou férias. Remarque-os na Agenda.`
    : `Preferências de ${professional.nome} salvas.`);
}

export async function saveProfessionalFixedCommissionAction(formData) {
  const { activeClinic, supabase } = await requireClinicCapability("financeiro", "comissoes");
  assertClinicOperational(activeClinic);
  const clinicId = activeClinic.id;
  const professional = await requireProfessional(clinicId, text(formData, "id"));
  const value = Number(text(formData, "valor_fixo").replace(",", ".") || 0);
  if (!Number.isFinite(value) || value < 0 || value > 1000000) back("erro", "Informe um valor fixo válido.");

  const { data: rules, error: rulesError } = await supabase.from("finance_comissao_regras")
    .select("id, prioridade, ativa, metadata").eq("clinica_id", clinicId).eq("profissional_id", professional.id).is("procedimento_id", null);
  if (rulesError) throw rulesError;
  const own = (rules || []).find((rule) => rule.metadata?.origem === FIXED_RULE_ORIGIN);
  const priority = Math.max(0, ...(rules || []).filter((rule) => rule.id !== own?.id && rule.ativa !== false).map((rule) => Number(rule.prioridade || 0))) + 1;

  if (value > 0) {
    const payload = { tipo: "fixo", percentual: 0, valor_fixo: Math.round(value * 100) / 100, prioridade: priority, ativa: true };
    const { error } = own
      ? await supabase.from("finance_comissao_regras").update(payload).eq("clinica_id", clinicId).eq("id", own.id)
      : await supabase.from("finance_comissao_regras").insert({ ...payload, clinica_id: clinicId, profissional_id: professional.id, procedimento_id: null, base_calculo: "recebido_liquido", metadata: { origem: FIXED_RULE_ORIGIN } });
    if (error) throw error;
  } else if (own) {
    const { error } = await supabase.from("finance_comissao_regras").update({ ativa: false }).eq("clinica_id", clinicId).eq("id", own.id);
    if (error) throw error;
  }

  revalidatePath("/dashboard/profissionais");
  revalidatePath("/dashboard/financeiro", "layout");
  back("ok", value > 0 ? `Comissão fixa de ${professional.nome} salva. Vale para os próximos recebimentos.` : `${professional.nome} voltou a receber por percentual.`);
}
