import test from "node:test";
import assert from "node:assert/strict";
import { formatBillingDate, nextBillingAfterPayment } from "../src/lib/saas/subscription-lifecycle.mjs";

test("dia do pagamento não volta um dia no horário do Brasil", () => {
  for (const value of ["2026-12-25", "2026-12-25T00:00:00+00:00", "2026-12-25T00:00:00.000Z", "2026-12-25 00:00:00+00"]) {
    assert.equal(formatBillingDate(value), "25/12/2026");
  }
  assert.equal(formatBillingDate("2026-12-26T01:30:00Z"), "25/12/2026");
  assert.equal(formatBillingDate(null), "-");
});

test("depois de pagar, a próxima cobrança é a do mês seguinte e nunca volta", () => {
  assert.equal(nextBillingAfterPayment("2026-12-26", "2026-12-26"), "2027-01-26");
  assert.equal(nextBillingAfterPayment("2027-01-31"), "2027-02-28");
  assert.equal(nextBillingAfterPayment("2026-12-26", "2027-02-26"), "2027-02-26");
  assert.equal(nextBillingAfterPayment(null, "2027-01-26"), "2027-01-26");
});
