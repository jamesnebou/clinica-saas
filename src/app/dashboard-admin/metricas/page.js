import { connection } from "next/server";
import { getSystemPlans } from "@/lib/saas/plans";
import { goalPlan, ratio } from "@/lib/admin/growth-core.mjs";
import { loadMonthlyGoal, loadSubscriptionSnapshot } from "@/lib/admin/growth-service";
import { AdminHeader, Banner, Empty, Metric, Panel, money, number, percent, safely } from "../growth-ui";

export const metadata = { title: "Receita admin | NexaWi Clínicas" };
const monthName = (key) => new Date(`${key}-15T12:00:00Z`).toLocaleDateString("pt-BR", { month: "long", year: "numeric", timeZone: "UTC" });

export default async function DashboardAdminMetricasPage() {
  await connection();
  const [result, plans, goal] = await Promise.all([safely(loadSubscriptionSnapshot(), "snapshot"), getSystemPlans(), loadMonthlyGoal()]);
  const data = result.data || {};
  const mrr = Number(data.mrr || 0);
  const names = new Map(plans.map((plan) => [plan.slug, plan.nome]));
  const finished = Number(data.ja_pagaram || 0) + Number(data.testes_vencidos || 0);
  const churn = ratio(data.canceladas_30d, Number(data.pagantes || 0) + Number(data.canceladas_30d || 0));
  const months = data.mensal || [];
  const top = Math.max(1, ...months.map((item) => Number(item.receita)));
  const byPlan = data.por_plano || [];
  const paidPlans = plans.filter((plan) => Number(plan.preco_mensal) > 0);

  return (
    <div className="min-w-0 space-y-5">
      <AdminHeader title="Receita" description="Só o dinheiro das assinaturas da NexaWi. O faturamento das clínicas não entra aqui." />
      {result.error ? <Banner tone="danger">Não foi possível carregar a receita agora.</Banner> : null}
      <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        <Metric label="Receita mensal" value={money(mrr, 0)} helper="Soma dos planos pagos e em dia" />
        <Metric label="Clínicas pagantes" value={number(data.pagantes)} helper={`${number(data.cortesias)} usam sem cobrança`} />
        <Metric label="Valor médio por clínica" value={data.pagantes ? money(mrr / data.pagantes) : "–"} helper="Por mês" />
        <Metric label="Receita em 12 meses" value={money(mrr * 12, 0)} helper="Se nada mudar" />
        <Metric label="Testes que viram cliente" value={finished >= 5 ? percent(ratio(data.ja_pagaram, finished)) : "–"} helper={finished >= 5 ? `${number(data.ja_pagaram)} de ${number(finished)} testes encerrados` : "Precisa de pelo menos 5 testes encerrados"} />
        <Metric label="Cancelaram em 30 dias" value={number(data.canceladas_30d)} helper={churn === null ? "Sem base ainda" : `${percent(churn)} dos clientes`} />
        <Metric label="Em atraso" value={money(data.mrr_em_risco, 0)} helper={`${number(data.atrasadas)} ${Number(data.atrasadas) === 1 ? "clínica" : "clínicas"} para cobrar`} />
        <Metric label="Em teste agora" value={number(data.testes)} helper={`${number(data.testes_vencidos)} terminaram sem assinar`} />
      </div>
      <div className="grid min-w-0 gap-5 xl:grid-cols-2">
        <Panel title="Recebido por mês">
          <ul className="space-y-3.5">{months.map((item) => (
            <li key={item.mes}>
              <div className="flex justify-between gap-3 text-sm"><span className="font-semibold first-letter:uppercase">{monthName(item.mes)}</span><span className="tabular-nums"><strong>{money(item.receita, 0)}</strong><span className="ml-2 text-neutral-500">{number(item.novas)} {item.novas === 1 ? "novo cliente" : "novos clientes"}</span></span></div>
              <div className="mt-1.5 h-3 rounded bg-neutral-100"><div className="h-full rounded bg-[#d9640c]" style={{ width: `${(Number(item.receita) / top) * 100}%` }} /></div>
            </li>
          ))}</ul>
        </Panel>
        <div className="min-w-0 space-y-5">
          <Panel title="Receita por plano">
            {byPlan.length ? <ul className="divide-y divide-neutral-200 text-sm">{byPlan.map((item) => <li key={item.plano} className="flex justify-between gap-3 py-2.5"><span className="font-semibold">{names.get(item.plano) || item.plano}</span><span className="tabular-nums">{number(item.clinicas)} {item.clinicas === 1 ? "clínica" : "clínicas"}, <strong>{money(item.mrr, 0)}</strong></span></li>)}</ul> : <Empty>Ainda não há assinatura paga.</Empty>}
          </Panel>
          <Panel title={`Quantas clínicas faltam para ${money(goal, 0)}`} description="Se todas entrassem no mesmo plano.">
            <ul className="divide-y divide-neutral-200 text-sm">{paidPlans.map((plan) => { const need = Math.ceil(goalPlan({ mrr, goal }).missing / Number(plan.preco_mensal)); return <li key={plan.slug} className="flex justify-between gap-3 py-2.5"><span>{plan.nome}, {money(plan.preco_mensal, 0)} por mês</span><strong className="tabular-nums">{number(need)} clínicas</strong></li>; })}</ul>
          </Panel>
        </div>
      </div>
    </div>
  );
}
