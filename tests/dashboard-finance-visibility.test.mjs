import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

test("overview shows money only to who can open Financeiro", async () => {
  const page = await readFile(new URL("../src/app/dashboard/page.js", import.meta.url), "utf8");
  assert.match(page, /const canSeeFinance = canAccessSection\(membership\?\.papel, "financeiro", membership\)/);
  // Remove cada trecho condicionado ao Financeiro; não pode sobrar valor na tela.
  const view = page.slice(page.indexOf("<PageHeader"))
    .replace(/\{canSeeFinance \? `[\s\S]*?` : ""\}/g, "")
    .replace(/\{canSeeFinance \? <>[\s\S]*?<\/> : null\}/g, "")
    .replace(/\{canSeeFinance \? <Card[\s\S]*?<\/Card> : null\}/g, "")
    .replace(/\{canSeeFinance \? <div[\s\S]*?<\/div> : null\}/g, "")
    .replace(/\{canSeeFinance \? <Link[\s\S]*?<\/Link> : null\}/g, "");
  assert.match(view, /Status da agenda/);
  assert.match(view, /Próximos agendamentos/);
  assert.doesNotMatch(view, /formatMoney|formatShortMoney|financeCards|dashboard\/financeiro|item\.valor/);
});

test("agenda and notifications keep each price but show totals only to who can open Financeiro", async () => {
  const agenda = await readFile(new URL("../src/app/dashboard/agenda/page.js", import.meta.url), "utf8");
  const notifications = await readFile(new URL("../src/app/dashboard/notificacoes/page.js", import.meta.url), "utf8");
  for (const page of [agenda, notifications]) assert.match(page, /const canSeeFinance = canAccessSection\(membership\?\.papel, "financeiro", membership\)/);
  for (const [page, total] of [[agenda, "formatMoney(faturamentoPrevisto)"], [agenda, "formatMoney(total)"],
    [notifications, "formatMoney(recebido)"], [notifications, "formatMoney(pendente)"]]) {
    const lines = page.split("\n").filter((line) => line.includes(total));
    assert.equal(lines.length, 1, total);
    assert.match(lines[0], /canSeeFinance \?/, total);
  }
  assert.match(agenda, /\{formatMoney\(item\.valor\)\}<span className="mobile-more"> · recebido \{formatMoney\(item\.valor_pago\)\}/);
  assert.match(notifications, /Sinal: \{formatMoney\(item\.valor_sinal\)\}/);
});

test("team and store pages hide revenue sums but keep each sale", async () => {
  const team = await readFile(new URL("../src/app/dashboard/profissionais/page.js", import.meta.url), "utf8");
  const orders = await readFile(new URL("../src/app/dashboard/pedidos/page.js", import.meta.url), "utf8");
  for (const page of [team, orders]) assert.match(page, /const canSeeFinance = canAccessSection\(membership\?\.papel, "financeiro", membership\)/);
  const view = team.slice(team.indexOf("Equipe cadastrada"))
    .replace(/\{canSeeFinance \? <>[\s\S]*?<\/> : null\}/g, "")
    .replace(/\{canSeeFinance \? <div[\s\S]*?<\/div> : null\}/g, "");
  assert.doesNotMatch(view, /money\((?:metrics|data)\./);
  assert.match(view, /money\(agendamento\.valor\)/);
  assert.equal(orders.match(/money\(revenue\)/g).length, 1);
  assert.match(orders, /canSeeFinance \? \[CreditCard, "Receita paga em 30 dias", money\(revenue\)\]/);
  assert.match(orders, /\{money\(order\.total\)\}/);
});
