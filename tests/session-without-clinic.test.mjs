import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const read = (path) => readFile(new URL(`../${path}`, import.meta.url), "utf8");
const session = (await read("src/lib/auth/session.js")).replaceAll("\r\n", "\n");

function sessionModule(results, user = { id: "u1", email: "dona@exemplo.test" }) {
  let calls = 0;
  const table = (name) => {
    const chain = { select: () => chain, eq: () => chain, in: async () => ({ data: [], error: null }) };
    if (name === "usuarios_clinica") chain.order = async () => results[Math.min(calls++, results.length - 1)];
    return chain;
  };
  const supabase = { auth: { getUser: async () => ({ data: { user }, error: null }) }, from: table };
  const body = session.replace(/^import .*$/gm, "").replace(/^export /gm, "");
  const api = new Function("createClient", "cookies", "isInternalAdminEmail", "redirect", "setTimeout", "console",
    `${body}; return { getUserClinics, pathWithoutClinic };`)(
    async () => supabase, async () => ({ get: () => undefined }), (email) => email === "interno@exemplo.test",
    (path) => { throw new Error(path); }, (done) => done(), { error() {} });
  return { ...api, calls: () => calls };
}

const failure = { data: null, error: { code: "PGRST303" } };
const clinicRow = { data: [{ clinica_id: "c1", user_id: "u1", clinicas: { id: "c1" } }], error: null };

test("falha passageira depois de renovar a sessão não perde o negócio", async () => {
  const api = sessionModule([failure, clinicRow]);
  assert.equal((await api.getUserClinics()).activeClinic.id, "c1");
  assert.equal(api.calls(), 2);
});

test("falha que continua volta ao login, nunca ao onboarding", async () => {
  const api = sessionModule([failure]);
  assert.equal(api.pathWithoutClinic(await api.getUserClinics()), "/login-cliente?erro=sessao");
  assert.equal(api.calls(), 3);
});

test("conta nova segue para o onboarding e conta interna volta ao login", async () => {
  const empty = { data: [], error: null };
  const fresh = sessionModule([empty]);
  assert.equal(fresh.pathWithoutClinic(await fresh.getUserClinics()), "/onboarding");
  const internal = sessionModule([empty], { id: "a1", email: "interno@exemplo.test" });
  assert.equal(internal.pathWithoutClinic(await internal.getUserClinics()), "/login-cliente");
});

test("nenhuma tela manda para o onboarding sem passar pela decisão única", async () => {
  for (const path of ["src/app/dashboard/layout.js", "src/app/onboarding/page.js", "src/app/cadastro/page.js", "src/app/auth/leave-demo/route.js"]) {
    assert.match(await read(path), /pathWithoutClinic\(context\)/, path);
  }
  const action = await read("src/app/onboarding/actions.js");
  assert.ok(action.indexOf('if (memberships?.length) redirect("/dashboard")') < action.indexOf(".insert({"));
});

test("chave de cobrança recusada não aparece para o cliente", async () => {
  const source = (await read("src/app/dashboard/assinatura/actions.js")).replaceAll("\r\n", "\n");
  const body = source.slice(source.indexOf("function safeErrorMessage"), source.indexOf("function redirectSubscriptionError"));
  const safe = new Function("console", `${body}; return safeErrorMessage;`)({ error() {} });
  assert.match(safe({ name: "AsaasApiError", status: 401, message: "A chave de API fornecida é inválida" }), /nada foi cobrado/);
  assert.equal(safe({ name: "AsaasApiError", status: 400, message: "CPF inválido" }), "CPF inválido");
});
