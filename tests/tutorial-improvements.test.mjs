import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { dryRunAutomation } from "../src/lib/automations/compiler.mjs";
import { EVENT_REGISTRY } from "../src/lib/automations/registry/events.mjs";
import { buildSampleContext, SAMPLE_SOURCES, sampleSourceFor } from "../src/lib/automations/samples.mjs";
import {
  absenceForDate,
  canPerformProcedures,
  isProfessionalWorking,
  normalizeAbsences,
  onlineBookingRules,
  onlineBookingWindow,
  onlineProfessionals,
  professionalConfig,
  professionalPeriods,
  slotsForDate,
} from "../src/lib/clinic/booking-rules.js";
import { isSameContact, matchesClientSearch } from "../src/lib/clinic/client-search.mjs";
import { dateFromClinicLocal } from "../src/lib/clinic/schedule.js";
import { crmContactReason, sortStageOpportunities } from "../src/lib/crm/core.mjs";
import { commissionAmount, commissionRuleFor } from "../src/lib/finance/commission-core.mjs";
import { createSitePreviewToken, isValidSitePreviewToken } from "../src/lib/public-site/preview-token.mjs";
import { normalizeSectionOrder, PUBLIC_SITE_SECTIONS } from "../src/lib/public-site/sections.mjs";
import { readAllRows } from "../src/lib/supabase/all-rows.mjs";

const source = (path) => readFile(new URL(`../${path}`, import.meta.url), "utf8");
const TZ = "America/Bahia";
const day = (inicio, fim) => ({ ativo: true, periodos: [{ inicio, fim }] });
const CLINIC = { horario_funcionamento: { dias: [], dias_config: { 1: { ativo: true, periodos: [{ inicio: "08:00", fim: "12:00" }, { inicio: "14:00", fim: "18:00" }] }, 2: day("08:00", "18:00") } } };
// 07/01/2030 é uma segunda-feira.
const MONDAY = "2030-01-07";
const NOW = new Date("2030-01-01T12:00:00Z");
const slots = (metadata, extra = {}) => slotsForDate({ date: MONDAY, metadata: { ...CLINIC, ...metadata }, timeZone: TZ, duration: 60, profissionais: [{ id: "a", nome: "Ana" }, { id: "b", nome: "Bia" }], minStart: NOW, ...extra });

test("sem preferências, o profissional segue a clínica e realiza tudo", () => {
  const config = professionalConfig({}, "a");
  assert.equal(canPerformProcedures(config, ["x", "y"]), true);
  const result = slots({});
  assert.equal(result.slots[0].label, "08:00");
  assert.equal(result.slots.at(-1).label, "17:00");
  assert.ok(!result.slots.some((slot) => ["11:30", "12:00", "13:30"].includes(slot.label)));
  assert.ok(result.slots.every((slot) => slot.profissional_id === "a"));
});

test("horário próprio fica dentro do expediente da clínica", () => {
  const metadata = { profissionais_config: { a: { expediente_proprio: true, dias_config: { 1: day("06:00", "15:15") } } } };
  assert.deepEqual(professionalPeriods({ metadata: { ...CLINIC, ...metadata }, professionalId: "a", dateKey: MONDAY, timeZone: TZ }).map(({ start, end }) => [start, end]), [[480, 720], [840, 915]]);
  assert.deepEqual(professionalPeriods({ metadata: { ...CLINIC, ...metadata }, professionalId: "a", dateKey: "2030-01-08", timeZone: TZ }), []);
  const only = slots(metadata, { profissionais: [{ id: "a", nome: "Ana" }] }).slots.map((slot) => slot.label);
  assert.equal(only.at(-1), "14:00");
  assert.equal(slots(metadata).slots.find((slot) => slot.label === "16:00").profissional_id, "b");
});

