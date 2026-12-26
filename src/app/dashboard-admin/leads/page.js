import Link from "next/link";
import { connection } from "next/server";
import { Download, Plus, Search } from "lucide-react";
import { ActionButton } from "@/components/app-shell/form-buttons";
import { LEAD_STAGES, formatPhone, leadAlert, leadTemperature, stageLabel } from "@/lib/admin/growth-core.mjs";
import { loadLeadBoard, loadLeadCampaignNames, loadLeadPage } from "@/lib/admin/growth-service";
import { createLeadAction } from "../growth-actions";
import { AdminHeader, Banner, Empty, Pagination, Panel, Pill, dateTime, ghostButton, inputClass, number, primaryButton, safely } from "../growth-ui";
import { LeadBoard } from "./lead-board";
import { LeadAlerts } from "../lead-alerts";
import { getAlertEmail } from "@/lib/admin/lead-lifecycle";
import { pushPublicKey } from "@/lib/admin/push";

export const metadata = { title: "Leads | NexaWi Clínicas" };
const PATH = "/dashboard-admin/leads";
const PAGE_SIZE = 50;

export default async function LeadsPage({ searchParams }) {
  await connection();
  const query = await searchParams;
  const one = (key) => String(Array.isArray(query?.[key]) ? query[key][0] : query?.[key] || "").slice(0, 160);
  const filters = { q: one("q"), campanha: one("campanha"), status: one("status") };
  const asList = one("ver") === "lista";
  const page = Math.max(1, Math.min(10000, Number.parseInt(one("pagina"), 10) || 1));
  const [result, campaigns, alertEmail] = await Promise.all([
    safely(asList ? loadLeadPage(filters, page, PAGE_SIZE) : loadLeadBoard(filters), "leads"),
    loadLeadCampaignNames(),
    getAlertEmail().catch(() => ""),
  ]);
  const active = Object.fromEntries(Object.entries(filters).filter(([, value]) => value));
  const listHref = `${PATH}?${new URLSearchParams({ ver: "lista", ...(filters.q && { q: filters.q }), ...(filters.campanha && { campanha: filters.campanha }) })}`;
  const boardHref = `${PATH}?${new URLSearchParams({ ...(filters.q && { q: filters.q }), ...(filters.campanha && { campanha: filters.campanha }) })}`;
  const now = new Date().getTime();

  return (
    <div className="min-w-0 space-y-5">
      <AdminHeader title="Leads" description="Quem chegou pelo site e pelos anúncios. Chame os novos primeiro.">
        <a href={`${PATH}/exportar?${new URLSearchParams(active)}`} className={ghostButton}><Download size={16} />Baixar planilha</a>
      </AdminHeader>
      {one("erro") === "dados" ? <Banner tone="danger">Confira o nome e o WhatsApp com DDD.</Banner> : null}
      {one("ok") === "excluido" ? <Banner>Contato excluído.</Banner> : null}

      <LeadAlerts publicKey={pushPublicKey()} email={alertEmail} />

      <form action={PATH} className="grid grid-cols-[minmax(0,1fr)_auto] gap-2 sm:grid-cols-[minmax(0,1fr)_200px_auto]">
        {asList ? <input type="hidden" name="ver" value="lista" /> : null}
        {asList && filters.status ? <input type="hidden" name="status" value={filters.status} /> : null}
        <label className="relative col-span-2 sm:col-span-1"><span className="sr-only">Buscar</span><Search size={17} className="pointer-events-none absolute left-3 top-3.5 text-neutral-500" /><input name="q" defaultValue={filters.q} placeholder="Nome, clínica, telefone ou e-mail" className={`${inputClass} pl-10`} /></label>
        <label><span className="sr-only">Campanha</span><select name="campanha" defaultValue={filters.campanha} className={inputClass}><option value="">Todas as campanhas</option>{campaigns.map((name) => <option key={name}>{name}</option>)}</select></label>
        <button className={ghostButton}>Filtrar</button>
      </form>

      <div className="flex flex-wrap items-start justify-between gap-3">
        <nav aria-label="Como mostrar" className="flex rounded-xl border border-neutral-200 bg-white p-1">
          <Link href={boardHref} aria-current={!asList ? "true" : undefined} className={`inline-flex min-h-10 items-center rounded-lg px-4 text-sm font-bold ${!asList ? "bg-[#1c1c1c] text-white" : "text-neutral-600"}`}>Quadro</Link>
          <Link href={listHref} aria-current={asList ? "true" : undefined} className={`inline-flex min-h-10 items-center rounded-lg px-4 text-sm font-bold ${asList ? "bg-[#1c1c1c] text-white" : "text-neutral-600"}`}>Lista</Link>
        </nav>
        <details className="open:w-full sm:open:w-auto">
          <summary className={`${ghostButton} cursor-pointer list-none`}><Plus size={16} />Adicionar</summary>
          <form action={createLeadAction} className="mt-2 grid gap-3 rounded-2xl border border-neutral-200 bg-white p-4 sm:w-[420px] sm:grid-cols-2">
            <label className="text-sm font-semibold">Nome<input required minLength={2} name="nome" className={`${inputClass} mt-1`} /></label>
            <label className="text-sm font-semibold">WhatsApp com DDD<input required name="whatsapp" type="tel" inputMode="tel" className={`${inputClass} mt-1`} /></label>
            <label className="text-sm font-semibold">Clínica<input name="clinica" className={`${inputClass} mt-1`} /></label>
            <label className="text-sm font-semibold">Profissionais<input name="profissionais" type="number" min="1" max="500" defaultValue="1" className={`${inputClass} mt-1`} /></label>
            <label className="text-sm font-semibold sm:col-span-2">De onde veio<select name="canal" className={`${inputClass} mt-1`}><option value="indicacao">Indicação</option><option value="instagram">Instagram</option><option value="facebook">Facebook</option><option value="whatsapp">WhatsApp</option><option value="google">Google</option><option value="outro">Outro</option></select></label>
            <ActionButton className={`${primaryButton} sm:col-span-2`}>Salvar contato</ActionButton>
          </form>
        </details>
      </div>

      {result.error ? <Banner tone="danger">Não foi possível carregar os contatos agora. Atualize a página.</Banner> : asList ? (
        <Panel title={`${number(result.data.count)} ${result.data.count === 1 ? "contato" : "contatos"}`} action={
          <nav aria-label="Etapa" className="flex flex-wrap gap-1.5">
            <Link href={listHref} className={`inline-flex min-h-10 items-center rounded-full px-3 text-xs font-bold ${!filters.status ? "bg-[#1c1c1c] text-white" : "bg-neutral-100"}`}>Todos</Link>
            {LEAD_STAGES.map((stage) => <Link key={stage.id} href={`${listHref}&status=${stage.id}`} className={`inline-flex min-h-10 items-center rounded-full px-3 text-xs font-bold ${filters.status === stage.id ? "bg-[#1c1c1c] text-white" : "bg-neutral-100"}`}>{stage.label}</Link>)}
          </nav>
        }>
          {result.data.rows.length ? (
            <ul className="divide-y divide-neutral-200">
              {result.data.rows.map((lead) => {
                const alert = leadAlert(lead, now);
                return (
                  <li key={lead.id}>
                    <Link href={`${PATH}/${lead.id}`} className="grid min-w-0 gap-1.5 py-3 hover:bg-orange-50/50 sm:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)_minmax(0,1fr)_auto] sm:items-center sm:gap-4 sm:px-2">
                      <span className="min-w-0"><strong className="block truncate text-sm">{lead.nome}</strong><span className="block truncate text-xs text-neutral-600">{lead.clinica_nome || "Clínica não informada"}</span></span>
                      <span className="text-sm tabular-nums">{formatPhone(lead.whatsapp)}</span>
                      <span className="min-w-0 text-xs text-neutral-600"><span className="block truncate">{lead.utm_campaign || lead.utm_source || "Direto"}</span><span>{dateTime(lead.created_at)}</span></span>
                      <span className="flex flex-wrap items-center gap-1.5 sm:justify-end">{alert ? <Pill tone={alert.tone}>{alert.text}</Pill> : <Pill>{leadTemperature(lead, now)}</Pill>}<Pill tone="accent">{stageLabel(lead.status)}</Pill></span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          ) : <Empty>Nenhum contato com esse filtro.</Empty>}
          <div className="mt-4"><Pagination page={page} pageSize={PAGE_SIZE} total={result.data.count} path={PATH} params={{ ver: "lista", ...active }} /></div>
        </Panel>
      ) : <LeadBoard board={result.data} now={now} listHref={listHref} />}
    </div>
  );
}
