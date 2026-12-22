import test from "node:test";
import assert from "node:assert/strict";
import { registerHooks } from "node:module";

const state = { results: {} };
globalThis.__aiStrictCapabilities = state;

const client = `export const createClient = async () => globalThis.__aiStrictCapabilities.client;
  export const supabaseAdmin = globalThis.__aiStrictCapabilities.client;`;
const fake = new Map([
  ["@/lib/supabase/server", client],
  ["@/lib/supabase/admin", client],
  ["@/lib/saas/plan-entitlements.mjs", "export const isFullAccessClinic = () => false;"],
  ["@/lib/segments/registry", `export const isSupportedSegment = () => true;
    export const getSegmentDefinition = () => ({ name: 'Estética' });
    export const getCapabilitiesForSegments = () => ['agenda'];
    export const getTerminologyForSegments = () => ({});`],
  ["@/lib/domain/segment-core.mjs", `export const resolvePrimarySegment = () => 'estetica';
    export const resolveCapabilities = ({ segmentCapabilities }) => segmentCapabilities;`],
]);
registerHooks({ resolve(specifier, context, nextResolve) {
  if (fake.has(specifier)) return { url: `data:text/javascript,${encodeURIComponent(fake.get(specifier))}`, shortCircuit: true };
  return nextResolve(specifier, context);
} });

state.client = { from(table) {
  const query = {
    select() { return this; }, eq() { return this; }, order() { return this; },
    maybeSingle() { return Promise.resolve(state.results[table]); },
    then(resolve, reject) { return Promise.resolve(state.results[table]).then(resolve, reject); },
  };
  return query;
} };
const { getClinicPlan } = await import("../src/lib/saas/plans.js");
const { getClinicSegments, getClinicCapabilities } = await import("../src/lib/segments/service.js");
test.after(() => { delete globalThis.__aiStrictCapabilities; });

test("AI strict plan lookup denies missing or failed plan while legacy callers retain fallback", async () => {
  state.results.planos_sistema = { data: null, error: { code: "TEST" } };
  await assert.rejects(getClinicPlan({ plano: "starter" }, { strict: true }), { message: "AI_DATA_UNAVAILABLE" });
  state.results.planos_sistema = { data: null, error: null };
  await assert.rejects(getClinicPlan({ plano: "starter" }, { strict: true }), { message: "AI_DATA_UNAVAILABLE" });
  assert.equal((await getClinicPlan({ plano: "starter" })).slug, "starter");
});

test("AI strict segment lookup rejects query failures rather than assuming legacy capabilities", async () => {
  state.results.clinica_segmentos = { data: null, error: { code: "TEST" } };
  state.results.clinicas = { data: { metadata: {} }, error: null };
  await assert.rejects(getClinicSegments("clinic-a", state.client, { strict: true }), { message: "AI_DATA_UNAVAILABLE" });
  state.results.clinica_segmentos = { data: [], error: null };
  state.results.clinicas = { data: null, error: { code: "TEST" } };
  await assert.rejects(getClinicCapabilities({ clinic: { id: "clinic-a" }, plan: {}, overrides: [], client: state.client, strict: true }),
    { message: "AI_DATA_UNAVAILABLE" });
  state.results.clinicas = { data: { metadata: {} }, error: null };
  const capabilities = await getClinicCapabilities({ clinic: { id: "clinic-a" }, plan: {}, overrides: [], client: state.client, strict: true });
  assert.deepEqual(capabilities.effective, ["agenda"]);
});