test("folgas e férias bloqueiam só o profissional ausente", () => {
  const metadata = { ...CLINIC, profissionais_config: { a: { ausencias: [{ inicio: "2030-01-09", fim: "2030-01-05", motivo: "Férias" }] } } };
  assert.deepEqual(normalizeAbsences([{ inicio: "2030-01-09", fim: "2030-01-05" }, { inicio: "2030-02-01" }, { inicio: "x" }]).map(({ inicio, fim }) => [inicio, fim]), [["2030-01-05", "2030-01-09"], ["2030-02-01", "2030-02-01"]]);
  assert.ok(absenceForDate(professionalConfig(metadata, "a"), MONDAY));
  const at = (time) => dateFromClinicLocal(`${MONDAY}T${time}`, TZ);
  const working = (professionalId) => isProfessionalWorking({ metadata, professionalId, startDate: at("09:00"), endDate: at("10:00"), timeZone: TZ });
  assert.equal(working("a"), false);
  assert.equal(working("b"), true);
  assert.ok(slots(metadata).slots.every((slot) => slot.profissional_id === "b"));
  const alone = slots(metadata, { profissionais: [{ id: "a", nome: "Ana" }] });
  assert.equal(alone.slots.length, 0);
  assert.doesNotMatch(alone.message, /Férias/);
});

test("horário ocupado some da lista e passa para outro profissional livre", () => {
  const booking = (profissional_id) => ({ profissional_id, inicio: dateFromClinicLocal(`${MONDAY}T09:00`, TZ).toISOString(), fim: dateFromClinicLocal(`${MONDAY}T10:00`, TZ).toISOString() });
  assert.equal(slots({}, { bookings: [booking("a")] }).slots.find((slot) => slot.label === "09:00").profissional_id, "b");
  const labels = slots({}, { bookings: [booking("a"), booking("b")] }).slots.map((slot) => slot.label);
  assert.ok(!labels.includes("08:30") && !labels.includes("09:00") && !labels.includes("09:30") && labels.includes("10:00"));
});

test("antecedência e limite de dias definem a janela do site", () => {
  assert.deepEqual(onlineBookingRules({}), { antecedencia_horas: null, limite_dias: null });
  assert.deepEqual(onlineBookingRules({ agenda_online: { antecedencia_horas: "", limite_dias: "abc" } }), { antecedencia_horas: null, limite_dias: null });
  const base = onlineBookingWindow({ metadata: {}, now: NOW, timeZone: TZ });
  assert.deepEqual([base.firstDate, base.lastDate], ["2030-01-02", ""]);
  const strict = onlineBookingWindow({ metadata: { agenda_online: { antecedencia_horas: 48, limite_dias: 7 } }, now: NOW, timeZone: TZ });
  assert.deepEqual([strict.firstDate, strict.lastDate], ["2030-01-03", "2030-01-08"]);
  assert.equal(onlineBookingWindow({ metadata: { agenda_online: { antecedencia_horas: 2 } }, now: NOW, timeZone: TZ }).firstDate, "2030-01-01");
  assert.equal(slots({}, { lastDate: "2030-01-06" }).slots.length, 0);
  assert.equal(slots({}, { minStart: dateFromClinicLocal(`${MONDAY}T10:00`, TZ) }).slots[0].label, "10:30");
});

test("profissional oculto sai do site e procedimento não realizado é recusado", () => {
  assert.deepEqual(onlineProfessionals({ site_publico: { profissionais_ocultos: ["a"] } }, [{ id: "a" }, { id: "b" }]).map((item) => item.id), ["b"]);
  const config = professionalConfig({ profissionais_config: { a: { procedimentos: ["x", "x", ""] } } }, "a");
  assert.deepEqual(config.procedimentos, ["x"]);
  assert.equal(canPerformProcedures(config, ["x"]), true);
  assert.equal(canPerformProcedures(config, ["x", "y"]), false);
});

