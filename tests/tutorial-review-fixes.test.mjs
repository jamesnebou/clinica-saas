import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { evaluateConditionGroup } from "../src/lib/automations/conditions.mjs";
import { dryRunAutomation } from "../src/lib/automations/compiler.mjs";
import { normalizeDefinition } from "../src/lib/automations/core.mjs";
import { actionOptionLabel, automationEventLabel, RUN_STATUS_LABELS, stepLabel } from "../src/lib/automations/labels.mjs";
import { RUN_STATUSES } from "../src/lib/automations/core.mjs";
import { ACTION_REGISTRY } from "../src/lib/automations/registry/actions.mjs";
import { EVENT_REGISTRY } from "../src/lib/automations/registry/events.mjs";
import { normalizeOperatorType, OPERATOR_REGISTRY } from "../src/lib/automations/registry/operators.mjs";
import { validateAutomationDefinition } from "../src/lib/automations/validation.mjs";
import { dateFromClinicLocal, describeSchedule } from "../src/lib/clinic/schedule.js";
import { crmActivityTypeLabel, crmAppointmentStatusLabel, crmEventLabel } from "../src/lib/crm/core.mjs";
import { buildDemoDataset } from "../src/lib/demo/dataset.mjs";

const source = (path) => readFile(new URL(`../src/${path}`, import.meta.url), "utf8");

function definitionWithOperator(operator) {
  return {
    schemaVersion: 1,
    trigger: { type: "crm.opportunity.created", reentry: "deny_self" },
    conditions: { kind: "group", operator: "AND", conditions: [{ kind: "predicate", field: "opportunity.valor_estimado", operator, valueType: "money", value: "500" }] },
    steps: [{ id: "notify", type: "action", actionType: "internal.create_notification", params: { title: "Aviso", message: "Revise." } }],
  };
}

test("cada operador expõe o próprio código para a lista do editor", () => {
  for (const [type, operator] of Object.entries(OPERATOR_REGISTRY)) {
    assert.equal(operator.type, type);
    assert.equal(normalizeOperatorType(type), type);
    assert.equal(normalizeOperatorType(operator.label), type);
  }
  assert.equal(new Set(Object.values(OPERATOR_REGISTRY).map((item) => item.label)).size, Object.keys(OPERATOR_REGISTRY).length);
});

test("rascunho salvo com o rótulo do operador volta a ser válido", () => {
  const validation = validateAutomationDefinition(definitionWithOperator("Maior que"));
  assert.deepEqual(validation.errors, []);
  assert.equal(validation.definition.conditions.conditions[0].operator, "greater_than");
  assert.equal(evaluateConditionGroup(validation.definition.conditions, { opportunity: { valor_estimado: 900 } }), true);
  assert.equal(evaluateConditionGroup(validation.definition.conditions, { opportunity: { valor_estimado: 100 } }), false);
  assert.equal(normalizeDefinition(definitionWithOperator("eval")).conditions.conditions[0].operator, "eval");
  assert.equal(validateAutomationDefinition(definitionWithOperator("eval")).valid, false);
});

test("automações mostram nomes em português no lugar dos códigos", async () => {
  for (const event of Object.values(EVENT_REGISTRY)) assert.equal(automationEventLabel(event.type), event.label);
  for (const status of RUN_STATUSES) assert.ok(RUN_STATUS_LABELS[status], status);
  for (const action of Object.values(ACTION_REGISTRY)) {
    assert.equal(stepLabel({ step_type: "action", action_type: action.type }), action.label);
    for (const option of action.parameters.flatMap((item) => item.options || [])) assert.notEqual(actionOptionLabel(option), option);
  }
  const { timeline } = dryRunAutomation(definitionWithOperator("greater_than"), { opportunity: { valor_estimado: 900 } });
  assert.doesNotMatch(timeline.map((item) => item.message).join(" "), /crm\.opportunity|internal\.create/);

  const page = await source("app/dashboard/automacoes/page.js");
  assert.doesNotMatch(page, /Automation Worker|>Runs<|>Waits<|runs concluídos|pelo scheduler|Abrir builder/);
});

