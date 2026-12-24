import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import * as core from "../src/lib/admin/growth-core.mjs";
import { normalizeSelectedPlan, validateSelfServiceSignup } from "../src/lib/auth/self-service.mjs";

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
const now = Date.parse("2026-12-24T02:00:00Z"); // 23h do dia 23 na Bahia

test("o período começa à meia-noite da Bahia e compara com o anterior do mesmo tamanho", () => {
  const today = core.resolvePeriod("hoje", now);
  assert.equal(today.from, "2026-12-23T03:00:00.000Z");
  assert.equal(today.previousFrom, "2026-12-22T03:00:00.000Z");
  assert.equal(core.resolvePeriod("inventado", now).days, 30);
  assert.equal(core.parseBahiaDateTime("2026-12-24T09:30"), "2026-12-24T12:30:00.000Z");
  assert.equal(core.parseBahiaDateTime("24/12"), null);
});

test("temperatura considera equipe, plano e tempo de espera", () => {
  const created = new Date(now - 3_600_000).toISOString();
  assert.equal(core.leadTemperature({ created_at: created, profissionais_qtd: 6, plano_interesse: "premium" }, now), "quente");
  assert.equal(core.leadTemperature({ created_at: new Date(now - 40 * 86_400_000).toISOString(), profissionais_qtd: 1 }, now), "frio");
  assert.match(core.leadAlert({ status: "novo", created_at: created }, now).text, /1 h/);
  assert.equal(core.waitingLabel(now - 101 * 60_000, now), "1 h");
  assert.equal(core.leadAlert({ status: "convertido", proxima_acao_em: created }, now), null);
});

test("campanhas somam anúncios, juntam o gasto e só calculam custo com gasto lançado", () => {
  const [paid, free] = core.mergeCampaigns([
    { canal: "ig", campanha: "Estetica", anuncio: "v1", visitantes: 100, leads: 10, clinicas: 2, pagantes: 1, receita: 127 },
    { canal: "instagram", campanha: "estetica", anuncio: "v2", visitantes: 50, leads: 5, clinicas: 0, pagantes: 0, receita: 0 },
    { canal: "direto", campanha: "", anuncio: "", visitantes: 9, leads: 3, clinicas: 0, pagantes: 0, receita: 0 },
  ], [{ canal: "instagram", campanha: "estetica", valor: "150.00", cliques: 200 }]);
  assert.equal(paid.leads, 15); assert.equal(paid.cpl, 10); assert.equal(paid.cac, 150); assert.equal(paid.anuncios.length, 2);
  assert.equal(free.cpl, null);
  assert.equal(core.campaignAdvice({ investimento: 80, leads: 0 }).tone, "danger");
});

test("meta usa o valor médio pago e, sem clientes, o preço do Growth", () => {
  const plans = [{ slug: "starter", preco_mensal: 69 }, { slug: "growth", preco_mensal: 127 }];
  assert.equal(core.goalPlan({ mrr: 0, goal: 20000, plans }).clinicsNeeded, 158);
  assert.equal(core.goalPlan({ mrr: 400, paying: 2, goal: 1000, plans }).clinicsNeeded, 3);
});

test("planilha e busca neutralizam conteúdo perigoso", () => {
  assert.equal(core.csvCell("=HYPERLINK(1)"), "'=HYPERLINK(1)");
  assert.equal(core.csvCell('a;"b"'), '"a;""b"""');
  assert.equal(core.safeSearch("ana),status.eq.(x%*"), "ana status.eq. x");
  assert.equal(core.whatsappHref("(77) 99999-9999", "oi & tchau"), "https://wa.me/5577999999999?text=oi%20%26%20tchau");
  assert.equal(core.whatsappHref("123"), null);
});

test("link de campanha padroniza os nomes", () => {
  assert.equal(core.buildCampaignUrl({ channel: "instagram", campaign: "Estética Teste 14", ad: "Vídeo 1" }), "https://clinicas.nexawi.com.br/teste-gratis?utm_source=instagram&utm_medium=pago&utm_campaign=estetica_teste_14&utm_content=video_1");
});

