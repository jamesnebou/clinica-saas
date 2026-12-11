import { KpiCard, PageHero, formatMoney, getOverviewStats, loadDashboardAdminData, metricCards } from "./admin-core";

import Link from "next/link";
import { loadAdminAnnouncementReads } from "@/lib/announcements/admin-service";
import { groupClinicReadReceipts } from "@/lib/announcements/validation.mjs";

export const metadata = { title: "Visão geral admin | NexaWi Clínicas" };

function ProgressBar({ label, value, max, helper }) {
  const percent = max > 0 ? Math.min(100, Math.round((value / max) * 100)) : 0;

  return (
    <div className="min-w-0 rounded-2xl border border-neutral-200 bg-white p-5 shadow-sm">
      <div className="flex min-w-0 items-center justify-between gap-3">
        <p className="text-sm font-black text-neutral-800">{label}</p>
        <span className="text-sm font-black text-[#ed7009]">{percent}%</span>
      </div>
      <div className="mt-4 h-3 overflow-hidden rounded-full bg-neutral-100">
        <div className="h-full rounded-full bg-[#ed7009]" style={{ width: `${percent}%` }} />
      </div>
      <p className="mt-3 text-xs leading-5 text-neutral-500">{helper}</p>
    </div>
  );
}

export default async function DashboardAdminOverviewPage() {
  const [{ clinics, plans, analytics }, confirmationResult] = await Promise.all([
    loadDashboardAdminData(),
    loadAdminAnnouncementReads({ limit: 10 }),
  ]);
  const stats = getOverviewStats({ clinics, plans, analytics });
  const recentConfirmations = [...groupClinicReadReceipts(confirmationResult.entries).values()]
    .flatMap((byClinic) => [...byClinic.values()])
    .sort((a, b) => Date.parse(b.confirmed_at) - Date.parse(a.confirmed_at))
    .slice(0, 5);

  return (
    <div className="min-w-0 space-y-6 overflow-x-hidden">
      <PageHero
        eyebrow="Visão geral"
        title="Centro de comando do SaaS"
        description="Resumo executivo para acompanhar receita, clínicas, leads, funil comercial e riscos operacionais."
      />

      <div className="grid min-w-0 grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard label="Clínicas totais" value={clinics.length} helper={`${stats.totalAtivas} ativas ou em trial`} icon={metricCards.clinics} />
        <KpiCard label="MRR cobrável" value={formatMoney(stats.mrrCobravel)} helper={`${formatMoney(stats.mrrPotencial)} de MRR potencial`} icon={metricCards.mrr} tone="dark" />
        <KpiCard label="Leads do site" value={stats.siteLeads} helper={`${stats.sitePaidSignals} sinais pagos nos últimos 30 dias`} icon={metricCards.site} />
        <KpiCard label="Inadimplentes" value={stats.inadimplentes} helper={`${stats.openCharges.length} cobranças abertas`} icon={metricCards.debt} />
      </div>

      <div className="grid min-w-0 grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard label="Faturamento previsto" value={formatMoney(stats.monthExpected)} helper="Agendamentos faturáveis do mês." icon={metricCards.plan} />
        <KpiCard label="Recebido no mês" value={formatMoney(stats.monthReceived)} helper="Pagamentos registrados nos agendamentos." icon={metricCards.revenue} />
        <KpiCard label="CRM ativo" value={stats.crmLeads} helper={`${stats.crmConverted} oportunidades convertidas`} icon={metricCards.crm} />
        <KpiCard label="Usuários com acesso" value={stats.usersWithAccess} helper={`${stats.usersPendingAccess} usuários pendentes`} icon={metricCards.access} />
      </div>

      <section className="grid min-w-0 grid-cols-1 gap-4 lg:grid-cols-3">
        <ProgressBar label="Conversão CRM" value={stats.crmConverted} max={Math.max(stats.crmLeads, 1)} helper={`${stats.crmConverted} convertidos de ${stats.crmLeads} oportunidades.`} />
        <ProgressBar label="Pagamento de sinais" value={stats.sitePaidSignals} max={Math.max(stats.siteLeads, 1)} helper={`${stats.sitePaidSignals} sinais pagos de ${stats.siteLeads} leads do site.`} />
        <ProgressBar label="Recebido x previsto" value={stats.monthReceived} max={Math.max(stats.monthExpected, 1)} helper={`${formatMoney(stats.monthReceived)} recebidos de ${formatMoney(stats.monthExpected)} previstos.`} />
      </section>

      <section className="border-t border-neutral-200 pt-5" aria-labelledby="announcement-confirmations-title">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 id="announcement-confirmations-title" className="text-lg font-bold">Leituras de comunicados</h2>
          <Link href="/dashboard-admin/comunicados" className="text-sm font-semibold text-[#aa4b06] hover:underline">Ver comunicados</Link>
        </div>
        {confirmationResult.error ? <p className="mt-3 text-sm text-amber-800">Não foi possível carregar as confirmações.</p> : recentConfirmations.length ? (
          <ul className="mt-3 divide-y divide-neutral-200 text-sm">
            {recentConfirmations.map((read) => (
              <li key={`${read.announcement_id}:${read.clinica_id}`} className="grid gap-1 py-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] sm:gap-3">
                <span className="font-semibold">{read.clinicName}</span>
                <span className="text-neutral-600">{read.announcementTitle}</span>
                <time className="text-neutral-500" dateTime={read.confirmed_at}>{new Date(read.confirmed_at).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short", timeZone: "America/Sao_Paulo" })}</time>
              </li>
            ))}
          </ul>
        ) : <p className="mt-3 text-sm text-neutral-500">Nenhuma leitura confirmada ainda.</p>}
      </section>
    </div>
  );
}

