import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { chargeNotice, isFutureRenewal } from "../src/lib/saas/subscription-lifecycle.mjs";

const now = new Date("2026-12-26T15:00:00Z");
const pending = (vencimento) => ({ status: "pendente", vencimento });

test("mensalidade seguinte de quem está em dia só aparece 3 dias antes, como lembrete", () => {
  for (const [date, kind] of [["2027-01-26", null], ["2026-12-30", null], ["2026-12-29", "lembrete"], ["2026-12-26", "lembrete"]]) {
    assert.equal(chargeNotice([pending(date)], "ativa", now)?.kind ?? null, kind, date);
  }
  assert.equal(isFutureRenewal({ status: "PENDING", vencimento: "2027-01-26" }, "ativa", now), true);
  assert.equal(isFutureRenewal({ status: "pago", vencimento: "2027-01-26" }, "ativa", now), false);
});

test("a contagem usa o dia do Brasil, não o do servidor", () => {
  assert.equal(chargeNotice([pending("2026-12-30")], "ativa", new Date("2026-12-27T01:00:00Z")), null);
  assert.equal(chargeNotice([pending("2026-12-30")], "ativa", new Date("2026-12-27T04:00:00Z")).kind, "lembrete");
});

test("primeiro pagamento e atraso continuam aparecendo na hora", () => {
  assert.equal(chargeNotice([pending("2027-01-26")], "pendente", now).kind, "pagamento");
  const overdue = { status: "vencido", vencimento: "2026-12-20" };
  assert.deepEqual(chargeNotice([pending("2027-01-20"), overdue], "atrasada", now), { kind: "vencido", charge: overdue });
  assert.equal(chargeNotice([overdue], "ativa", now).kind, "vencido");
  assert.equal(chargeNotice([{ status: "cancelado", vencimento: "2026-12-27" }], "ativa", now), null);
});

test("topo do sistema e Assinatura usam a mesma regra", () => {
  for (const file of ["src/app/dashboard/layout.js", "src/app/dashboard/assinatura/page.js"]) {
    assert.match(readFileSync(new URL(`../${file}`, import.meta.url), "utf8"), /chargeNotice\(/);
  }
});
