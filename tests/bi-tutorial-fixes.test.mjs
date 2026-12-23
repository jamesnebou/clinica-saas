import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { buildCrmFunnel, crmStatusForStage } from "../src/lib/domain/bi-crm-core.mjs";
import { goalDefinition, goalResult, goalType, groupGoals } from "../src/lib/domain/bi-goals-core.mjs";
import { appointmentFilterScope, removeExternalPayments, scopeAppointmentRevenue, timelineTotals } from "../src/lib/domain/bi-revenue-core.mjs";
import { buildDemoDataset } from "../src/lib/demo/dataset.mjs";

const source = (path) => readFile(new URL(`../src/${path}`, import.meta.url), "utf8");
const stages = [
  { id: "new", pipeline_id: "p", ordem: 10, tipo: "open", semantic_key: "new" },
  { id: "eval", pipeline_id: "p", ordem: 40, tipo: "open", semantic_key: "evaluation_scheduled" },
  { id: "custom", pipeline_id: "p", ordem: 45, tipo: "open", semantic_key: null },
  { id: "neg", pipeline_id: "p", ordem: 50, tipo: "open", semantic_key: "negotiation" },
  { id: "won", pipeline_id: "p", ordem: 60, tipo: "won", semantic_key: "won" },
  { id: "lost", pipeline_id: "p", ordem: 70, tipo: "lost", semantic_key: "lost" },
];
const quantities = (rows) => Object.fromEntries(rows.map((row) => [row.status, row.quantidade]));

test("filtro de atendimento tira da receita os pagamentos sem atendimento", () => {
  assert.equal(appointmentFilterScope({}), "none");
  assert.equal(appointmentFilterScope({ origem: "google", canal: "ads", crmStatus: "lead" }), "none");
  assert.equal(appointmentFilterScope({ formaPagamento: "pix" }), "payment");
  assert.equal(appointmentFilterScope({ formaPagamento: "pix", profissional: "p1" }), "appointments");
  const summary = { previsto: 1000, recebido: 900, atendimentos: 4 };
  assert.deepEqual(scopeAppointmentRevenue(summary, 300, "appointments"), { previsto: 1000, recebido: 600, atendimentos: 4, pendente: 400, ticket_medio: 150 });
  const byPayment = scopeAppointmentRevenue(summary, 300, "payment");
  assert.equal(byPayment.recebido, 900);
  assert.equal(byPayment.pendente, 400);
  assert.equal(scopeAppointmentRevenue({ previsto: 0, recebido: 0, atendimentos: 0 }, 0).ticket_medio, 0);
  assert.deepEqual(timelineTotals([{ previsto: 0.1, recebido: 0.2 }, { previsto: 0.2, recebido: 0.1 }]), { previsto: 0.3, recebido: 0.3 });
});

test("receita por forma de pagamento desconta os pagamentos sem atendimento", () => {
  const rows = [{ forma: "pix", recebido: 500, registros: 3 }, { forma: "cartao", recebido: 200, registros: 1 }, { forma: "não informada", recebido: 80, registros: 1 }];
  assert.deepEqual(removeExternalPayments(rows, [{ forma_pagamento: "pix", valor_pago: 400 }, { forma_pagamento: null, valor_pago: 80 }, { forma_pagamento: "cartao", valor_pago: 0 }]),
    [{ forma: "cartao", recebido: 200, registros: 1 }, { forma: "pix", recebido: 100, registros: 2 }]);
});