test("prazo da atividade do CRM é gravado no fuso da clínica", async () => {
  assert.equal(dateFromClinicLocal("2026-12-22T14:30", "America/Bahia").toISOString(), "2026-12-22T17:30:00.000Z");
  assert.equal(dateFromClinicLocal("2026-12-22T14:30", "America/Manaus").toISOString(), "2026-12-22T18:30:00.000Z");
  assert.equal(dateFromClinicLocal("", "America/Bahia"), null);

  const actions = await source("app/dashboard/crm/actions.js");
  assert.match(actions, /optionalClinicDeadline\(nullable\(fd, "due_at"\), timeZone\)/);
  assert.doesNotMatch(actions, /p_due_at: nullable/);
});

test("rótulos do CRM não expõem códigos internos", () => {
  for (const type of ["created", "opportunity_created", "opportunity_updated", "opportunity_won", "opportunity_lost", "stage_changed", "activity_created", "activity_completed", "legacy_backfilled"]) {
    assert.doesNotMatch(crmEventLabel(type), /_|created|changed|completed|updated/);
  }
  assert.equal(crmActivityTypeLabel("ligacao"), "Ligação");
  assert.equal(crmAppointmentStatusLabel("em_atendimento"), "Em atendimento");
  assert.equal(crmEventLabel("evento_novo"), "Evento novo");
});

test("botão de tema fica abaixo das janelas do painel", async () => {
  const css = await source("app/globals.css");
  const rule = css.slice(css.indexOf(".dashboard-theme-toggle {"));
  const toggle = Number(rule.match(/z-index:\s*(\d+)/)[1]);
  assert.ok(toggle > 30 && toggle < 50, `z-index ${toggle}`);
  const board = await source("components/crm/crm-board.js");
  for (const [, layer] of board.matchAll(/fixed inset-0 z-\[(\d+)\]/g)) assert.ok(Number(layer) > toggle);
});

