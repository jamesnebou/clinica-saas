import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import test from "node:test";

const sql = readFileSync(new URL("../docs/supabase-cron/ligar.sql", import.meta.url), "utf8");

test("agendador do Supabase so chama rotinas que existem e exigem o segredo", () => {
  const jobs = [...sql.matchAll(/call_app_cron\('([a-z-]+)'\)/g)].map((match) => match[1]);
  assert.deepEqual(jobs, ["notifications", "automations", "meta-capi"]);
  for (const job of jobs) {
    const route = new URL(`../src/app/api/cron/${job}/route.js`, import.meta.url);
    assert.ok(existsSync(route));
    assert.match(readFileSync(route, "utf8"), /isCronRequestAuthorized\(request\)/);
  }
});

test("agendador le endereco e segredo do Vault e ninguem de fora pode dispara-lo", () => {
  assert.match(sql, /vault\.decrypted_secrets where name = 'nexawi_cron_secret'/);
  assert.match(sql, /revoke all on function app_private\.call_app_cron\(text\) from public, anon, authenticated, service_role/);
  assert.doesNotMatch(sql, /https:\/\/[a-z]+\.|create_secret/);
});

test("agendador nao duplica as reservas da loja nem apaga historico de outro sistema", () => {
  assert.doesNotMatch(sql, /expirar_pedidos_loja\(/);
  assert.match(sql, /delete from cron\.job_run_details where .*jobname like 'nexawi-%'/);
});
