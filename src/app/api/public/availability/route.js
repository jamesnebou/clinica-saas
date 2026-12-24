import { supabaseAdmin } from "@/lib/supabase/admin";
import { consumePublicRateLimit, noStoreJson, publicRateLimitResponse } from "@/lib/security/public-antiabuse";
import { isUuid, isValidPublicSlug } from "@/lib/security/public-antiabuse-core.mjs";
import {
  clinicTimeZone,
  dateKeyInTimeZone,
  utcRangeForClinicDate,
} from "@/lib/clinic/schedule";
import { canPerformProcedures, onlineBookingWindow, onlineProfessionals, professionalConfig, slotsForDate } from "@/lib/clinic/booking-rules";
import { totalAppointmentMinutes } from "@/lib/domain/schedule-core.mjs";
import { buildCalendarMonth, shiftMonthKey } from "@/lib/public-booking/calendar-core.mjs";
import { canAcceptPublicOperation } from "@/lib/saas/public-access.mjs";

export async function GET(request) {
  if (request.url.length > 8192) return noStoreJson({ slots: [], message: "Parametros invalidos." }, { status: 414 });
  const { searchParams } = new URL(request.url);
  const slug = String(searchParams.get("slug") || "").trim();
  const procedimentoIds = Array.from(new Set([
    ...searchParams.getAll("procedimento_ids"),
    String(searchParams.get("procedimento_id") || ""),
  ].map((item) => String(item || "").trim()).filter(Boolean)));
  const profissionalId = String(searchParams.get("profissional_id") || "").trim();
  const date = String(searchParams.get("date") || "").trim();
  const month = String(searchParams.get("month") || "").trim();
  const validDate = /^\d{4}-(0[1-9]|1[0-2])-([012]\d|3[01])$/.test(date)
    && Number.isFinite(Date.parse(date)) && new Date(date).toISOString().slice(0, 10) === date;
  const validMonth = /^\d{4}-(0[1-9]|1[0-2])$/.test(month);

  if (!isValidPublicSlug(slug) || !procedimentoIds.length || procedimentoIds.length > 50
    || procedimentoIds.some((id) => !isUuid(id)) || (profissionalId && !isUuid(profissionalId))
    || (date ? !validDate || Boolean(month) : !validMonth)
    || searchParams.has("clinica_id") || searchParams.has("tenant_id")) {
    return noStoreJson({ slots: [], message: "Parametros invalidos." }, { status: 400 });
  }

  const { data: clinic, error: clinicError } = await supabaseAdmin
    .from("clinicas")
    .select("id, nome, slug, status, assinatura_status, trial_ends_at, plan_entitlements_mode, plan_entitlements_version, metadata")
    .eq("slug", slug)
    .maybeSingle();

  if (clinicError) throw clinicError;
  if (!canAcceptPublicOperation(clinic) || clinic.metadata?.site_publico?.publicado === false) {
    return noStoreJson({ slots: [], message: "Agendamento online indisponível no momento." }, { status: 404 });
  }

  const rateLimit = await consumePublicRateLimit({ scope: "availability", headers: request.headers, tenantId: clinic.id });
  if (!rateLimit.allowed) return publicRateLimitResponse(rateLimit);

  const { data: procedimentos = [], error: procedimentoError } = await supabaseAdmin
    .from("procedimentos")
    .select("id, duracao_minutos, intervalo_minutos")
    .eq("clinica_id", clinic.id)
    .in("id", procedimentoIds)
    .eq("ativo", true)
    .eq("publicado_site", true);

  if (procedimentoError) throw procedimentoError;
  if (procedimentos.length !== procedimentoIds.length) return noStoreJson({ slots: [], message: "Um ou mais procedimentos estao indisponiveis." }, { status: 404 });

  let profissionaisQuery = supabaseAdmin
    .from("profissionais")
    .select("id, nome")
    .eq("clinica_id", clinic.id)
    .eq("ativo", true)
    .order("nome");

  if (profissionalId) profissionaisQuery = profissionaisQuery.eq("id", profissionalId);

  const { data: equipe, error: profissionaisError } = await profissionaisQuery;
  if (profissionaisError) throw profissionaisError;
  const metadata = clinic.metadata || {};
  const visiveis = onlineProfessionals(metadata, equipe);
  if (!visiveis.length) return noStoreJson({ slots: [], message: "Nenhum profissional disponível." });
  const profissionais = visiveis.filter((item) => canPerformProcedures(professionalConfig(metadata, item.id), procedimentoIds));
  if (!profissionais.length) {
    return noStoreJson({
      slots: [],
      available_dates: [],
      message: procedimentoIds.length > 1
        ? "Nenhum profissional realiza todos os itens escolhidos. Faça um agendamento para cada um."
        : "Nenhum profissional disponível para este item.",
    });
  }

  const timeZone = clinicTimeZone(clinic);
  const duration = totalAppointmentMinutes(procedimentos, { defaultDuration: 60, includeIntervals: true });
  const dates = validMonth
    ? buildCalendarMonth(month).filter((day) => day.inMonth).map((day) => day.date)
    : [date];
  const firstDate = dates[0];
  const nextMonth = validMonth ? shiftMonthKey(month, 1) : "";
  const startRange = utcRangeForClinicDate(firstDate, timeZone);
  const endRange = validMonth
    ? utcRangeForClinicDate(`${nextMonth}-01`, timeZone)
    : utcRangeForClinicDate(date, timeZone);
  if (!startRange || !endRange) return noStoreJson({ slots: [], message: "Data inválida." }, { status: 400 });

  const { data: bookings = [], error: bookingsError } = await supabaseAdmin
    .from("agendamentos")
    .select("id, profissional_id, inicio, fim, status")
    .eq("clinica_id", clinic.id)
    .in("profissional_id", profissionais.map((item) => item.id))
    .not("status", "eq", "cancelado")
    .gte("inicio", startRange.start.toISOString())
    .lt("inicio", validMonth ? endRange.start.toISOString() : endRange.end.toISOString());

  if (bookingsError) throw bookingsError;

  const { minStart, lastDate } = onlineBookingWindow({ metadata, timeZone });
  if (validMonth) {
    const bookingsByDate = new Map();
    bookings.forEach((booking) => {
      const bookingDate = dateKeyInTimeZone(new Date(booking.inicio), timeZone);
      const current = bookingsByDate.get(bookingDate) || [];
      current.push(booking);
      bookingsByDate.set(bookingDate, current);
    });
    const availableDates = dates.filter((item) => slotsForDate({
      date: item,
      metadata,
      timeZone,
      duration,
      profissionais,
      bookings: bookingsByDate.get(item) || [],
      minStart,
      lastDate,
    }).slots.length > 0);
    return noStoreJson({ available_dates: availableDates });
  }

  return noStoreJson(slotsForDate({ date, metadata, timeZone, duration, profissionais, bookings, minStart, lastDate }));
}
