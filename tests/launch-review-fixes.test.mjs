import assert from "node:assert/strict";
import { readFile, readdir } from "node:fs/promises";
import test from "node:test";
import { agingBucket, receivableStatus } from "../src/lib/finance/core.mjs";
import { newOperationKey, operationKey } from "../src/lib/finance/operation-key.mjs";
import { dateFromClinicLocal, formatClinicMoment, todayInClinic, validDateKey } from "../src/lib/clinic/schedule.js";

const root = new URL("../src/", import.meta.url);
const source = async (path) => (await readFile(new URL(path, root), "utf8")).replaceAll("\r\n", "\n");

async function files(directory) {
  const entries = await readdir(new URL(directory, root), { recursive: true, withFileTypes: true });
  return entries.filter((entry) => entry.isFile() && entry.name.endsWith(".js"))
    .map((entry) => `${entry.parentPath || entry.path}/${entry.name}`);
}

test("o botão de envio trava enquanto o formulário é processado", async () => {
  const buttons = await source("components/app-shell/form-buttons.js");
  assert.match(buttons, /const \{ pending \} = useFormStatus\(\)/);
  assert.match(buttons, /disabled=\{disabled \|\| pending\}/);
  assert.match(await source("components/app-shell/ui.js"), /export \{ SubmitButton \} from "\.\/form-buttons"/);
});

test("nenhum formulário de ação do painel usa botão de envio sem trava", async () => {
  for (const path of await files("app/dashboard/")) {
    const content = await readFile(path, "utf8");
    for (const form of content.match(/<form(?=[^>]*\saction=\{[A-Za-z]+\})[\s\S]*?<\/form>/g) || []) {
      for (const button of form.match(/<button[\s\S]*?<\/button>/g) || []) {
        assert.match(button, /type="button"/, `${path}: ${button.slice(0, 120)}`);
      }
    }
  }
});

test("pagamentos usam a chave do formulário e recusam envio sem chave válida", async () => {
  const actions = await source("app/dashboard/financeiro/actions.js");
  assert.doesNotMatch(actions, /randomUUID/);
  assert.equal(actions.match(/operationKey\(fd\.get\("operation_key"\)\)/g).length, 6);
  const forms = [["receber", 2], ["pagar", 2], ["movimentacoes", 1], ["comissoes", 1]];
  for (const [page, total] of forms) {
    const content = await source(`app/dashboard/financeiro/${page}/page.js`);
    assert.equal(content.match(/name="operation_key" value=\{newOperationKey\(\)\}/g).length, total, page);
  }
  const key = newOperationKey();
  assert.equal(operationKey(key), key);
  assert.notEqual(newOperationKey(), key);
  for (const invalid of [null, "", "abc", `${key}x`]) assert.throws(() => operationKey(invalid), /Atualize a página/);
});

test("sair encerra só o aparelho atual, e trocar a senha encerra todos", async () => {
  const actions = await source("app/login/actions.js");
  assert.match(actions, /function signOutAction[\s\S]*?signOut\(\{ scope: "local" \}\)/);
  assert.equal(actions.match(/scope: "global" \}\);\n\s+redirect\("\/login(-cliente)?\?senha=alterada"\)/g).length, 2);
  assert.match(await source("app/auth/leave-demo/route.js"), /signOut\(\{ scope: "local" \}\)/);
  for (const directory of ["app/", "lib/"]) {
    for (const path of await files(directory)) assert.doesNotMatch(await readFile(path, "utf8"), /auth\.signOut\(\)/, path);
  }
});

test("exclusões sem volta pedem confirmação", async () => {
  const cases = [["agenda/page.js", "deleteAgendamentoAction"], ["clientes/page.js", "deleteClienteAction"], ["clientes/[id]/page.js", "deleteClienteFotoAction"], ["produtos/page.js", "deleteProdutoAction"], ["pedidos/page.js", "requestStoreOrderRefundAction"], ["bi/page.js", "deleteBIGoalAction"]];
  for (const [page, action] of cases) {
    const content = await source(`app/dashboard/${page}`);
    assert.ok(new RegExp(`<ConfirmActionForm message=.+ action=\\{${action}\\}`).test(content), action);
    assert.ok(!content.includes(`<form action={${action}}`), action);
  }
});

test("cliente ou produto com vínculos recebe aviso em vez de erro", async () => {
  const actions = await source("app/dashboard/actions.js");
  for (const path of ["clientes", "produtos"]) {
    assert.match(actions, new RegExp(`error\\?\\.code === "23503"\\) \\{\\n\\s+redirectWithMessage\\("/dashboard/${path}", "vinculos"`));
  }
});

test("erros e páginas inexistentes aparecem em português", async () => {
  for (const path of ["app/error.js", "app/global-error.js", "app/dashboard/error.js"]) assert.match(await source(path), /Não foi possível/);
  assert.match(await source("app/not-found.js"), /Página não encontrada/);
  for (const path of await files("app/dashboard/")) assert.doesNotMatch(await readFile(path, "utf8"), /Apli(que|cação das) (as )?migrations/, path);
});

test("horários usam o fuso da clínica", () => {
  assert.match(formatClinicMoment("2026-12-23T13:00:00Z"), /10:00/);
  assert.match(formatClinicMoment("2026-12-23T13:00:00Z", "America/Manaus"), /09:00/);
  assert.equal(formatClinicMoment(null), "-");
  assert.equal(dateFromClinicLocal("2026-12-23T10:00", "America/Bahia").toISOString(), "2026-12-23T13:00:00.000Z");
});

test("depois das 21h, hoje continua sendo hoje", () => {
  assert.equal(todayInClinic({}, new Date("2027-01-01T01:30:00Z")), "2026-12-31");
  assert.equal(todayInClinic({ metadata: { timezone: "America/Manaus" } }, new Date("2027-01-01T03:30:00Z")), "2026-12-31");
  assert.equal(receivableStatus({ valor_total: 10, vencimento: "2020-01-01" }), "vencido");
  assert.equal(agingBucket("2999-01-01"), "a_vencer");
});

test("nenhuma tela do painel calcula o dia atual em UTC", async () => {
  for (const directory of ["app/", "lib/"]) {
    for (const path of await files(directory)) assert.doesNotMatch(await readFile(path, "utf8"), /new Date\(\)\.toISOString\(\)\.slice\(0, ?(7|10)\)/, path);
  }
});

test("datas impossíveis no endereço são ignoradas", async () => {
  assert.equal(validDateKey("2026-12-31"), "2026-12-31");
  for (const invalid of ["2026-13-45", "2026-02-30", "", null, "31/12/2026"]) assert.equal(validDateKey(invalid), "");
  assert.match(await source("app/dashboard/agenda/page.js"), /validDateKey\(requestedDate\) \|\| dateKeyInTimeZone/);
  assert.match(await source("lib/finance/service.js"), /\(0\[1-9\]\|1\[0-2\]\)/);
});

test("o último dia do mês entra no extrato", async () => {
  assert.match(await source("lib/finance/service.js"), /TIMESTAMP_COLUMNS\.has\(dateColumn\) \? `\$\{end\}T23:59:59\.999`/);
  assert.match(await source("app/dashboard/financeiro/export/route.js"), /`\$\{period\.end\}T23:59:59\.999`/);
});

test("fechar o tour do Demo é lembrado", async () => {
  assert.match(await source("components/demo/demo-guided-tour.js"), /function close\(\) \{\n\s+try \{ window\.localStorage\.setItem\("nexawi_demo_tour_complete", "1"\)/);
});
