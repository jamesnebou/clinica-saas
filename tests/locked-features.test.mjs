import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { buildPlanCards, describeLock, lockedSectionCapability } from "../src/lib/saas/plan-entitlements.mjs";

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

test("popup compara os planos com o que cada um tem e o preço atual", () => {
  const plans = [
    { slug: "premium", nome: "Premium", preco_mensal: 397, limite_usuarios: 15 },
    { slug: "starter", nome: "Starter", preco_mensal: 69, limite_usuarios: 1 },
    { slug: "ilimitado", nome: "Ilimitado", preco_mensal: 0 },
  ];
  const cards = buildPlanCards(plans, "starter");
  assert.deepEqual(cards.map((card) => [card.slug, card.current]), [["starter", true], ["premium", false]]);
  assert.match(cards[0].price, /69/);
  assert.equal(cards[0].limits[0], "1 usuário");
  assert.ok(cards[1].highlights.includes("Lojinha, pedidos e estoque"));
  const lock = describeLock("ecommerce", { cards, canUpgrade: true });
  assert.deepEqual([lock.planSlug, lock.planName], ["premium", "Premium"]);
  assert.equal(describeLock("crm").canUpgrade, false);
});

test("cor da marca usada nos botões do site está definida", async () => {
  assert.match(await read("src/app/globals.css"), /--nexawi-primary: #[0-9a-f]{6};/);
});

test("a tela também é bloqueada, não só o menu", async () => {
  const session = await read("src/lib/auth/session.js");
  const guard = session.slice(session.indexOf("export async function requireClinicSection"), session.indexOf("export async function resolveClinicPlanEntitlements"));
  assert.ok(guard.indexOf("canAccessSection(") < guard.indexOf("lockedSectionCapability(activeClinic, section)"));
  assert.match(guard, /if \(missingCapability\) redirect\(/);
  const nav = await read("src/components/app-shell/sidebar-nav.js");
  assert.equal(nav.match(/if \(item\.lock\) return/g).length, 2);
});
