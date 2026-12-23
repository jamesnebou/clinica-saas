"use server";

import { requireClinicSection } from "@/lib/auth/session";
import { canPerformProcedures, professionalConfig, slotsForDate } from "@/lib/clinic/booking-rules";
import { clinicTimeZone, utcRangeForClinicDate } from "@/lib/clinic/schedule";
import { totalAppointmentMinutes } from "@/lib/domain/schedule-core.mjs";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function listAgendaSlotsAction(input = {}) {
  const professionalId = String(input?.professionalId || "");
  const procedureId = String(input?.procedureId || "");
  const date = String(input?.date || "");
  if (!UUID.test(professionalId) || !UUID.test(procedureId) || !/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    return { slots: [], message: "" };
  }

  const { activeClinic, supabase } = await requireClinicSection("agenda");
  if (!activeClinic) return { slots: [], message: "" };
  const metadata = activeClinic.metadata || {};
  const timeZone = clinicTimeZone(activeClinic);
  const range = utcRangeForClinicDate(date, timeZone);
  if (!range) return { slots: [], message: "Data inválida." };

  const [professionalResult, procedureResult, bookingsResult] = await Promise.all([
    supabase.from("profissionais").select("id, nome").eq("clinica_id", activeClinic.id).eq("id", professionalId).eq("ativo", true).maybeSingle(),
    supabase.from("procedimentos").select("id, duracao_minutos, intervalo_minutos").eq("clinica_id", activeClinic.id).eq("id", procedureId).maybeSingle(),
    supabase.from("agendamentos").select("id, profissional_id, inicio, fim").eq("clinica_id", activeClinic.id).eq("profissional_id", professionalId)
      .not("status", "eq", "cancelado").gte("inicio", range.start.toISOString()).lt("inicio", range.end.toISOString()),
  ]);
  if (professionalResult.error || procedureResult.error || bookingsResult.error) {
    return { slots: [], message: "Não foi possível consultar os horários agora." };
  }
  if (!professionalResult.data || !procedureResult.data) return { slots: [], message: "Seleção indisponível." };
  if (!canPerformProcedures(professionalConfig(metadata, professionalId), [procedureId])) {
    return { slots: [], message: "Este profissional não realiza o procedimento escolhido." };
  }

  const { slots, message } = slotsForDate({
    date,
    metadata,
    timeZone,
    duration: totalAppointmentMinutes([procedureResult.data], { defaultDuration: 60, includeIntervals: true }),
    profissionais: [professionalResult.data],
    bookings: bookingsResult.data || [],
  });
  return { slots: slots.map(({ value, label }) => ({ value, label })), message };
}
