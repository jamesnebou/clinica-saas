import { connection } from "next/server";
import { ActionButton, ConfirmActionForm } from "@/components/app-shell/form-buttons";
import { bahiaDateKey, campaignAdvice, ratio, resolvePeriod } from "@/lib/admin/growth-core.mjs";
import { loadCampaigns, loadTrackingHealth } from "@/lib/admin/growth-service";
import { deleteSpendAction, saveSpendAction } from "../growth-actions";
import { AdminHeader, Banner, Empty, Metric, Panel, PeriodTabs, Pill, inputClass, money, number, percent, primaryButton, safely } from "../growth-ui";
import { TRIAL_AUDIENCES } from "@/lib/marketing/trial-audiences.mjs";
import { LinkBuilder } from "./link-builder";

export const metadata = { title: "Campanhas | NexaWi Clínicas" };
const SITE = "https://clinicas.nexawi.com.br";
const PAGES = [{ label: "Teste grátis, todos os públicos", url: `${SITE}/teste-gratis` }, ...TRIAL_AUDIENCES.map((item) => ({ label: `Teste grátis, ${item.label}`, url: `${SITE}/teste-gratis?para=${item.id}` })), { label: "Teste grátis 2 (cinema)", url: `${SITE}/teste-gratis2` }, { label: "Página inicial", url: `${SITE}/` }, { label: "Estética", url: `${SITE}/estetica` }, { label: "Odontologia", url: `${SITE}/odontologia` }];
const cost = (value) => value === null ? "–" : money(value);

