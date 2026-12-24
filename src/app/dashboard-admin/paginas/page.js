import { connection } from "next/server";
import { pageLabel, ratio, resolvePeriod } from "@/lib/admin/growth-core.mjs";
import { loadPageReport } from "@/lib/admin/growth-service";
import { TRIAL_AUDIENCES } from "@/lib/marketing/trial-audiences.mjs";
import { AdminHeader, Banner, Empty, Metric, Panel, PeriodTabs, number, percent, safely } from "../growth-ui";

export const metadata = { title: "Páginas e sites | NexaWi Clínicas" };

const AUDIENCES = new Map(TRIAL_AUDIENCES.map((item) => [item.id, item.label]));

function ResultRow({ name, path, values, rate, rateLabel, children }) {
  return (
    <li className="py-4 first:pt-0 last:pb-0">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <div className="min-w-0"><strong className="break-words">{name}</strong>{path ? <a href={path} target="_blank" rel="noreferrer" className="ml-2 break-all text-sm text-neutral-600 underline">{path}</a> : null}</div>
        {rate !== undefined ? <span className="text-sm font-bold text-[#9a4306]">{percent(rate)} {rateLabel}</span> : null}
      </div>
      <dl className="mt-2 grid grid-cols-2 gap-x-4 gap-y-2 text-sm sm:grid-cols-4 lg:grid-cols-6">
        {values.map(([label, value]) => <div key={label}><dt className="text-neutral-600">{label}</dt><dd className="font-bold tabular-nums">{number(value)}</dd></div>)}
      </dl>
      {children}
    </li>
  );
}

export default async function PagesReportPage({ searchParams }) {
  await connection();
  const query = await searchParams;
  const period = resolvePeriod(query?.periodo);
  const { data, error } = await safely(loadPageReport(period), "pages");
  const { paginas = [], publicos = [], sites = [], total = {} } = data || {};

  return (
    <div className="min-w-0 space-y-5">
      <AdminHeader title="Páginas e sites" description="Quantas pessoas entraram em cada página, clicaram e preencheram o formulário."><PeriodTabs current={period.id} path="/dashboard-admin/paginas" /></AdminHeader>
      {error ? <Banner tone="danger">Não foi possível carregar as páginas agora.</Banner> : null}

      <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        <Metric label="Entraram" value={number(total.visitantes)} helper="Visitas nas páginas da NexaWi" />
        <Metric label="Clicaram" value={number(total.cliques)} helper={`${percent(ratio(total.cliques, total.visitantes))} das visitas`} />
        <Metric label="Começaram o formulário" value={number(total.comecaram)} helper={`${percent(ratio(total.comecaram, total.visitantes))} das visitas`} />
        <Metric label="Enviaram o formulário" value={number(total.enviaram)} helper={`${percent(ratio(total.enviaram, total.visitantes))} das visitas`} />
      </div>

      <Panel title="Páginas da NexaWi" description="Cada pessoa conta uma vez por visita, mesmo que clique várias vezes.">
        {paginas.length ? (
          <ul className="divide-y divide-neutral-200">
            {paginas.map((item) => (
              <ResultRow key={item.pagina} name={pageLabel(item.pagina)} path={item.pagina}
                values={item.pagina === "/demo"
                  ? [["Aberturas", item.visitantes], ["Clicaram", item.cliques], ["WhatsApp", item.whatsapp]]
                  : [["Entraram", item.visitantes], ["Clicaram", item.cliques], ["WhatsApp", item.whatsapp], ["Começaram", item.comecaram], ["Enviaram", item.enviaram], ...(item.video ? [["Viram o vídeo", item.video]] : [])]}
                rate={item.pagina === "/demo" ? undefined : ratio(item.enviaram, item.visitantes)} rateLabel="enviaram">
                {item.pagina === "/teste-gratis" && publicos.length > 1 ? (
                  <details className="mt-3"><summary className="inline-flex min-h-11 cursor-pointer items-center text-sm font-bold">Ver por público</summary>
                    <ul className="divide-y divide-neutral-100 text-sm">{publicos.map((row) => <li key={row.publico} className="flex flex-wrap justify-between gap-x-4 gap-y-1 py-2"><strong>{AUDIENCES.get(row.publico) || "Todos os públicos"}</strong><span className="text-neutral-700">{number(row.visitantes)} entraram, {number(row.cliques)} clicaram, {number(row.enviaram)} enviaram ({percent(ratio(row.enviaram, row.visitantes))})</span></li>)}</ul>
                  </details>
                ) : null}
              </ResultRow>
            ))}
          </ul>
        ) : data ? <Empty>Nenhuma visita neste período.</Empty> : null}
      </Panel>

      <Panel title="Sites das clientes" description="O site público de cada negócio que usa o NexaWi. Mostra só quantidades, sem dados das pessoas.">
        {sites.length ? (
          <ul className="divide-y divide-neutral-200">
            {sites.map((item) => (
              <ResultRow key={item.slug} name={item.nome} path={`/c/${item.slug}`} values={[["Entraram", item.visitantes], ["Clicaram", item.cliques], ["Enviaram contato", item.contatos], ["Agendaram", item.agendamentos]]} />
            ))}
          </ul>
        ) : data ? <Empty>Nenhuma visita aos sites das clientes neste período.</Empty> : null}
      </Panel>
    </div>
  );
}