test("cartão do funil não é esticado e só há uma rolagem automática", async () => {
  const board = await source("components/crm/crm-board.js");
  assert.match(board, /CSS\.Translate\.toString\(transform\)/);
  assert.doesNotMatch(board, /CSS\.Transform\.toString|scrollLeft/);
  assert.ok(Number(board.match(/CRM_AUTO_SCROLL = .*threshold: \{ x: ([\d.]+)/)[1]) <= 0.05);
});

test("profissional pode ser editado e só é excluído sem vínculos e com confirmação", async () => {
  const [actions, page, button] = await Promise.all([
    source("app/dashboard/actions.js"),
    source("app/dashboard/profissionais/page.js"),
    source("app/dashboard/profissionais/delete-profissional-button.js"),
  ]);
  const update = actions.slice(actions.indexOf("export async function updateProfissionalAction"), actions.indexOf("function redirectProfissionalVinculado"));
  assert.match(update, /\.eq\("id", id\)\s*\.eq\("clinica_id", clinicaId\)/);
  const remove = actions.slice(actions.indexOf("export async function deleteProfissionalAction"), actions.indexOf("export async function createProcedimentoAction"));
  assert.match(remove, /supabaseAdmin\s*\.from\("agendamentos"\)[\s\S]*\.eq\("clinica_id", clinicaId\)\s*\.eq\("profissional_id", id\)/);
  assert.ok(remove.indexOf("redirectProfissionalVinculado()") < remove.indexOf(".delete()"));
  assert.match(remove, /23503/);
  assert.match(page, /action=\{updateProfissionalAction\}/);
  assert.match(page, /params\?\.erro === "vinculos"/);
  assert.match(button, /window\.confirm/);
});

test("página pública descreve o horário configurado pela clínica", async () => {
  const day = (inicio, fim) => ({ ativo: true, periodos: [{ inicio, fim }] });
  const off = { ativo: false, periodos: [] };
  assert.equal(
    describeSchedule({ dias_config: { 0: off, 1: day("08:00", "18:00"), 2: day("08:00", "18:00"), 3: day("08:00", "18:00"), 4: day("08:00", "18:00"), 5: day("08:00", "17:00"), 6: off } }),
    "segunda a quinta, das 08:00 às 18:00; sexta, das 08:00 às 17:00",
  );
  assert.equal(
    describeSchedule({ dias_config: { 0: off, 1: { ativo: true, periodos: [{ inicio: "08:00", fim: "12:00" }, { inicio: "14:00", fim: "18:00" }] }, 2: off, 3: day("09:00", "13:00"), 4: off, 5: off, 6: day("09:00", "13:00") } }),
    "segunda, das 08:00 às 12:00 e das 14:00 às 18:00; quarta, das 09:00 às 13:00; sábado, das 09:00 às 13:00",
  );
  assert.equal(describeSchedule({ dias_config: { 0: off, 1: off, 2: off, 3: off, 4: off, 5: off, 6: off } }), "");
  const page = await source("app/c/[slug]/page.js");
  assert.doesNotMatch(page, /dàs|no CRM da clínica/);
  assert.match(await source("app/c/[slug]/booking-form.js"), /totals\.deposit > 0 \? "Confirmar e pagar sinal" : "Confirmar agendamento"/);
});

test("Agendar do CRM leva o cliente e a oportunidade para a agenda", async () => {
  const [page, actions] = await Promise.all([source("app/dashboard/agenda/page.js"), source("app/dashboard/actions.js")]);
  assert.match(page, /name="cliente_id" defaultValue=\{selectedClient\}/);
  assert.match(page, /clientes\.some\(\(item\) => item\.id === requestedClient\)/);
  const link = actions.slice(actions.indexOf("async function authorizedBookingOpportunity"), actions.indexOf("async function linkAgendamentoToOpportunity"));
  assert.match(link, /\.eq\("clinica_id", clinicaId\)\s*\.eq\("id", opportunityId\)\s*\.eq\("cliente_id", clienteId\)/);
  assert.doesNotMatch(page, /Inicio"|duracao do|"Concluido"|label="Observacoes"/);
});

test("demo não anuncia atividade concluída nem repete motivos de perda", () => {
  const tables = buildDemoDataset({ clinicId: "11111111-1111-4111-8111-111111111111", userId: "22222222-2222-4222-8222-222222222222", now: new Date("2026-12-22T15:00:00Z") }).tables;
  const activities = new Map(tables.crm_activities.map((item) => [item.opportunity_id, item]));
  for (const opportunity of tables.crm_oportunidades) {
    const pending = activities.get(opportunity.id)?.status === "pending";
    assert.equal(Boolean(opportunity.next_activity_at), pending, opportunity.titulo);
  }
  assert.deepEqual(tables.crm_lost_reasons.map((item) => item.nome), ["Preço", "Sem interesse agora"]);
});

test("procedimento só é excluído sem vínculos e com confirmação, e Editar abre o formulário", async () => {
  const [actions, page, buttons] = await Promise.all([
    source("app/dashboard/actions.js"),
    source("app/dashboard/procedimentos/page.js"),
    source("app/dashboard/procedimentos/procedimento-buttons.js"),
  ]);
  const remove = actions.slice(actions.indexOf("export async function deleteProcedimentoAction"), actions.indexOf("function produtoPayload"));
  assert.match(remove, /supabaseAdmin\s*\.from\("agendamentos"\)[\s\S]*\.eq\("clinica_id", clinicaId\)\s*\.eq\("procedimento_id", id\)/);
  assert.ok(remove.indexOf("redirectProcedimentoVinculado()") < remove.indexOf(".delete()"));
  assert.match(remove, /23503/);
  assert.match(page, /params\?\.erro === "vinculos"/);
  assert.doesNotMatch(page, /deleteProcedimentoAction|href=\{`#editar-/);
  assert.match(buttons, /window\.confirm/);
  assert.match(buttons, /details\.open = true/);
});

test("escolher o procedimento na Agenda preenche o valor, com promoção e centavos", async () => {
  const [page, fields] = await Promise.all([
    source("app/dashboard/agenda/page.js"),
    source("app/dashboard/agenda/schedule-fields.js"),
  ]);
  assert.match(page, /Number\(item\.preco_promocional \?\? item\.preco \?\? 0\)/);
  assert.match(fields, /onChange=\{\(event\) => chooseProcedure\(event\.target\.value\)\}/);
  assert.match(fields, /name="valor" type="number" step="0\.01" value=\{value\}/);
});