test("ativação aponta o próximo passo e a mensagem muda perto do fim", () => {
  assert.equal(core.activation({ profissionais: 1 }).next.id, "procedimentos");
  assert.match(core.trialMessage({ nome: "Clínica X", trial_ends_at: new Date(now + 2 * 86_400_000).toISOString() }, {}, now), /termina em 2 dias/);
});

test("cadastro público nunca abre o plano interno e dispensa repetir a senha", () => {
  assert.equal(normalizeSelectedPlan("ilimitado"), "starter");
  assert.equal(validateSelfServiceSignup({ name: "Ana Exemplo", email: "ana@example.com", phone: "77999999999", password: "senha-segura", acceptedTerms: "on" }).ok, true);
});

test("todas as ações do painel conferem o administrador antes de qualquer coisa", () => {
  const source = read("src/app/dashboard-admin/growth-actions.js");
  const actions = source.split(/export async function /).slice(1);
  assert.ok(actions.length >= 9);
  for (const action of actions) assert.match(action.split("\n")[1], /requireInternalAdmin\(\)/, action.split("(")[0]);
  assert.match(read("src/app/dashboard-admin/leads/exportar/route.js"), /isInternalAdminUser\(user\)[\s\S]*status: 403/);
});

test("migration do painel é aditiva e só o servidor acessa", () => {
  const sql = read("supabase/migrations/20261225100000_admin_growth_center.sql");
  assert.doesNotMatch(sql, /drop table|drop column|truncate|delete from/i);
  for (const name of ["clinica_marketing_lead_historico", "clinica_marketing_investimentos"]) {
    assert.match(sql, new RegExp(`alter table public\\.${name} enable row level security`));
    assert.match(sql, new RegExp(`revoke all on public\\.${name} from public, anon, authenticated`));
  }
  assert.equal(sql.match(/security definer set search_path = ''/g).length, 4);
});

test("relatório por página só o servidor lê e usa nomes conhecidos", () => {
  const sql = read("supabase/migrations/20261226120000_admin_page_report.sql");
  assert.match(sql, /revoke all on function public\.admin_page_report\(timestamptz, timestamptz\) from public, anon, authenticated/);
  assert.doesNotMatch(sql, /telefone|email|ip_hash/);
  assert.equal(core.pageLabel("/teste-gratis"), "Teste grátis");
  assert.equal(core.pageLabel("constructor"), "Outra página");
  assert.match(read("src/app/api/public/marketing-leads/route.js"), /pagina: safeAnalyticsPath\(request\.headers\.get\("referer"\)\)/);
});

test("eventos enviados pelo site são todos aceitos pela API", () => {
  const api = read("src/app/api/public/marketing-events/route.js");
  for (const name of ["lead_form_start", "faq_open", "pricing_view", "segment_landing_click", "hero_primary_cta_click", "video_play", "video_half", "video_complete"]) assert.ok(api.includes(`"${name}"`), name);
});

test("recusar cookies apaga também os rótulos da campanha", () => {
  const source = read("src/lib/tracking/client-attribution.js");
  assert.match(source, /if \(consent\.decided\) \{\s*removeStorage\(window\.sessionStorage, PENDING_KEY\)/);
});

test("a página de teste troca o texto pelo público do anúncio e ignora valor desconhecido", async () => {
  const { DEFAULT_AUDIENCE, TRIAL_AUDIENCES, audienceLabel, resolveAudience } = await import("../src/lib/marketing/trial-audiences.mjs");
  assert.equal(resolveAudience("unhas").label, "Unhas");
  for (const value of ["<script>", undefined, ["unhas", "salao"], "constructor"]) assert.equal(resolveAudience(value), DEFAULT_AUDIENCE);
  for (const item of TRIAL_AUDIENCES) assert.ok(item.services.length === 3 && item.price >= 30 && item.price <= 600, item.id);
  assert.equal(audienceLabel("odontologia"), null);
  assert.equal(core.buildCampaignUrl({ base: "https://clinicas.nexawi.com.br/teste-gratis?para=unhas", campaign: "Unhas" }), "https://clinicas.nexawi.com.br/teste-gratis?para=unhas&utm_source=instagram&utm_medium=pago&utm_campaign=unhas");
});
