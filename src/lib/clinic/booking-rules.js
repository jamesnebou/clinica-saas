import { placeText } from "../public-site/place.mjs";
import {
  DEFAULT_CLINIC_TIME_ZONE,
  dateFromClinicLocal,
  dateKeyInTimeZone,
  getWorkingPeriods,
  inactiveDateFor,
  localTimeFromDate,
  weekdayFromDateKey,
} from "./schedule.js";
import { intervalsOverlap } from "../domain/schedule-core.mjs";
import { addDaysToDateKey } from "../public-booking/calendar-core.mjs";

export const MAX_ABSENCES = 20;
export const SLOT_STEP_MINUTES = 30;
export const LEAD_TIME_OPTIONS = [
  ["", "A partir do dia seguinte (padrão)"],
  ["1", "1 hora antes"],
  ["2", "2 horas antes"],
  ["4", "4 horas antes"],
  ["12", "12 horas antes"],
  ["24", "24 horas antes"],
  ["48", "2 dias antes"],
  ["72", "3 dias antes"],
  ["168", "7 dias antes"],
];
export const BOOKING_HORIZON_OPTIONS = [
  ["", "Sem limite (padrão)"],
  ["7", "Próximos 7 dias"],
  ["15", "Próximos 15 dias"],
  ["30", "Próximos 30 dias"],
  ["60", "Próximos 60 dias"],
  ["90", "Próximos 90 dias"],
  ["180", "Próximos 180 dias"],
];

const DATE_KEY = /^\d{4}-\d{2}-\d{2}$/;

function pad(value) {
  return String(value).padStart(2, "0");
}

function idList(value) {
  return Array.isArray(value) ? Array.from(new Set(value.map((item) => String(item || "").trim()).filter(Boolean))) : [];
}

export function normalizeAbsences(value = []) {
  return (Array.isArray(value) ? value : [])
    .map((item) => {
      const first = String(item?.inicio || "").trim();
      const last = String(item?.fim || "").trim() || first;
      const [inicio, fim] = first && last < first ? [last, first] : [first, last];
      return { inicio, fim, motivo: String(item?.motivo || "").trim().slice(0, 120) };
    })
    .filter((item) => DATE_KEY.test(item.inicio) && DATE_KEY.test(item.fim))
    .sort((left, right) => left.inicio.localeCompare(right.inicio) || left.fim.localeCompare(right.fim))
    .slice(0, MAX_ABSENCES);
}

// As preferências ficam em clinicas.metadata.profissionais_config, por id do profissional.
export function professionalConfig(metadata = {}, professionalId = "") {
  const raw = metadata?.profissionais_config?.[professionalId] || {};
  return {
    procedimentos: idList(raw.procedimentos),
    expediente_proprio: raw.expediente_proprio === true,
    dias_config: raw.dias_config && typeof raw.dias_config === "object" ? raw.dias_config : {},
    ausencias: normalizeAbsences(raw.ausencias),
  };
}

// Lista vazia significa que o profissional realiza todos os procedimentos.
export function canPerformProcedures(config, procedureIds = []) {
  if (!config?.procedimentos?.length) return true;
  return idList(procedureIds).every((id) => config.procedimentos.includes(id));
}

export function absenceForDate(config, dateKey) {
  return (config?.ausencias || []).find((item) => dateKey >= item.inicio && dateKey <= item.fim) || null;
}

export function professionalPeriods({ metadata = {}, professionalId, dateKey, timeZone = DEFAULT_CLINIC_TIME_ZONE }) {
  const schedule = metadata?.horario_funcionamento || {};
  if (inactiveDateFor(schedule, dateKey, timeZone)) return [];

  const weekday = weekdayFromDateKey(dateKey);
  const clinicPeriods = getWorkingPeriods(schedule, weekday);
  const config = professionalConfig(metadata, professionalId);
  if (absenceForDate(config, dateKey)) return [];
  if (!config.expediente_proprio) return clinicPeriods;

  // Dia ausente na tabela própria é dia sem atendimento, nunca o padrão da clínica.
  const own = config.dias_config[weekday];
  if (!own?.ativo) return [];
  const ownPeriods = getWorkingPeriods({ dias_config: { [weekday]: own } }, weekday);

  // O horário próprio nunca ultrapassa o expediente da clínica.
  return clinicPeriods.flatMap((clinicPeriod) => ownPeriods
    .map((period) => ({ start: Math.max(clinicPeriod.start, period.start), end: Math.min(clinicPeriod.end, period.end) }))
    .filter((period) => period.end > period.start));
}

export function isProfessionalWorking({ metadata, professionalId, startDate, endDate, timeZone = DEFAULT_CLINIC_TIME_ZONE }) {
  if (!startDate || !endDate) return false;
  const dateKey = dateKeyInTimeZone(startDate, timeZone);
  if (dateKeyInTimeZone(endDate, timeZone) !== dateKey) return false;
  const start = localTimeFromDate(startDate, timeZone);
  const end = localTimeFromDate(endDate, timeZone);
  return professionalPeriods({ metadata, professionalId, dateKey, timeZone })
    .some((period) => start >= period.start && end <= period.end);
}

