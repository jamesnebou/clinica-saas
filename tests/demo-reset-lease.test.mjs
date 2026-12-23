import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

import { DEMO_RESET_LEASE_MS, DEMO_RESET_MAX_WAIT_MS, DEMO_RESET_REUSE_MS, decideDemoReset, runSharedDemoReset } from "../src/lib/demo/reset-lease.mjs";

const iso = (ms) => new Date(ms).toISOString();

// Relógio virtual + gravação atômica, como o UPDATE condicional no banco.
function environment({ duration = 4000, failures = 0 } = {}) {
  const env = { clock: 1_000_000, lease: null, running: 0, maxRunning: 0, executions: 0, timers: [] };
  env.sleep = (ms) => new Promise((resolve) => env.timers.push({ at: env.clock + ms, resolve }));
  env.open = (mode = "visit") => runSharedDemoReset({
    mode, now: () => env.clock, sleep: env.sleep,
    readLease: async () => env.lease,
    claim: async (previous, lease) => {
      await Promise.resolve();
      if (env.lease?.token !== previous?.token) return null;
      env.lease = lease;
      return { id: "demo" };
    },
    execute: async () => {
      env.executions += 1; env.running += 1; env.maxRunning = Math.max(env.maxRunning, env.running);
      await env.sleep(duration);
      env.running -= 1;
      if (failures > 0) { failures -= 1; throw new Error("falha"); }
      return "ok";
    },
    settle: async (lease) => { if (env.lease.token === lease.token) env.lease = lease; },
  });
  env.advance = async (ms) => {
    const end = env.clock + ms;
    for (;;) {
      for (let i = 0; i < 40; i += 1) await Promise.resolve();
      env.timers.sort((a, b) => a.at - b.at);
      if (!env.timers.length || env.timers[0].at > end) break;
      const next = env.timers.shift(); env.clock = next.at; next.resolve();
    }
    env.clock = end;
  };
  return env;
}

test("aberturas simultâneas do demo fazem uma única restauração e todas entram", async () => {
  const env = environment();
  const visits = Promise.all([env.open(), env.open(), env.open(), env.open()]);
  await env.advance(10_000);
  const statuses = (await visits).map((item) => item.status).sort();
  assert.deepEqual(statuses, ["executed", "reused", "reused", "reused"]);
  assert.equal(env.executions, 1);
});

test("visita logo depois aproveita a restauração; mais tarde restaura de novo", async () => {
  const env = environment();
  const first = env.open(); await env.advance(4000); await first;
  assert.equal((await env.open()).status, "reused");
  await env.advance(DEMO_RESET_REUSE_MS + 1);
  const later = env.open(); await env.advance(5000);
  assert.equal((await later).status, "executed");
  assert.equal(env.executions, 2);
});

test("botão Restaurar nunca aproveita uma restauração que começou antes do pedido", async () => {
  const env = environment();
  const visit = env.open(); await env.advance(1000);
  const restores = Promise.all([env.open("restore"), env.open("restore")]);
  await env.advance(15_000); await visit;
  assert.deepEqual((await restores).map((item) => item.status).sort(), ["executed", "reused"]);
  assert.equal(env.executions, 2);
  assert.equal(env.maxRunning, 1);
});

test("se a restauração falha, quem estava esperando assume a vez", async () => {
  const env = environment({ failures: 1 });
  const results = Promise.allSettled([env.open(), env.open()]);
  await env.advance(15_000);
  const [first, second] = await results;
  assert.equal(first.status, "rejected");
  assert.equal(second.value.status, "executed");
  assert.equal(env.maxRunning, 1);
});

test("espera tem limite e uma vez abandonada expira", async () => {
  const env = environment();
  env.lease = { token: "abandonada", status: "running", started_at: iso(env.clock) };
  const visit = env.open(); await env.advance(DEMO_RESET_MAX_WAIT_MS + 1000);
  assert.equal((await visit).status, "timeout");
  await env.advance(DEMO_RESET_LEASE_MS);
  const next = env.open(); await env.advance(5000);
  assert.equal((await next).status, "executed");
});

test("registro ausente ou inválido não impede a restauração", () => {
  const options = { now: 1_000_000, requestedAt: 1_000_000 };
  for (const lease of [null, {}, { status: "running" }, { status: "done", finished_at: "x" }, { status: "failed", finished_at: iso(999_999) }]) {
    assert.equal(decideDemoReset(lease, options), "claim");
  }
});

test("a trava dura mais que as rotas do demo e a gravação da vez é condicional", async () => {
  const read = (path) => readFile(new URL(`../src/${path}`, import.meta.url), "utf8");
  for (const path of ["app/demo/route.js", "app/api/demo/reset/route.js", "app/login/page.js", "app/login-cliente/page.js"]) {
    const seconds = Number((await read(path)).match(/export const maxDuration = (\d+)/)?.[1]);
    assert.ok(seconds > 0 && seconds * 1000 < DEMO_RESET_LEASE_MS, path);
  }
  const service = await read("lib/demo/service.js");
  assert.match(service, /claim\.eq\("metadata->demo_reset->>token", previousToken\)/);
  assert.match(service, /claim\.is\("metadata->demo_reset->>token", null\)/);
});

test("nova oportunidade fecha a janela, avisa e atualiza o quadro", async () => {
  const [board, actions, page] = await Promise.all(["components/crm/crm-board.js", "app/dashboard/crm/actions.js", "app/dashboard/crm/page.js"]
    .map((path) => readFile(new URL(`../src/${path}`, import.meta.url), "utf8")));
  assert.match(board, /syncedOpportunities !== workspace\.opportunities/);
  assert.match(board, /disabled=\{saving\}/);
  assert.match(board, /role="status"/);
  assert.match(page, /key=\{workspace\.selectedPipelineId\}/);
  const create = actions.slice(actions.indexOf("export async function createCrmOpportunityAction"), actions.indexOf("export async function moveCrmOpportunityAction"));
  assert.doesNotMatch(create, /throw /);
  assert.match(create, /return \{ ok: false, error/);
});
