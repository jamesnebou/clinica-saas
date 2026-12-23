import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const read = (path) => readFile(new URL(`../${path}`, import.meta.url), "utf8");

test("database finance access knows exactly the sections used by the screens", async () => {
  const sql = await read("supabase/migrations/20261223120000_finance_access_follows_sections.sql");
  const permissions = await read("src/lib/auth/permissions.js");
  const labels = permissions.slice(permissions.indexOf("ACCESS_SECTION_LABELS = ["), permissions.indexOf("];", permissions.indexOf("ACCESS_SECTION_LABELS = [")));
  const screens = [...labels.matchAll(/\["([a-z]+)",/g)].map(([, name]) => name).sort();
  const list = sql.match(/\?\| array\[([\s\S]*?)\]/)[1];
  assert.ok(screens.length > 10);
  assert.deepEqual([...list.matchAll(/'([a-z]+)'/g)].map(([, name]) => name).sort(), screens);
});

test("both finance helpers use the shared rule and nothing is granted to the browser", async () => {
  const sql = await read("supabase/migrations/20261223120000_finance_access_follows_sections.sql");
  assert.match(sql, /^begin;[\s\S]*commit;\s*$/);
  assert.equal(sql.match(/and app_private\.finance_permitido_por_secoes\(uc\.papel,uc\.permissoes\)/g).length, 2);
  assert.match(sql, /revoke all on function app_private\.finance_permitido_por_secoes\(text, jsonb\) from public, anon, authenticated/);
  assert.doesNotMatch(sql, /\b(?:grant|drop|delete|truncate)\b/i);
});
