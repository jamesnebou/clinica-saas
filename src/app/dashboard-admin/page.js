import Link from "next/link";
import { connection } from "next/server";
import { ArrowRight, Pencil } from "lucide-react";
import { ActionButton } from "@/components/app-shell/form-buttons";
import { getSystemPlans } from "@/lib/saas/plans";
import { change, daysLeft, formatPhone, goalPlan, ratio, resolvePeriod, waitingLabel } from "@/lib/admin/growth-core.mjs";
import { loadCampaigns, loadGrowthReport, loadMonthlyGoal, loadSubscriptionSnapshot, loadTodayQueue } from "@/lib/admin/growth-service";
import { saveGoalAction } from "./growth-actions";
import { DailyChart } from "./daily-chart";
import { AdminHeader, Banner, Empty, Metric, Panel, PeriodTabs, Pill, ghostButton, inputClass, money, number, percent, safely } from "./growth-ui";

export const metadata = { title: "Visão geral admin | NexaWi Clínicas" };

function QueueGroup({ title, count, href, children }) {
  if (!count) return null;
  return (
    <div>
      <div className="flex items-center justify-between gap-3"><h3 className="text-sm font-black">{title} <span className="tabular-nums text-neutral-500">({number(count)})</span></h3><Link href={href} className="inline-flex min-h-10 items-center text-sm font-bold text-[#9a4306]">Ver todos</Link></div>
      <ul className="divide-y divide-neutral-200 border-y border-neutral-200">{children}</ul>
    </div>
  );
}
function QueueItem({ href, name, detail, tone, tag }) {
  return <li><Link href={href} className="flex min-h-14 items-center justify-between gap-3 py-2.5"><span className="min-w-0"><strong className="block truncate text-sm">{name}</strong><span className="block truncate text-xs text-neutral-600">{detail}</span></span><Pill tone={tone}>{tag}</Pill></Link></li>;
}

function Funnel({ report }) {
  const steps = [["Visitantes", report.visitantes], ["Contatos", report.leads], ["Testes iniciados", report.clinicas], ["Novos clientes", report.pagantes]];
  const top = Math.max(1, ...steps.map(([, value]) => Number(value || 0)));
  return (
    <ol className="space-y-3.5">
      {steps.map(([label, value], index) => {
        const rate = index ? ratio(value, steps[index - 1][1]) : null;
        return (
          <li key={label}>
            <div className="flex items-baseline justify-between gap-3 text-sm"><span className="font-semibold">{label}</span><span className="tabular-nums"><strong>{number(value)}</strong>{rate !== null && rate <= 1 ? <span className="ml-2 text-neutral-500">{percent(rate)} da etapa anterior</span> : null}</span></div>
            <div className="mt-1.5 h-3 rounded bg-neutral-100"><div className="h-full rounded bg-[#d9640c]" style={{ width: `${Math.max(value ? 1 : 0, (Number(value || 0) / top) * 100)}%` }} /></div>
          </li>
        );
      })}
    </ol>
  );
}

