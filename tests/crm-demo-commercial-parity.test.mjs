import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { runInNewContext } from "node:vm";
import * as crm from "../src/lib/crm/core.mjs";
import * as schedule from "../src/lib/clinic/schedule.js";
import { buildDemoDataset } from "../src/lib/demo/dataset.mjs";

const require = createRequire(import.meta.url);
const ts = require("typescript");
const read = (path) => readFileSync(new URL("../" + path, import.meta.url), "utf8");
const cache = new Map();
function load(path, privateNames, mocks) {
  const key = path + privateNames;
  if (!cache.has(key)) {
    cache.set(key, ts.transpileModule(read(path) + "\nexport {" + privateNames + "};", {
      fileName: path, compilerOptions: { jsx: ts.JsxEmit.ReactJSX, module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
    }).outputText);
  }
  const exports = {};
  runInNewContext(cache.get(key), { exports, URLSearchParams, require: (name) => {
    if (Object.hasOwn(mocks, name)) return mocks[name];
    if (name.startsWith("@/")) return {};
    return require(name);
  } });
  return exports;
}
function walk(element) {
  if (Array.isArray(element)) return element.flatMap(walk);
  return element == null ? [] : [element, ...walk(element.props?.children)];
}
const demoId = "11111111-1111-4111-8111-111111111111";
const demo = buildDemoDataset({ clinicId: demoId, userId: "22222222-2222-4222-8222-222222222222", now: new Date("2026-12-22T15:00:00Z") }).tables;
const commercial = { id: "op-b", clinica_id: "clinic-b", cliente_id: "client-b", procedimento_id: "procedure-b", stage_id: "stage-b" };
for (const [kind, item, zone, reasons] of [
  ["demo", demo.crm_oportunidades[0], "America/Bahia", demo.crm_lost_reasons],
  ["commercial", commercial, "America/Manaus", [{ id: "price", nome: "Preço" }]],
]) {
  test(kind + ": shared CRM drawer, clock, drop target, labels and booking link", () => {
    const hooks = { ...require("react"), useContext: () => zone, useState: (v) => [v, () => {}] };
    const dnd = { ...require("@dnd-kit/core"), useDraggable: () => ({ isDragging: true, transform: { x: 300, y: -19, scaleX: 1.1, scaleY: 25.8 } }),
      pointerWithin: () => [], rectIntersection: () => [{ id: "wrong" }] };
    const board = load("src/components/crm/crm-board.js", "OpportunityCard, OpportunityDrawer, crmCollisionDetection", {
      react: hooks, "@dnd-kit/core": dnd, "@/lib/crm/core.mjs": crm,
    });
    const date = schedule.optionalClinicDeadline("2026-12-23T22:00", zone);
    const external = { ...item, next_activity_at: date };
    const stage = { id: item.stage_id, nome: "Etapa", probabilidade: 50 };
    const card = board.OpportunityCard({ item: external, stage });
    assert.equal(card.props.style.transform, undefined);
    assert.ok(walk(card).some(node => typeof node === "string" && node.includes("22:00")));
    assert.equal(board.crmCollisionDetection({ pointerCoordinates: { x: -10, y: -10 } }).length, 0);
    assert.equal(board.crmCollisionDetection({ pointerCoordinates: null })[0].id, "wrong");
    let closed = false;
    const related = { opportunity_id: item.id };
    const tree = walk(board.OpportunityDrawer({ item, stages: [stage], members: [], procedures: [], tags: [], opportunityTags: [],
      lostReasons: reasons, events: [{ ...related, id: "e", event_type: "stage_changed" }],
      activities: [{ ...related, id: "a", tipo: "follow_up" }], appointments: [{ ...related, agendamento_id: "b", agendamentos: { status: "concluido" } }],
      onClose: () => { closed = true; } }));
    tree.find(n => n.props?.["aria-label"] === "Fechar").props.onClick();
    assert.ok(closed);
    assert.equal(tree[0].props["data-crm-overlay"], "");
    assert.match(read("src/app/globals.css"), /body:has\(\[data-crm-overlay\]\) \.dashboard-theme-toggle\s*\{\s*visibility: hidden/);
    for (const label of ["Etapa alterada", "Concluído", "Follow-up"]) assert.ok(tree.includes(label), label);
    assert.equal(tree.filter(n => n.type === "option" && n.props.children === "Preço").length, 1);
    const link = new URL(tree.find(n => n.props?.href?.startsWith("/dashboard/agenda?")).props.href, "https://example.invalid");
    assert.equal(link.searchParams.get("cliente_id"), item.cliente_id);
    assert.equal(link.searchParams.get("crm_oportunidade_id"), item.id);
    assert.equal(link.searchParams.get("procedimento_id"), item.procedimento_id || "");
    assert.equal(crm.calculateCrmMetrics([item], [stage], [
      { status: "pending", due_at: date }, { status: "completed", due_at: date },
    ], new Date("2027-01-01T00:00Z")).overdueActivities, 1);
  });

  test(kind + ": Agenda uses only options returned for the authenticated clinic", async () => {
    const activeClinic = { id: item.clinica_id, metadata: { timezone: zone } };
    const proc = item.procedimento_id || "procedure-a";
    const data = { clientes: [{ id: item.cliente_id }], procedimentos: [{ id: proc, preco: 180 }], profissionais: [], agendamentos: [] };
    const db = { from(table) {
      assert.ok(Object.hasOwn(data, table));
      const query = { select: () => query, eq: (k,v) => { if (k === "clinica_id") assert.equal(v, activeClinic.id); return query; },
        order: () => query, gte: () => query, lt: () => query, data: data[table] };
      return query;
    } };
    const { AgendaScheduleFields } = load("src/app/dashboard/agenda/schedule-fields.js", "", {
      react: { ...require("react"), useState: (v) => [v, () => {}], useEffect: () => {}, useRef: () => ({ current: null }) }, "./actions": {},
    });
    const page = load("src/app/dashboard/agenda/page.js", "", {
      "./schedule-fields": { AgendaScheduleFields },
      "@/lib/auth/session": { requireClinicSection: async (section) => { assert.equal(section, "agenda"); return { activeClinic, memberships: [] }; } },
      "@/lib/auth/permissions": { getCurrentMembership: () => null, canAccessSection: () => true },
      "@/lib/clinic/schedule": schedule, "@/lib/supabase/server": { createClient: async () => db },
      "../actions": {}, "@/lib/segments/service": { getPrimaryClinicSegment: async () => ({ labels: { profissional: "Profissional", procedimento: "Procedimento" } }) },
    }).default;
    for (const valid of [true, false]) {
      const pageTree = walk(await page({ searchParams: { cliente_id: valid ? item.cliente_id : "foreign-client", procedimento_id: valid ? proc : "foreign-procedure", crm_oportunidade_id: item.id } }));
      const fields = pageTree.find(n => n.type === AgendaScheduleFields);
      const tree = [...pageTree, ...walk(AgendaScheduleFields(fields.props))];
      assert.equal(tree.find(n => n.props?.name === "cliente_id" && n.props.required).props.defaultValue, valid ? item.cliente_id : "");
      assert.equal(tree.find(n => n.props?.name === "procedimento_id" && n.props.required).props.value, valid ? proc : "");
      assert.equal(tree.find(n => n.props?.name === "valor").props.value, valid ? "180" : "0");
      assert.equal(tree.some(n => n.props?.name === "crm_oportunidade_id"), valid);
      assert.ok(tree.some(n => typeof n === "string" && n.includes("duração do procedimento")));
    }
  });

  test(kind + ": CRM link is checked against membership, clinic and client before a reservation", async () => {
    const activeClinic = { id: item.clinica_id };
    const formData = new FormData();
    formData.set("crm_oportunidade_id", item.id);
    const db = { from(table) {
      assert.equal(table, "crm_oportunidades");
      const filters = {};
      const q = { select: () => q, eq(k, v) { filters[k] = v; return q; }, maybeSingle() {
        assert.deepEqual(Object.keys(filters).sort(), ["cliente_id", "clinica_id", "id"]);
        return { data: Object.entries(filters).every(([key, value]) => item[key] === value) ? { id: item.id } : null };
      } };
      return q;
    } };
    const auth = { requireClinicSection: async (section) => { assert.equal(section, "crm"); return { activeClinic }; } };
    const actions = load("src/app/dashboard/actions.js", "authorizedBookingOpportunity", {
      "@/lib/auth/session": auth, "@/lib/clinic/schedule": schedule, "next/navigation": { redirect: () => { throw new Error("blocked"); } },
    });
    const args = { supabase: db, clinicaId: activeClinic.id, clienteId: item.cliente_id, formData };
    assert.equal(await actions.authorizedBookingOpportunity(args), item.id);
    await assert.rejects(actions.authorizedBookingOpportunity({ ...args, clienteId: "outro" }), /blocked/);
    await assert.rejects(actions.authorizedBookingOpportunity({ ...args, clinicaId: "outra" }), /Negócio inválido/);
    auth.requireClinicSection = async () => { throw new Error("sem permissão"); };
    await assert.rejects(actions.authorizedBookingOpportunity(args), /sem permissão/);
  });
}

test("only the exact candidate branch opts out of Vercel Git deployments", () => {
  assert.deepEqual(JSON.parse(read("vercel.json")).git.deploymentEnabled, { "integration/intelligence-release-candidate": false });
});