test("funil conta quem chegou até cada etapa e nunca passa de 100%", () => {
  const rows = [
    { id: "1", stage_id: "new", status: "lead", valor_estimado: 100 },
    { id: "2", stage_id: "eval", status: "lead", valor_estimado: 100 },
    { id: "3", stage_id: "custom", status: "lead", valor_estimado: 100 },
    ...["4", "5", "6", "7", "8"].map((id) => ({ id, stage_id: "won", status: "convertido", valor_estimado: 100 })),
    { id: "9", stage_id: "lost", status: "perdido", valor_estimado: 100 },
    { id: "10", stage_id: "lost", status: "perdido", valor_estimado: 100 },
    { id: "11", stage_id: null, status: "em_negociacao", valor_estimado: 100 },
  ];
  const funnel = buildCrmFunnel(rows, stages, new Map([["9", "neg"]]));
  assert.deepEqual(quantities(funnel), { lead: 11, avaliacao_marcada: 9, em_negociacao: 7, convertido: 5, perdido: 2 });
  assert.equal(funnel[0].valor, 1100);
  for (let index = 1; index < 4; index += 1) assert.ok(funnel[index].quantidade <= funnel[index - 1].quantidade);
});

test("situação da oportunidade segue a etapa em que ela foi criada", async () => {
  assert.deepEqual(stages.map(crmStatusForStage), ["lead", "avaliacao_marcada", "lead", "em_negociacao", "convertido", "perdido"]);
  for (const path of ["app/dashboard/crm/actions.js", "app/c/[slug]/actions.js"]) assert.match(await source(path), /syncOpportunityStatusWithStage\(/);
});

test("metas: no-show é limite, as demais crescem até o objetivo", () => {
  assert.equal(goalResult("no_show", 4, 10).state, "within_limit");
  assert.equal(goalResult("no_show", 10, 10).state, "within_limit");
  assert.deepEqual(goalResult("no_show", 12, 10), { state: "above_limit", percentage: 120, bar: 100 });
  assert.equal(goalResult("no_show", 0, 0).state, "within_limit");
  assert.equal(goalResult("no_show", 1, 0).state, "above_limit");
  assert.deepEqual(goalResult("receita", 15000, 30000), { state: "in_progress", percentage: 50, bar: 50 });
  assert.deepEqual(goalResult("receita", 45000, 30000), { state: "reached", percentage: 150, bar: 100 });
  assert.equal(goalResult("ocupacao", null, 50).state, "unavailable");
});

test("metas são agrupadas por datas e profissional, e nomes antigos continuam valendo", () => {
  const groups = groupGoals([
    { id: "a", periodo_inicio: "2026-12-01", periodo_fim: "2026-12-31" },
    { id: "b", periodo_inicio: "2026-12-01", periodo_fim: "2026-12-31", profissional_id: null },
    { id: "c", periodo_inicio: "2026-12-01", periodo_fim: "2026-12-31", profissional_id: "p1" },
    { id: "d", periodo_inicio: "2026-11-01", periodo_fim: "2026-11-30" },
  ]);
  assert.deepEqual(groups.map((group) => group.goals.map((goal) => goal.id)), [["a", "b"], ["c"], ["d"]]);
  assert.equal(goalType("faturamento"), "receita");
  assert.equal(goalType("agendamentos"), "atendimentos");
  assert.equal(goalDefinition("faturamento").label, "Receita recebida");
});

test("metas do demo usam tipos que o BI calcula", () => {
  const dataset = buildDemoDataset({ clinicId: "00000000-0000-4000-8000-000000000001", userId: "00000000-0000-4000-8000-000000000002", now: new Date("2026-12-23T12:00:00Z") });
  assert.deepEqual(dataset.tables.metas_clinica.map((goal) => goal.tipo), ["receita", "atendimentos"]);
});

test("links de detalhe levam o período e os gráficos de receita têm espaço para o eixo", async () => {
  const [dashboard, details] = await Promise.all([source("components/bi/bi-dashboard.js"), source("app/dashboard/bi/detalhes/page.js")]);
  assert.doesNotMatch(dashboard, /href="\/dashboard\/bi\/detalhes/);
  assert.equal(dashboard.match(/detailHref\("/g).length, 4);
  assert.doesNotMatch(dashboard, /left: -18/);
  assert.match(details, /\/dashboard\/bi\?\$\{backQuery\}/);
});
