import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { reminderCancellationReason, selectSchedulableJobs } from "../src/lib/whatsapp/reminder-schedule.mjs";
import { whatsappFailureReason } from "../src/lib/whatsapp/failure-reason.mjs";

const H = 3_600_000;
const start = Date.parse("2027-01-10T18:00:00Z");
const at = (ms) => new Date(ms).toISOString();
const reminders = [
  { purpose: "appointment_reminder_24h", scheduledAt: at(start - 24 * H) },
  { purpose: "appointment_reminder_3h", scheduledAt: at(start - 3 * H) },
];
const pick = (now, occurredAt, jobs = reminders) => selectSchedulableJobs(jobs, { startsAt: at(start), occurredAt: at(occurredAt), now }).map((job) => job.purpose);
const settings = { reminder_3h_enabled: true, reminder_3h_minutes: 180 };
const cancel = (purpose, now, extra = settings) => reminderCancellationReason({ purpose, startsAt: at(start), settings: extra, now });

test("rotina em dia agenda os dois lembretes", () => {
  assert.deepEqual(pick(start - 48 * H, start - 48 * H), ["appointment_reminder_24h", "appointment_reminder_3h"]);
});
test("rotina atrasada recupera o lembrete perdido, sem mandar os dois juntos", () => {
  assert.deepEqual(pick(start - 2 * H, start - 8 * H), ["appointment_reminder_3h"]);
  assert.deepEqual(pick(start - 2 * H, start - 30 * H), ["appointment_reminder_3h"]);
});
test("quem marca em cima da hora não recebe lembrete que já tinha passado", () => {
  assert.deepEqual(pick(start - 2 * H, start - 2 * H), []);
  assert.deepEqual(pick(start - 10 * H, start - 10 * H), ["appointment_reminder_3h"]);
});
test("depois do horário marcado nenhum lembrete é criado; os outros avisos continuam", () => {
  const now = start + H;
  assert.deepEqual(pick(now, start - 30 * H, [...reminders, { purpose: "booking_created", scheduledAt: at(now) }]), ["booking_created"]);
});
test("lembrete vencido é cancelado antes do envio", () => {
  assert.equal(cancel("appointment_reminder_3h", start), "appointment_started");
  assert.equal(cancel("appointment_reminder_24h", start + H), "appointment_started");
  assert.equal(cancel("appointment_reminder_3h", start - H), null);
  assert.equal(cancel("appointment_reminder_24h", start - 20 * H), null);
  assert.equal(cancel("appointment_reminder_24h", start - 2 * H), "reminder_superseded");
  assert.equal(cancel("appointment_reminder_24h", start - 2 * H, { reminder_3h_enabled: false, reminder_3h_minutes: 180 }), null);
  assert.equal(cancel("payment_confirmed", start + H), null);
});
test("motor consulta a trava antes de enviar", () => {
  const source = readFileSync(new URL("../src/lib/whatsapp/engine.js", import.meta.url), "utf8");
  assert.ok(source.indexOf("|| reminderCancellationReason(") > 0 && source.indexOf("|| reminderCancellationReason(") < source.indexOf("provider.sendTemplate("));
  assert.match(source, /reminder_3h_enabled,reminder_3h_minutes/);
});
test("motivo da falha aparece em português simples e nunca mostra o erro técnico", () => {
  assert.match(whatsappFailureReason("Business eligibility payment issue (131042)"), /pagamento/);
  assert.match(whatsappFailureReason("Error validating access token (190)"), /autorização/);
  assert.match(whatsappFailureReason("Something went wrong (131000)"), /não respondeu/);
  assert.match(whatsappFailureReason("Template name does not exist (132001)"), /modelo/);
  for (const value of [null, "erro XPTO interno"]) assert.match(whatsappFailureReason(value), /suporte/);
});
test("rotina de cinco minutos está pronta, mas só entra com o plano Pro", () => {
  const read = (file) => JSON.parse(readFileSync(new URL(file, import.meta.url), "utf8"));
  const pro = read("../docs/vercel-cron-pro.json");
  assert.deepEqual(pro.crons.slice(1).map((item) => item.path), ["notifications", "store-expirations", "automations", "meta-capi"].map((name) => `/api/cron/${name}`));
  assert.deepEqual(pro.crons[0], read("../vercel.json").crons[0]);
});
test("agendamento apagado encerra o aviso sem repetir nem acusar falha", () => {
  const source = readFileSync(new URL("../src/lib/whatsapp/engine.js", import.meta.url), "utf8");
  assert.equal(source.match(/error\?\.code === "BOOKING_MISSING"/g).length, 2);
  assert.ok(source.indexOf('return { skipped: true, reason: "BOOKING_MISSING" }') < source.indexOf("const permanent = Number(event.attempts"));
  assert.ok(source.indexOf('return { cancelled: true, reason: "BOOKING_MISSING" }') < source.indexOf("const permanent = error?.permanent === true"));
});
