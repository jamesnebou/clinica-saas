export const REMINDER_PURPOSES = Object.freeze(["appointment_reminder_24h", "appointment_reminder_3h"]);
const GRACE_MS = 60_000;

const time = (value) => new Date(value).getTime();

// A rotina pode rodar com atraso. Um lembrete que ainda estava por vir quando o agendamento aconteceu
// continua valendo enquanto o horário marcado não chegou; dos atrasados, sai só o mais próximo do horário.
export function selectSchedulableJobs(jobs, { startsAt, occurredAt, now = Date.now() }) {
  const start = time(startsAt);
  const occurred = Number.isFinite(time(occurredAt)) ? time(occurredAt) : now;
  const isLate = (job) => time(job.scheduledAt) <= now - GRACE_MS;
  const eligible = jobs.filter((job) => {
    if (!REMINDER_PURPOSES.includes(job.purpose)) return !isLate(job);
    return start > now && (!isLate(job) || time(job.scheduledAt) > occurred - GRACE_MS);
  });
  const lateReminders = eligible.filter((job) => REMINDER_PURPOSES.includes(job.purpose) && isLate(job));
  const latest = lateReminders.reduce((best, job) => (!best || time(job.scheduledAt) > time(best.scheduledAt) ? job : best), null);
  return eligible.filter((job) => !lateReminders.includes(job) || job === latest);
}

export function reminderCancellationReason({ purpose, startsAt, settings, now = Date.now() }) {
  if (!REMINDER_PURPOSES.includes(purpose)) return null;
  const start = time(startsAt);
  if (!Number.isFinite(start)) return null;
  if (start <= now) return "appointment_started";
  const shortReminderAt = start - Number(settings?.reminder_3h_minutes) * 60_000;
  // Perto do horário, o lembrete curto já cobre o aviso: não manda os dois juntos.
  if (purpose === "appointment_reminder_24h" && settings?.reminder_3h_enabled && Number.isFinite(shortReminderAt) && shortReminderAt <= now) return "reminder_superseded";
  return null;
}
