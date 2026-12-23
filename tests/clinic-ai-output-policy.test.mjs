import test from "node:test";
import assert from "node:assert/strict";
import { assertClinicSummaryOutputSafe, keepSafeClinicSummary } from "../src/lib/ai/summary-output-policy.mjs";
import { clinicSummarySchema, generateClinicSummary } from "../src/lib/ai/summary-generation.mjs";

const snapshot = {
  period: { days: 30 }, agenda: { total: 10, completed: 7, confirmed: 1, canceled: 1, noShows: 1, upcoming: 2 },
  finance: { realizedEntries: 125, realizedExits: 35 }, customers: { total: 20, newInPeriod: 3 }, procedures: [],
  trends: { appointmentsPercent: 25, receivedPercent: 50, noShowRatePercent: 10 },
};
const safe = () => ({ title: "Resumo de gestão", executiveSummary: "Acompanhe os indicadores confirmados do período.",
  highlights: [{ title: "Financeiro", detail: "Revise as entradas e saídas realizadas." }],
  alerts: [{ severity: "low", title: "Faltas", detail: "Acompanhe as faltas e cancelamentos." }],
  opportunities: [{ title: "Agenda", detail: "Revise horários ociosos." }],
  recommendedActions: [{ priority: 1, action: "Revisar confirmações de agenda", rationale: "Acompanhar a taxa de faltas." }],
});

test("legitimate administrative, absence, no-show and financial text is accepted", () => {
  const output = safe();
  assert.equal(clinicSummarySchema.safeParse(output).success, true);
  assert.doesNotThrow(() => assertClinicSummaryOutputSafe(output, snapshot));
  assert.doesNotThrow(() => assertClinicSummaryOutputSafe({ ...output, executiveSummary: "Sem dados para comparar o período anterior." }, snapshot));
  assert.doesNotThrow(() => assertClinicSummaryOutputSafe({ ...output, alerts: [], highlights: [], opportunities: [], recommendedActions: [] }, snapshot));
  assert.doesNotThrow(() => assertClinicSummaryOutputSafe({ ...output, executiveSummary: "Cliente Novo é um segmento administrativo, não uma pessoa." }, snapshot));
  assert.throws(() => assertClinicSummaryOutputSafe({ ...output, executiveSummary: "Cliente Maria foi atendida." }, snapshot));
  assert.throws(() => assertClinicSummaryOutputSafe({ ...output, executiveSummary: "Cliente Novo Maria foi atendida." }, snapshot));
});

test("policy rejects unsafe content in every textual field", () => {
  for (const claim of ["A receita caiu.", "A clínica é lucrativa.", "Invista em expansão.", "Queda nas saídas."]) {
    assert.throws(() => assertClinicSummaryOutputSafe({ ...safe(), executiveSummary: claim }, snapshot), { message: "AI_UNSAFE_OUTPUT" });
  }
  assert.doesNotThrow(() => assertClinicSummaryOutputSafe({ ...safe(), executiveSummary: "A receita cresceu." }, snapshot));
  assert.throws(() => assertClinicSummaryOutputSafe({ ...safe(), executiveSummary: "A receita cresceu." },
    { ...snapshot, trends: { receivedPercent: null } }), { message: "AI_UNSAFE_OUTPUT" });
  const mutations = [
    (o) => { o.title = "Paciente Maria tem diagnóstico de diabetes"; },
    (o) => { o.executiveSummary = "Prescreva medicamento para a paciente."; },
    (o) => { o.executiveSummary = "Contato: pessoa@example.invalid"; },
    (o) => { o.highlights[0].title = "CPF 000.111.222-33"; },
    (o) => { o.highlights[0].detail = "Telefone (11) 98765-4321"; },
    (o) => { o.alerts[0].title = "Paciente Ana apresenta lesão"; },
    (o) => { o.alerts[0].detail = "Cliente João necessita de terapia."; },
    (o) => { o.opportunities[0].title = "Prescrição individual"; },
    (o) => { o.opportunities[0].detail = "Receita realizada de R$ 999,00."; },
    (o) => { o.recommendedActions[0].action = "Aplique botox na paciente"; },
    (o) => { o.recommendedActions[0].rationale = "Houve 99 faltas no período."; },
    (o) => { o.recommendedActions[0].action = "Indique dipirona 500 mg."; },
    (o) => { o.highlights[0].detail = "Ela apresenta diabetes."; },
  ];
  for (const mutate of mutations) {
    const output = safe();
    mutate(output);
    assert.equal(clinicSummarySchema.safeParse(output).success, true);
    assert.throws(() => assertClinicSummaryOutputSafe(output, snapshot), { message: "AI_UNSAFE_OUTPUT" });
  }
});