export default async function DashboardAdminOverviewPage({ searchParams }) {
  await connection();
  const query = await searchParams;
  const period = resolvePeriod(query?.periodo);
  const now = new Date().getTime();
  const [reportResult, previousResult, snapshotResult, queueResult, campaignResult, goal, plans] = await Promise.all([
    safely(loadGrowthReport(period.from, period.to), "report"),
    safely(loadGrowthReport(period.previousFrom, period.previousTo), "previous"),
    safely(loadSubscriptionSnapshot(), "snapshot"),
    safely(loadTodayQueue(), "queue"),
    safely(loadCampaigns(period), "campaigns"),
    loadMonthlyGoal(),
    getSystemPlans(),
  ]);
  const report = reportResult.data || {};
  const before = previousResult.data || {};
  const snapshot = snapshotResult.data || {};
  const queue = queueResult.data;
  const plan = goalPlan({ mrr: Number(snapshot.mrr || 0), goal, paying: Number(snapshot.pagantes || 0), plans });
  const queueTotal = queue ? queue.waiting.count + queue.overdue.count + queue.ending.count + queue.late.count : 0;
  const cpl = report.investimento ? ratio(report.investimento, report.leads) : null;
  const cac = report.investimento ? ratio(report.investimento, report.pagantes) : null;
  const failed = [reportResult, snapshotResult, queueResult, campaignResult].some((item) => item.error);

  return (
    <div className="min-w-0 space-y-5">
      <AdminHeader title="Visão geral" description="O negócio NexaWi: receita, contatos, testes e anúncios."><PeriodTabs current={period.id} path="/dashboard-admin" /></AdminHeader>
      {failed ? <Banner tone="warn">Uma parte dos números não carregou. Atualize a página em instantes.</Banner> : null}

      <section className="min-w-0 rounded-2xl bg-[#1c1c1c] p-5 text-white sm:p-6" aria-labelledby="goal-title">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h2 id="goal-title" className="text-sm font-semibold text-white/75">Receita mensal das assinaturas</h2>
            <p className="mt-1 text-3xl font-black tracking-tight sm:text-4xl">{money(snapshot.mrr, 0)} <span className="text-base font-semibold text-white/70">de {money(goal, 0)}</span></p>
          </div>
          <details className="relative">
            <summary className="inline-flex min-h-11 cursor-pointer list-none items-center gap-2 text-sm font-bold text-orange-200"><Pencil size={15} />Mudar meta</summary>
            <form action={saveGoalAction} className="mt-2 flex gap-2"><label><span className="sr-only">Meta mensal em reais</span><input name="meta" inputMode="numeric" defaultValue={goal} className={`${inputClass} w-32 text-neutral-950`} /></label><ActionButton className={ghostButton}>Salvar</ActionButton></form>
          </details>
        </div>
        <div className="mt-4 h-3 rounded-full bg-white/15" role="progressbar" aria-label="Progresso da meta" aria-valuenow={Math.round(plan.progress * 100)} aria-valuemin={0} aria-valuemax={100}><div className="h-full rounded-full bg-[#ff8a24]" style={{ width: `${plan.progress * 100}%` }} /></div>
        <p className="mt-3 text-sm leading-6 text-white/80">
          {plan.missing ? <>Faltam {money(plan.missing, 0)} por mês{plan.clinicsNeeded ? <>, cerca de <strong className="text-white">{number(plan.clinicsNeeded)} clínicas</strong> pagando {money(plan.ticket, 0)}</> : null}.</> : "Meta alcançada."} Hoje são {number(snapshot.pagantes)} clínicas pagantes{Number(snapshot.mrr_em_risco) ? ` e ${money(snapshot.mrr_em_risco, 0)} em atraso` : ""}.
        </p>
      </section>

      <div className="grid min-w-0 grid-cols-2 gap-3 xl:grid-cols-4">
        <Metric label="Contatos novos" value={number(report.leads)} delta={change(report.leads, before.leads)} helper={percent(ratio(report.leads, report.visitantes)) + " dos visitantes"} />
        <Metric label="Testes iniciados" value={number(report.clinicas)} delta={change(report.clinicas, before.clinicas)} helper={`${number(snapshot.testes)} em teste agora`} />
        <Metric label="Clientes novos" value={number(report.pagantes)} delta={change(report.pagantes, before.pagantes)} helper="Primeiro pagamento no período" />
        <Metric label="Recebido" value={money(report.receita, 0)} delta={change(report.receita, before.receita)} helper="Assinaturas pagas no período" />
        <Metric label="Gasto em anúncios" value={money(report.investimento, 0)} helper={report.investimento ? "Lançado em Campanhas" : "Lance o gasto em Campanhas"} />
        <Metric label="Custo por contato" value={cpl === null ? "–" : money(cpl)} delta={before.investimento ? change(cpl, ratio(before.investimento, before.leads)) : null} goodWhen="down" helper="Gasto dividido pelos contatos" />
        <Metric label="Custo por cliente" value={cac === null ? "–" : money(cac)} helper="Gasto dividido por clientes novos" />
        <Metric label="Tempo até responder" value={report.resposta_minutos === null || report.resposta_minutos === undefined ? "–" : waitingLabel(now - report.resposta_minutos * 60_000, now)} helper="Metade foi respondida até aqui" />
      </div>

      <div className="grid min-w-0 gap-5 xl:grid-cols-2">
        <Panel title="Fazer hoje" description={queueTotal ? "Comece de cima para baixo." : null}>
          {queue && queueTotal ? (
            <div className="space-y-5">
              <QueueGroup title="Novos sem resposta" count={queue.waiting.count} href="/dashboard-admin/leads">{queue.waiting.rows.map((lead) => <QueueItem key={lead.id} href={`/dashboard-admin/leads/${lead.id}`} name={lead.nome} detail={lead.clinica_nome || formatPhone(lead.whatsapp)} tone="danger" tag={waitingLabel(lead.created_at, now)} />)}</QueueGroup>
              <QueueGroup title="Retornos atrasados" count={queue.overdue.count} href="/dashboard-admin/leads">{queue.overdue.rows.map((lead) => <QueueItem key={lead.id} href={`/dashboard-admin/leads/${lead.id}`} name={lead.nome} detail={lead.proxima_acao} tone="warn" tag={`há ${waitingLabel(lead.proxima_acao_em, now)}`} />)}</QueueGroup>
              <QueueGroup title="Testes terminando" count={queue.ending.count} href="/dashboard-admin/testes">{queue.ending.rows.map((clinic) => <QueueItem key={clinic.id} href="/dashboard-admin/testes" name={clinic.nome} detail="Ajude a escolher o plano" tone="warn" tag={`${daysLeft(clinic.trial_ends_at, now)} d`} />)}</QueueGroup>
              <QueueGroup title="Pagamentos atrasados" count={queue.late.count} href="/dashboard-admin/clinicas?situacao=atrasada">{queue.late.rows.map((clinic) => <QueueItem key={clinic.id} href="/dashboard-admin/clinicas?situacao=atrasada" name={clinic.nome} detail={`Plano ${clinic.plano}`} tone="danger" tag="Atrasado" />)}</QueueGroup>
            </div>
          ) : queue ? <Empty>Tudo em dia. Quando chegar um contato ou um teste estiver acabando, aparece aqui.</Empty> : null}
        </Panel>
        <div className="min-w-0 space-y-5">
          <Panel title="Do anúncio ao cliente"><Funnel report={report} /></Panel>
          <Panel title="Dia a dia"><DailyChart data={report.diario || []} /></Panel>
        </div>
      </div>

      <Panel title="Melhores campanhas" action={<Link href={`/dashboard-admin/campanhas?periodo=${period.id}`} className="inline-flex min-h-10 items-center gap-1 text-sm font-bold text-[#9a4306]">Ver campanhas <ArrowRight size={15} /></Link>}>
        {campaignResult.data?.campaigns.length ? (
          <ul className="divide-y divide-neutral-200">
            {campaignResult.data.campaigns.slice(0, 5).map((item) => (
              <li key={item.key} className="grid gap-1 py-3 text-sm sm:grid-cols-[minmax(0,1.5fr)_repeat(3,minmax(0,1fr))] sm:gap-4">
                <span className="min-w-0"><strong className="block truncate">{item.campanha || (item.canal === "direto" ? "Sem campanha" : item.canal)}</strong><span className="text-xs capitalize text-neutral-500">{item.canal}</span></span>
                <span>{number(item.leads)} contatos</span><span>{number(item.clinicas)} testes, {number(item.pagantes)} clientes</span><span>{item.cpl === null ? "Sem gasto lançado" : `${money(item.cpl)} por contato`}</span>
              </li>
            ))}
          </ul>
        ) : <Empty>Quando os anúncios começarem, cada campanha aparece aqui com contatos, testes e vendas.</Empty>}
      </Panel>
    </div>
  );
}
