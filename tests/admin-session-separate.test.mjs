import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { ADMIN_SESSION_OPTIONS, isAdminSessionPath } from "../src/lib/supabase/admin-session.mjs";

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8").replaceAll("\r\n", "\n");

test("só o painel interno usa a sessão do admin", () => {
  for (const path of ["/dashboard-admin", "/dashboard-admin/leads", "/admin/configuracoes", "/login", "/login?next=/dashboard-admin", "/login/nova-senha"]) assert.equal(isAdminSessionPath(path), true, path);
  for (const path of ["/", "/dashboard", "/dashboard/notificacoes", "/login-cliente", "/login-cliente/nova-senha", "/cadastro", "/administrar", undefined]) assert.equal(isAdminSessionPath(path), false, String(path));
  assert.doesNotMatch(ADMIN_SESSION_OPTIONS.cookieOptions.name, /^sb-/);
});

test("quem protege o admin lê a sessão do admin, e a clínica continua na dela", () => {
  const session = read("src/lib/auth/session.js");
  const guard = session.slice(session.indexOf("export async function requireInternalAdmin"));
  assert.match(guard, /await getCurrentAdmin\(\)/);
  assert.match(guard, /isInternalAdminUser\(user\)/);
  assert.match(session, /getUserClinics\(\) \{\n  const supabase = await createClient\(\);\n  const user = await getCurrentUser\(\);/);
  assert.match(read("src/app/dashboard-admin/leads/exportar/route.js"), /await getCurrentAdmin\(\)/);
  assert.match(read("src/proxy.js"), /isAdminSessionPath\(request\.nextUrl\.pathname\) \? ADMIN_SESSION_OPTIONS/);
});