test("Agenda interna usa as mesmas regras e mantém editável o que já estava marcado", async () => {
  const actions = await source("src/app/dashboard/actions.js");
  const create = actions.slice(actions.indexOf("export async function createAgendamentoAction"), actions.indexOf("export async function updateAgendamentoAction"));
  const update = actions.slice(actions.indexOf("export async function updateAgendamentoAction"), actions.indexOf("export async function updateAgendamentoStatusAction"));
  assert.ok(create.indexOf("assertProfissionalAtende(") > 0 && create.indexOf("assertProfissionalAtende(") < create.indexOf("agenda_criar_agendamento_atomico_v2"));
  assert.match(update, /if \(scheduleChanged && status !== "cancelado"\) \{\s*assertProfissionalAtende\(/);
  assert.match(await source("src/app/dashboard/agenda/actions.js"), /requireClinicSection\("agenda"\)/);
});

test("ações novas de Profissionais exigem permissão antes de gravar", async () => {
  const actions = await source("src/app/dashboard/profissionais/actions.js");
  const schedule = actions.slice(actions.indexOf("export async function saveProfessionalScheduleAction"), actions.indexOf("export async function saveProfessionalFixedCommissionAction"));
  const commission = actions.slice(actions.indexOf("export async function saveProfessionalFixedCommissionAction"));
  assert.ok(schedule.indexOf('requireClinicSection("profissionais")') > 0 && schedule.indexOf('requireClinicSection("profissionais")') < schedule.indexOf(".update("));
  assert.ok(commission.indexOf('requireClinicCapability("financeiro", "comissoes")') > 0 && commission.indexOf('requireClinicCapability("financeiro", "comissoes")') < commission.indexOf(".update("));
  assert.doesNotMatch(actions, /formData\.get\("clinica_id"\)|text\(formData, "clinica_id"\)/);
});

test("comissão segue a mesma prioridade do banco e aceita valor fixo", () => {
  const rules = [
    { id: "geral", tipo: "percentual", percentual: 10, prioridade: 99 },
    { id: "prof", profissional_id: "a", tipo: "percentual", percentual: 30, prioridade: 1 },
    { id: "fixa", profissional_id: "a", tipo: "fixo", valor_fixo: 50, prioridade: 2 },
    { id: "proc", profissional_id: "a", procedimento_id: "x", tipo: "percentual", percentual: 40, prioridade: 0 },
    { id: "vencida", profissional_id: "a", tipo: "fixo", valor_fixo: 1, prioridade: 100, vigencia_fim: "2029-12-31" },
  ];
  const pick = (professionalId, procedureId) => commissionRuleFor(rules, { professionalId, procedureId, date: "2030-01-07" })?.id;
  assert.deepEqual([pick("a", "y"), pick("a", "x"), pick("b", "x")], ["fixa", "proc", "geral"]);
  assert.equal(commissionAmount(200, rules[2]), 50);
  assert.equal(commissionAmount(30, rules[2]), 30);
  assert.equal(commissionAmount(0, rules[2]), 0);
  assert.equal(commissionAmount(199.99, null, 25), 50);
});

test("busca de clientes ignora acento, máscara e maiúsculas", () => {
  const client = { nome: "José Conceição", telefone: "(71) 98888-7777", email: "Jose@Exemplo.test", cpf: "123.456.789-00" };
  for (const term of ["", "jose", "CONCEICAO", "71988", "8888-77", "exemplo.test", "456789"]) assert.equal(matchesClientSearch(client, term), true, term);
  for (const term of ["maria", "00001111", "77 maria"]) assert.equal(matchesClientSearch(client, term), false, term);
  assert.equal(isSameContact(client, { telefone: "+55 71 98888 7777" }), true);
  assert.equal(isSameContact(client, { email: " jose@exemplo.TEST " }), true);
  assert.equal(isSameContact(client, { telefone: "71900000000", email: "outro@exemplo.test" }), false);
  assert.equal(isSameContact({ telefone: null, email: null }, { telefone: "", email: "" }), false);
});

test("listas grandes são lidas até o fim e o erro não vira lista vazia", async () => {
  const all = Array.from({ length: 2300 }, (_, id) => ({ id }));
  const { data } = await readAllRows(() => ({ range: async (from, to) => ({ data: all.slice(from, to + 1), error: null }) }));
  assert.equal(data.length, 2300);
  const failed = await readAllRows(() => ({ range: async () => ({ data: null, error: { code: "X" } }) }));
  assert.equal(failed.error.code, "X");
});

test("Convertido mostra as mais recentes primeiro sem mexer nas outras etapas", () => {
  const items = [{ id: 1, won_at: "2030-01-01T00:00:00Z" }, { id: 2, won_at: "2030-01-03T00:00:00Z" }, { id: 3, won_at: "2030-01-02T00:00:00Z" }];
  assert.deepEqual(sortStageOpportunities(items, { tipo: "won" }).map((item) => item.id), [2, 3, 1]);
  assert.equal(sortStageOpportunities(items, { tipo: "open" }), items);
  assert.equal(crmContactReason({ metadata: { motivo_contato: " Quer agendar " } }), "Quer agendar");
  assert.equal(crmContactReason({}), "");
});

test("registro de exemplo cobre todos os campos das condições", () => {
  for (const definition of Object.values(EVENT_REGISTRY)) {
    const sampleSource = sampleSourceFor(definition.type);
    assert.ok(sampleSource, definition.type);
    const columns = sampleSource.columns.split(",");
    for (const field of definition.fields.filter((item) => !item.path.startsWith("event."))) {
      const [root, column] = field.path.split(".");
      assert.equal(root, sampleSource.key, field.path);
      assert.ok(columns.includes(column), field.path);
    }
  }
  assert.doesNotMatch(Object.values(SAMPLE_SOURCES).map((item) => item.columns).join(","), /observacoes|telefone|email|cpf/);
});

test("teste de automação responde conforme o registro escolhido", () => {
  const definition = { schemaVersion: 1, trigger: { type: "booking.created", reentry: "deny_self" }, conditions: { kind: "group", operator: "AND", conditions: [{ kind: "predicate", field: "booking.valor", operator: "greater_than", valueType: "money", value: "100" }] }, steps: [{ id: "n", type: "action", actionType: "internal.create_notification", params: { title: "T", message: "M" } }] };
  assert.equal(dryRunAutomation(definition, buildSampleContext("booking.created")).matched, false);
  assert.equal(dryRunAutomation(definition, buildSampleContext("booking.created", { valor: 250 })).matched, true);
  assert.equal(dryRunAutomation(definition, buildSampleContext("booking.created", { valor: 50 })).matched, false);
});

test("ordem das seções aceita só chaves conhecidas e completa as que faltam", () => {
  const defaults = PUBLIC_SITE_SECTIONS.map(([key]) => key);
  assert.deepEqual(normalizeSectionOrder(undefined), defaults);
  const custom = normalizeSectionOrder(["agendar", "servicos", "agendar", "invasora"]);
  assert.equal(custom.length, defaults.length);
  assert.ok(custom.indexOf("agendar") < custom.indexOf("servicos"));
  assert.deepEqual([...custom].sort(), [...defaults].sort());
});

test("prévia do site só abre com link assinado, da mesma clínica e dentro do prazo", async () => {
  const token = createSitePreviewToken("clinica-1", 1900000000000);
  assert.equal(isValidSitePreviewToken(token, "clinica-1", 1900000001000), true);
  assert.equal(isValidSitePreviewToken(token, "clinica-2", 1900000001000), false);
  assert.equal(isValidSitePreviewToken(token, "clinica-1", 1900000000000 + 25 * 3600000), false);
  assert.equal(isValidSitePreviewToken(token.replace(/.$/, (last) => last === "0" ? "1" : "0"), "clinica-1", 1900000001000), false);
  for (const invalid of ["", undefined, "1", ["x"]]) assert.equal(isValidSitePreviewToken(invalid, "clinica-1"), false);
  const page = await source("src/app/c/[slug]/page.js");
  assert.match(page, /if \(previewMode && !isValidSitePreviewToken\(query\?\.previa, clinic\.id\)\) notFound\(\)/);
  assert.doesNotMatch(page, /<PublicBookingForm[^>]*profissionais=\{profissionais\}/);
});

test("abrir o resumo não reinicia o relógio anti-robô do formulário", async () => {
  const guard = await source("src/components/public-site/public-form-guard.js");
  assert.match(guard, /startedAt\.current \|\|= String\(Date\.now\(\)\)/);
  assert.doesNotMatch(guard, /node\.value = String\(Date\.now\(\)\)/);
});
