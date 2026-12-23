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
