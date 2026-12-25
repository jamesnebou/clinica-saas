import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { describeLock, lockedSectionCapability } from "../src/lib/saas/plan-entitlements.mjs";

const read = async (path) => (await readFile(new URL(`../${path}`, import.meta.url), "utf8")).replaceAll("\r\n", "\n");
const clinic = (plano, extra = {}) => ({ id: "a", plano, plan_entitlements_mode: "catalog_v1", plan_entitlements_version: 1, ...extra });
const sections = ["dashboard", "agenda", "clientes", "prontuario", "profissionais", "procedimentos", "financeiro", "assinatura", "usuarios", "configuracoes", "crm", "bi", "whatsapp", "automacoes", "produtos", "pedidos"];
const locked = (item) => sections.filter((section) => lockedSectionCapability(item, section));

test("cada plano tranca só o que não inclui", () => {
  assert.deepEqual(locked(clinic("starter")), ["crm", "bi", "whatsapp", "automacoes", "produtos", "pedidos"]);
  assert.deepEqual(locked(clinic("growth")), ["produtos", "pedidos"]);
  assert.deepEqual(locked(clinic("premium")), []);
});

test("vitalício, demonstração, plano antigo e falha de leitura não trancam", () => {
  for (const mode of ["unlimited_lifetime", "internal_full_access", null, undefined]) {
    assert.deepEqual(locked(clinic("starter", { plan_entitlements_mode: mode })), []);
  }
  assert.deepEqual(locked(clinic("ilimitado")), []);
  assert.deepEqual(locked(null), []);
});

test("popup informa o plano e o preço atual", () => {
  const lock = describeLock("ecommerce", { plans: [{ slug: "premium", nome: "Premium", preco_mensal: 397 }], canUpgrade: true });
  assert.equal(lock.planName, "Premium");
  assert.match(lock.price, /397,00/);
  assert.equal(describeLock("crm").price, null);
  assert.equal(describeLock("crm").canUpgrade, false);
});

test("a tela também é bloqueada, não só o menu", async () => {
  const session = await read("src/lib/auth/session.js");
  const guard = session.slice(session.indexOf("export async function requireClinicSection"), session.indexOf("export async function resolveClinicPlanEntitlements"));
  assert.ok(guard.indexOf("canAccessSection(") < guard.indexOf("lockedSectionCapability(activeClinic, section)"));
  assert.match(guard, /if \(missingCapability\) redirect\(/);
  const nav = await read("src/components/app-shell/sidebar-nav.js");
  assert.equal(nav.match(/if \(item\.lock\) return/g).length, 2);
});
