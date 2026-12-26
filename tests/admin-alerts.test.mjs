import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import webpush from "web-push";
import { bookingNotice, clinicPushKey, clinicPushPrefix, leadNotice, normalizeSubscription, pushDeviceKey, vapidKeysFrom } from "../src/lib/admin/push-core.mjs";

const read = (file) => readFileSync(new URL(`../${file}`, import.meta.url), "utf8");
const device = webpush.generateVAPIDKeys();
const sub = (endpoint) => ({ endpoint, keys: { p256dh: device.publicKey, auth: "AAAAAAAAAAAAAAAAAAAAAA" } });

test("chave dos avisos é estável, válida e não expõe o segredo", () => {
  const keys = vapidKeysFrom("segredo-de-teste-com-tamanho");
  assert.deepEqual(keys, vapidKeysFrom("segredo-de-teste-com-tamanho"));
  assert.notEqual(keys.publicKey, vapidKeysFrom("outro-segredo-de-teste-aqui").publicKey);
  assert.equal(vapidKeysFrom(""), null);
  const request = webpush.generateRequestDetails(sub("https://fcm.googleapis.com/fcm/send/abc"), "oi", { vapidDetails: { subject: "https://clinicas.nexawi.com.br", ...keys } });
  assert.match(request.headers.Authorization, /^vapid /);
  assert.ok(request.body.length > 0);
});

test("servidor só envia para serviços de aviso dos navegadores", () => {
  for (const good of ["https://fcm.googleapis.com/fcm/send/a", "https://updates.push.services.mozilla.com/wpush/v2/a", "https://web.push.apple.com/a", "https://wns2-par02p.notify.windows.com/w/?token=a"]) assert.ok(normalizeSubscription(sub(good)), good);
  for (const bad of ["http://fcm.googleapis.com/a", "https://169.254.169.254/a", "https://fcm.googleapis.com.evil.com/a", "https://evilpush.apple.com.br/a", "https://fcm.googleapis.com:8443/a", "https://u@fcm.googleapis.com/a", ""]) assert.equal(normalizeSubscription(sub(bad)), null, bad);
  assert.equal(normalizeSubscription({ endpoint: "https://fcm.googleapis.com/a" }), null);
  assert.match(pushDeviceKey("https://fcm.googleapis.com/a"), /^admin_push:[0-9a-f]{40}$/);
});

test("quem volta também gera aviso e cada tipo tem seu título", () => {
  assert.equal(leadNotice({ nome: "Ana" }), "Novo contato: Ana");
  assert.equal(leadNotice({ nome: "Ana" }, "retorno"), "Voltou a procurar: Ana");
  assert.match(read("src/app/api/public/marketing-leads/route.js"), /id: known\.id[\s\S]{0,200}"retorno"/);
  assert.match(read("src/app/cadastro/actions.js"), /"cadastro"\)/);
});

test("ações de aviso exigem administrador", () => {
  const source = read("src/app/dashboard-admin/alert-actions.js");
  for (const body of source.split("export async function ").slice(1)) assert.match(body, /await requireInternalAdmin\(\)/);
});

test("app instala com ícones que existem e sem guardar dados no aparelho", () => {
  for (const name of ["nexawi", "nexawi-admin"]) {
    const manifest = JSON.parse(read(`public/${name}.webmanifest`));
    assert.equal(manifest.display, "standalone");
    for (const icon of manifest.icons) assert.ok(existsSync(new URL(`../public${icon.src}`, import.meta.url)), icon.src);
  }
  // Com o site inteiro no app do admin, o celular não deixa instalar o da clínica.
  assert.equal(JSON.parse(read("public/nexawi-admin.webmanifest")).scope, "/dashboard-admin");
  assert.doesNotMatch(read("public/sw.js"), /caches|"fetch"/);
});

test("aviso do agendamento traz nome e horário do negócio, sem procedimento nem telefone", () => {
  const booking = { id: "b1", nome: "Juliana  Reis", telefone: "77999990000", data_hora: "2027-01-08T17:00:00Z", pagamento_status: "sem_sinal", payload: { procedimentos: [{ nome: "Microderme" }] } };
  const notice = bookingNotice(booking, "America/Sao_Paulo");
  assert.equal(notice.body, "Juliana Reis, sexta-feira, 08/01 às 14:00.");
  assert.match(bookingNotice(booking, "America/Manaus").body, /13:00/);
  assert.match(bookingNotice({ ...booking, pagamento_status: "pendente" }, "America/Sao_Paulo").body, /Aguardando o sinal\.$/);
  assert.doesNotMatch(JSON.stringify(notice), /Microderme|77999990000/);
});

test("aparelho é separado por negócio e a permissão vale a cada envio", () => {
  const endpoint = "https://fcm.googleapis.com/a";
  assert.ok(clinicPushKey("c1", endpoint).startsWith(clinicPushPrefix("c1")));
  assert.notEqual(clinicPushKey("c1", endpoint), clinicPushKey("c2", endpoint));
  const source = read("src/lib/notifications/clinic-push.js");
  assert.match(source, /eq\("ativo", true\)/);
  assert.match(source, /canAccessSection\(item\.papel, "notificacoes", item\)/);
  assert.match(source, /isDemoClinic\(clinic\)/);
  const actions = read("src/app/dashboard/notificacoes/push-actions.js");
  assert.equal(actions.split("export async function ").length - 1, actions.split("return withDevice(").length - 1);
  assert.match(actions, /requireClinicSection\("notificacoes"\)/);
  assert.match(read("src/app/c/[slug]/actions.js"), /after\(\(\) => notifyClinicDevicesOfBooking\(/);
});

test("Sair aparece também no menu do celular", () => {
  for (const [file, name] of [["src/components/app-shell/sidebar-nav.js", "export function MobileSidebarMenu"], ["src/app/dashboard-admin/admin-sidebar-nav.js", "export function AdminMobileMenu"]]) {
    const source = read(file);
    assert.match(source.slice(source.indexOf(name)), /action=\{signOutAction\}[\s\S]*Sair/, file);
  }
});
