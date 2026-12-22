import test from "node:test";
import assert from "node:assert/strict";
import { registerHooks } from "node:module";

const state = { effective: ["agenda", "financeiro", "clientes", "procedimentos"], plan: {}, overrides: [], error: null,
  planError: false, segmentError: false, queried: [], strictPlan: false, strictCapabilities: false };
globalThis.__aiSources = state;
const fake = new Map([
  ["@/lib/auth/permissions", `export const canAccessSection = (role, section, membership) => role === 'owner'
    || (role === 'admin' && (!membership.permissoes?.secoes || membership.permissoes.secoes.includes(section)));
    export const sectionHasCapability = (section, effective) => effective?.includes(section) === true;`],
  ["@/lib/saas/plans", `export const getClinicPlan = async (_clinic, { strict }) => {
    globalThis.__aiSources.strictPlan = strict;
    if (globalThis.__aiSources.planError) throw new Error('AI_DATA_UNAVAILABLE');
    return globalThis.__aiSources.plan;
  };`],
  ["@/lib/segments/service", `export const getClinicCapabilities = async ({ overrides, strict }) => {
    globalThis.__aiSources.strictCapabilities = strict;
    if (globalThis.__aiSources.segmentError) throw new Error('AI_DATA_UNAVAILABLE');
    return { effective: globalThis.__aiSources.effective.filter((capability) =>
      !overrides.some((item) => item.capability === capability && item.habilitada === false)) };
  };`],
]);
registerHooks({ resolve(specifier, context, nextResolve) {
  if (fake.has(specifier)) return { url: `data:text/javascript,${encodeURIComponent(fake.get(specifier))}`, shortCircuit: true };
  return nextResolve(specifier, context);
} });

const { createClinicAiSourceGuard } = await import("../src/lib/ai/source-access.js");
const clinic = { id: "clinic-a" };
const context = (role = "owner", status = "ativa", userId = "user-a") => ({
  user: { id: userId }, activeClinic: { id: clinic.id, status },
  memberships: [{ clinica_id: clinic.id, user_id: "user-a", ativo: true, papel: role }],
});
const supabase = { from(table) {
  assert.equal(table, "clinica_capability_overrides");
  return { select() { return this; }, eq(key, value) {
    state.queried.push([key, value]);
    return Promise.resolve({ data: state.overrides, error: state.error });
  } };
} };
test.after(() => { delete globalThis.__aiSources; });

test("source guard requires active exact membership and known sources", async () => {
  const allowed = await createClinicAiSourceGuard({ context: context(), clinic, supabase });
  assert.equal(allowed(["agenda", "financeiro"]), true);
  assert.equal(allowed(["unknown"]), false);
  assert.equal(allowed([]), false);
  assert.deepEqual(state.queried.at(-1), ["clinica_id", clinic.id]);
  assert.equal(state.strictPlan, true);
  assert.equal(state.strictCapabilities, true);
  for (const invalid of [context("owner", "inativa"), context("owner", "ativa", "user-b"),
    { ...context(), activeClinic: { id: "clinic-b", status: "ativa" } }]) {
    const guard = await createClinicAiSourceGuard({ context: invalid, clinic, supabase });
    assert.equal(guard(["agenda"]), false);
  }
});

test("owner does not bypass plan capabilities or an explicit clinic override", async () => {
  state.effective = ["agenda", "clientes", "procedimentos"];
  let guard = await createClinicAiSourceGuard({ context: context(), clinic, supabase });
  assert.equal(guard(["financeiro"]), false);
  assert.equal(guard(["clientes"]), true);
  state.effective = ["agenda", "financeiro", "clientes", "procedimentos"];
  state.overrides = [{ capability: "clientes", habilitada: false }];
  guard = await createClinicAiSourceGuard({ context: context(), clinic, supabase });
  assert.equal(guard(["clientes"]), false);
  assert.equal(guard(["agenda", "clientes"]), false);
  state.overrides = [];
});

test("individual permissions and failed override query deny by default", async () => {
  const limited = context("admin");
  limited.memberships[0].permissoes = { secoes: ["agenda"] };
  let guard = await createClinicAiSourceGuard({ context: limited, clinic, supabase });
  assert.equal(guard(["agenda"]), true);
  assert.equal(guard(["financeiro"]), false);
  state.error = { code: "TEST_ERROR" };
  guard = await createClinicAiSourceGuard({ context: context(), clinic, supabase });
  assert.equal(guard(["agenda"]), false);
  state.error = null;
  state.planError = true;
  await assert.rejects(createClinicAiSourceGuard({ context: context(), clinic, supabase }), { message: "AI_DATA_UNAVAILABLE" });
  state.planError = false;
  state.segmentError = true;
  await assert.rejects(createClinicAiSourceGuard({ context: context(), clinic, supabase }), { message: "AI_DATA_UNAVAILABLE" });
  state.segmentError = false;
});