export default async function CampaignsPage({ searchParams }) {
  await connection();
  const query = await searchParams;
  const period = resolvePeriod(query?.periodo);
  const [result, tracking] = await Promise.all([safely(loadCampaigns(period), "campaigns"), safely(loadTrackingHealth(), "tracking")]);
  const campaigns = result.data?.campaigns || [];
  const spends = result.data?.spends || [];
  const total = campaigns.reduce((sum, item) => { for (const key of ["investimento", "leads", "clinicas", "pagantes", "receita"]) sum[key] += item[key]; return sum; }, { investimento: 0, leads: 0, clinicas: 0, pagantes: 0, receita: 0 });
  const per = (value) => total.investimento ? ratio(total.investimento, value) : null;
  const health = tracking.data;

  return (
    <div className="min-w-0 space-y-5">
      <AdminHeader title="Campanhas" description="Quanto cada anúncio gastou e quantos contatos, testes e vendas trouxe."><PeriodTabs current={period.id} path="/dashboard-admin/campanhas" /></AdminHeader>
      {query?.ok === "gasto" ? <Banner>Gasto salvo.</Banner> : null}
      {query?.erro === "gasto" ? <Banner tone="danger">Não foi possível salvar. Confira a data e o valor.</Banner> : null}
      {result.error ? <Banner tone="danger">Não foi possível carregar as campanhas agora.</Banner> : null}

      <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        <Metric label="Gasto" value={money(total.investimento)} />
        <Metric label="Custo por contato" value={cost(per(total.leads))} helper={`${number(total.leads)} contatos`} />
        <Metric label="Custo por teste" value={cost(per(total.clinicas))} helper={`${number(total.clinicas)} testes`} />
        <Metric label="Custo por cliente" value={cost(per(total.pagantes))} helper={`${number(total.pagantes)} clientes`} />
      </div>

      <Panel title="Resultado por campanha" description="Conta todos os contatos do período, com ou sem gasto lançado.">
        {campaigns.length ? (
          <div className="space-y-3">
            {campaigns.map((item) => {
              const advice = campaignAdvice(item);
              return (
                <details key={item.key} className="rounded-xl border border-neutral-200">
                  <summary className="cursor-pointer list-none p-4">
                    <span className="flex flex-wrap items-start justify-between gap-2"><span className="min-w-0"><strong className="block break-words">{item.campanha || (item.canal === "direto" ? "Direto, sem campanha" : "Sem nome de campanha")}</strong><span className="text-xs capitalize text-neutral-500">{item.canal}</span></span>{advice ? <Pill tone={advice.tone}>{advice.text}</Pill> : null}</span>
                    <span className="mt-3 grid grid-cols-3 gap-x-3 gap-y-3 text-sm sm:grid-cols-7">
                      {[["Gasto", item.investimento ? money(item.investimento) : "–"], ["Visitantes", number(item.visitantes)], ["Contatos", number(item.leads)], ["Por contato", cost(item.cpl)], ["Testes", number(item.clinicas)], ["Clientes", number(item.pagantes)], ["Vendas", money(item.receita, 0)]].map(([label, value]) => <span key={label}><span className="block text-xs text-neutral-500">{label}</span><strong className="tabular-nums">{value}</strong></span>)}
                    </span>
                  </summary>
                  <div className="border-t border-neutral-200 p-4">
                    {item.anuncios.length ? <><h3 className="text-sm font-black">Por anúncio</h3><ul className="mt-2 divide-y divide-neutral-100 text-sm">{item.anuncios.map((ad) => <li key={ad.anuncio} className="flex flex-wrap justify-between gap-x-4 gap-y-1 py-2"><span className="break-all font-semibold">{ad.anuncio}</span><span className="text-neutral-600">{number(ad.visitantes)} visitantes, {number(ad.leads)} contatos ({percent(ratio(ad.leads, ad.visitantes))}), {number(ad.clinicas)} testes</span></li>)}</ul></> : <p className="text-sm text-neutral-600">Sem nome de anúncio no link. Use o criador de links abaixo para separar cada anúncio.</p>}
                  </div>
                </details>
              );
            })}
          </div>
        ) : <Empty>Nenhuma visita ou contato neste período.</Empty>}
      </Panel>

      <div className="grid min-w-0 gap-5 xl:grid-cols-2">
        <Panel title="Criar link para o anúncio" description="Use sempre este link no anúncio. É ele que diz de qual campanha veio cada contato."><LinkBuilder pages={PAGES} /></Panel>
        <Panel title="Lançar gasto" description="Copie do Gerenciador de Anúncios. Use o mesmo nome de campanha do link.">
          <form action={saveSpendAction} className="grid grid-cols-2 gap-3">
            <label className="text-sm font-semibold">Dia<input required type="date" name="dia" defaultValue={bahiaDateKey()} max={bahiaDateKey()} className={`${inputClass} mt-1`} /></label>
            <label className="text-sm font-semibold">Valor (R$)<input required name="valor" inputMode="decimal" placeholder="16,50" className={`${inputClass} mt-1`} /></label>
            <label className="text-sm font-semibold">Canal<select name="canal" className={`${inputClass} mt-1`}><option value="instagram">Instagram</option><option value="facebook">Facebook</option><option value="google">Google</option></select></label>
            <label className="text-sm font-semibold">Campanha<input name="campanha" list="campanhas" maxLength={160} className={`${inputClass} mt-1`} /></label>
            <datalist id="campanhas">{[...new Set(campaigns.map((item) => item.campanha).filter(Boolean))].map((name) => <option key={name} value={name} />)}</datalist>
            <label className="text-sm font-semibold">Cliques<input name="cliques" inputMode="numeric" className={`${inputClass} mt-1`} /></label>
            <label className="text-sm font-semibold">Impressões<input name="impressoes" inputMode="numeric" className={`${inputClass} mt-1`} /></label>
            <ActionButton className={`${primaryButton} col-span-2`}>Salvar gasto</ActionButton>
          </form>
          {spends.length ? (
            <details className="mt-4"><summary className="inline-flex min-h-10 cursor-pointer items-center text-sm font-bold">Gastos lançados</summary>
              <ul className="mt-2 max-h-72 divide-y divide-neutral-100 overflow-y-auto text-sm">{spends.slice(0, 100).map((item) => <li key={item.id} className="flex items-center justify-between gap-3 py-1.5"><span className="min-w-0 truncate">{item.dia.split("-").reverse().slice(0, 2).join("/")} · {item.campanha || item.canal}</span><span className="flex items-center gap-2"><strong className="tabular-nums">{money(item.valor)}</strong><ConfirmActionForm action={deleteSpendAction} message="Apagar este lançamento?"><input type="hidden" name="id" value={item.id} /><ActionButton className="min-h-10 px-2 text-xs font-bold text-red-700">Apagar</ActionButton></ConfirmActionForm></span></li>)}</ul>
            </details>
          ) : null}
        </Panel>
      </div>

      {health ? (
        <Panel title="Conexão com a Meta" description="Sem ela, o Facebook e o Instagram não aprendem quem costuma comprar.">
          <ul className="space-y-2 text-sm">
            <li className="flex justify-between gap-3"><span>Pixel no site</span><Pill tone={health.pixel ? "ok" : "danger"}>{health.pixel ? "Ligado" : "Não configurado"}</Pill></li>
            <li className="flex justify-between gap-3"><span>Envio pelo servidor</span><Pill tone={health.server ? "ok" : "danger"}>{health.server ? "Ligado" : "Não configurado"}</Pill></li>
            {health.testMode ? <li className="flex justify-between gap-3"><span>Código de teste ativo: os eventos podem não contar nas campanhas</span><Pill tone="warn">Modo teste</Pill></li> : null}
            <li className="flex justify-between gap-3"><span>Eventos nos últimos 7 dias</span><strong className="text-right">{number(health.sent)} enviados, {number(health.waiting)} na fila, {number(health.failed)} com erro</strong></li>
          </ul>
        </Panel>
      ) : null}
    </div>
  );
}