export function isProfessionalOnline(metadata = {}, professionalId = "") {
  return !idList(metadata?.site_publico?.profissionais_ocultos).includes(professionalId);
}

export function onlineProfessionals(metadata, professionals = []) {
  return (Array.isArray(professionals) ? professionals : []).filter((item) => isProfessionalOnline(metadata, item.id));
}

export function onlineBookingRules(metadata = {}) {
  const raw = metadata?.agenda_online || {};
  const lead = Number(raw.antecedencia_horas);
  const horizon = Number(raw.limite_dias);
  return {
    antecedencia_horas: raw.antecedencia_horas !== null && raw.antecedencia_horas !== "" && Number.isFinite(lead) && lead > 0 ? Math.min(lead, 720) : null,
    limite_dias: Number.isFinite(horizon) && horizon > 0 ? Math.min(Math.floor(horizon), 365) : null,
  };
}

// Sem antecedência configurada, o site continua oferecendo datas a partir do dia seguinte.
export function onlineBookingWindow({ metadata, now = new Date(), timeZone = DEFAULT_CLINIC_TIME_ZONE }) {
  const rules = onlineBookingRules(metadata);
  const today = dateKeyInTimeZone(now, timeZone);
  const minStart = rules.antecedencia_horas ? new Date(now.getTime() + rules.antecedencia_horas * 3600000) : now;
  return {
    minStart,
    firstDate: rules.antecedencia_horas ? dateKeyInTimeZone(minStart, timeZone) : addDaysToDateKey(today, 1),
    lastDate: rules.limite_dias ? addDaysToDateKey(today, rules.limite_dias) : "",
  };
}

function bookingOverlaps(start, end, booking, date, timeZone) {
  const bookingStartDate = new Date(booking.inicio);
  const bookingEndDate = new Date(booking.fim);
  if (dateKeyInTimeZone(bookingStartDate, timeZone) !== date) return false;
  const bookingEnd = dateKeyInTimeZone(bookingEndDate, timeZone) === date ? localTimeFromDate(bookingEndDate, timeZone) : 24 * 60;
  return intervalsOverlap(start, end, localTimeFromDate(bookingStartDate, timeZone), bookingEnd);
}

export function slotsForDate({ date, metadata = {}, timeZone = DEFAULT_CLINIC_TIME_ZONE, duration, profissionais = [], bookings = [], minStart = new Date(), lastDate = "" }) {
  const schedule = metadata?.horario_funcionamento || {};
  if (lastDate && date > lastDate) return { slots: [], message: "Esta data ainda não está aberta para agendamento." };
  const inactiveDate = inactiveDateFor(schedule, date, timeZone);
  if (inactiveDate) return { slots: [], message: inactiveDate.motivo || placeText("Clínica sem atendimento nesta data.", metadata?.primary_segment) };

  const periods = getWorkingPeriods(schedule, weekdayFromDateKey(date));
  if (!periods.length) return { slots: [], message: placeText("A clínica não atende nesta data.", metadata?.primary_segment) };
  if (!periods.some((period) => period.end >= period.start + duration)) {
    return { slots: [], message: "Expediente insuficiente para os procedimentos selecionados." };
  }

  const bookingsByProfessional = new Map();
  bookings.forEach((booking) => {
    const current = bookingsByProfessional.get(booking.profissional_id) || [];
    current.push(booking);
    bookingsByProfessional.set(booking.profissional_id, current);
  });
  const team = profissionais.map((professional) => ({
    professional,
    periods: professionalPeriods({ metadata, professionalId: professional.id, dateKey: date, timeZone }),
  })).filter((item) => item.periods.length);
  if (!team.length) return { slots: [], message: "Sem atendimento deste profissional nesta data." };

  const slots = [];
  for (const period of periods) {
    for (let minutes = period.start; minutes + duration <= period.end; minutes += SLOT_STEP_MINUTES) {
      const end = minutes + duration;
      const value = `${date}T${pad(Math.floor(minutes / 60))}:${pad(minutes % 60)}`;
      const slotDate = dateFromClinicLocal(value, timeZone);
      if (!slotDate || slotDate <= minStart) continue;

      const available = team.find((item) => (
        item.periods.some((own) => minutes >= own.start && end <= own.end)
        && !(bookingsByProfessional.get(item.professional.id) || []).some((booking) => bookingOverlaps(minutes, end, booking, date, timeZone))
      ))?.professional;
      if (!available) continue;

      slots.push({
        value,
        label: value.slice(11),
        profissional_id: available.id,
        profissional_nome: available.nome,
      });
    }
  }

  return { slots, message: slots.length ? "" : "Nenhum horário disponível para esta data." };
}