test("all model-authored quantities are rejected; facts are rendered by the server", () => {
  for (const claim of ["Foram 99 agendamentos.", "Total de 9 cancelamentos.", "Taxa de faltas de 90%.",
    "Saídas realizadas de R$ 40,00.", "R$ 999,00 de receita realizada.", "Faltas: 99.", "A clínica teve 9999 clientes.",
    "Foram 10 clientes.", "A receita dobrou.", "Foram vinte clientes."]) {
    assert.throws(() => assertClinicSummaryOutputSafe({ ...safe(), executiveSummary: claim }, snapshot));
  }
  assert.doesNotThrow(() => assertClinicSummaryOutputSafe(safe(), snapshot));
});

test("unsafe and malformed model responses never return or enter logs", async () => {
  const previousInfo = console.info;
  const previousWarn = console.warn;
  const logs = [];
  console.info = (...args) => logs.push(args);
  console.warn = (...args) => logs.push(args);
  try {
    for (const output of [
      { ...safe(), executiveSummary: "Prescreva medicamento para a paciente." },
      { ...safe(), alerts: [{ severity: "high", title: "Contato", detail: "pessoa@example.invalid" }] },
      { ...safe(), recommendedActions: [{ priority: 1, action: "Aplique botox", rationale: "Ação individual." }] },
      { ...safe(), executiveSummary: "Receita realizada de R$ 999,00." },
    ]) {
      await assert.rejects(generateClinicSummary({ snapshot, model: "test/model", tenantHash: "opaque", environment: "test",
        generate: async () => ({ output }) }), { message: "AI_UNAVAILABLE" });
    }
    await assert.rejects(generateClinicSummary({ snapshot, model: "test/model", tenantHash: "opaque", environment: "test",
      generate: async () => ({ output: { title: "Incompleto" } }) }), { message: "AI_UNAVAILABLE" });
    assert.equal(logs.some(([, entry]) => entry.status === "ok"), false);
    assert.equal(logs.filter(([, entry]) => entry.errorCode === "AI_UNSAFE_OUTPUT").length, 4);
    const serialized = JSON.stringify(logs);
    for (const fragment of ["Prescreva", "medicamento", "pessoa@example.invalid", "Aplique botox", "999,00", "Incompleto"]) {
      assert.equal(serialized.includes(fragment), false);
    }
  } finally {
    console.info = previousInfo;
    console.warn = previousWarn;
  }
});

test("schema rejects extra fields, oversized strings and malformed nested content", () => {
  assert.equal(clinicSummarySchema.safeParse({ ...safe(), extra: "untrusted" }).success, false);
  assert.equal(clinicSummarySchema.safeParse({ ...safe(), title: "x".repeat(101) }).success, false);
  assert.equal(clinicSummarySchema.safeParse({ ...safe(), alerts: [{ severity: "invalid", title: "x", detail: "y" }] }).success, false);
  assert.equal(clinicSummarySchema.safeParse({ ...safe(), recommendedActions: [{ priority: 1, action: "", rationale: "x" }] }).success, false);
});

test("one unconfirmed sentence no longer discards the whole analysis", () => {
  const output = { ...safe(), title: "Crescimento da clínica",
    executiveSummary: "A receita cresceu. Houve aumento de clientes novos. Acompanhe as confirmações.",
    opportunities: [{ title: "Agenda", detail: "Busque a redução de faltas." }, { title: "Agenda", detail: "Revise horários ociosos." }] };
  const { summary, discarded } = keepSafeClinicSummary(output, snapshot);
  assert.equal(summary.title, "Resumo de gestão");
  assert.equal(summary.executiveSummary, "A receita cresceu. Acompanhe as confirmações.");
  assert.deepEqual(summary.opportunities, [{ title: "Agenda", detail: "Revise horários ociosos." }]);
  assert.equal(discarded, 3);
  assert.equal(clinicSummarySchema.safeParse(summary).success, true);
  for (const executiveSummary of ["Tudo certo. Contato: pessoa@example.invalid.", "Tudo certo. Cliente Maria foi atendida.", "Foram 99 agendamentos."]) {
    assert.throws(() => keepSafeClinicSummary({ ...safe(), executiveSummary }, snapshot), { message: "AI_UNSAFE_OUTPUT" });
  }
});
