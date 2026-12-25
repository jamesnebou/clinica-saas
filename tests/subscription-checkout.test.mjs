import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { openInvoiceUrl } from "../src/lib/saas/subscription-lifecycle.mjs";

const read = (path) => readFile(new URL(`../${path}`, import.meta.url), "utf8");

test("leva para a primeira cobrança em aberto da Asaas", () => {
  assert.equal(openInvoiceUrl([
    { status: "PENDING", dueDate: "2027-01-26", invoiceUrl: "https://www.asaas.com/i/segunda" },
    { status: "RECEIVED", dueDate: "2026-11-26", invoiceUrl: "https://www.asaas.com/i/paga" },
    { status: "PENDING", dueDate: "2026-12-26", invoiceUrl: "https://www.asaas.com/i/primeira" },
  ]), "https://www.asaas.com/i/primeira");
  assert.equal(openInvoiceUrl([{ status: "PENDING", invoiceUrl: "https://sandbox.asaas.com/i/x" }]), "https://sandbox.asaas.com/i/x");
});

test("sem cobrança em aberto ou com link estranho, fica no painel", () => {
  for (const list of [null, [], [{ status: "CONFIRMED", invoiceUrl: "https://www.asaas.com/i/x" }], [{ status: "PENDING" }],
    [{ status: "PENDING", invoiceUrl: "https://asaas.com.golpe.test/i/x" }], [{ status: "PENDING", invoiceUrl: "http://www.asaas.com/i/x" }], [{ status: "PENDING", invoiceUrl: "lixo" }]]) {
    assert.equal(openInvoiceUrl(list), null);
  }
});

test("assinar abre o pagamento e o painel mostra o botão no topo", async () => {
  const action = await read("src/app/dashboard/assinatura/actions.js");
  const go = action.indexOf("if (checkoutUrl) redirect(checkoutUrl)");
  assert.ok(go > action.indexOf('eventName: "Subscribe"') && go < action.indexOf("redirect(`/dashboard/assinatura?ok=${createdSubscription"));
  const page = await read("src/app/dashboard/assinatura/page.js");
  assert.ok(page.indexOf("<PendingPaymentCard") < page.indexOf("Status atual"));
});
