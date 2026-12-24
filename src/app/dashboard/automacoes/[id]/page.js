import { clinicTimeZone, formatClinicMoment } from "@/lib/clinic/schedule";
import { ActionButton } from "@/components/app-shell/form-buttons";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, ChevronLeft, ChevronRight, CirclePause, CirclePlay, History, ShieldCheck, SlidersHorizontal } from "lucide-react";
import { AutomationBuilder } from "@/components/automations/automation-builder";
import { PageHeader } from "@/components/app-shell/ui";
import { requireClinicSection } from "@/lib/auth/session";
import { ENTITY_LABELS, RUN_STATUS_LABELS, automationEventLabel, entityLabel, runStatusLabel, stepLabel, stepStatusLabel } from "@/lib/automations/labels.mjs";
import { EVENT_REGISTRY } from "@/lib/automations/registry/events.mjs";
import { getAutomationDetail } from "@/lib/automations/service.js";
import { cancelAutomationRunAction, listAutomationSamplesAction, publishAutomationAction, saveAutomationDraftAction, setAutomationStatusAction } from "../actions";

export const metadata = { title: "Editor de automação | NexaWi Clínicas" };

function Notice({ children, tone = "success" }) {
  const style = tone === "error" ? "border-red-200 bg-red-50 text-red-800" : "border-emerald-200 bg-emerald-50 text-emerald-800";
  return <div className={`mt-5 rounded-lg border p-4 text-sm font-semibold ${style}`}>{children}</div>;
}

function valueOf(value) { return Array.isArray(value) ? value[0] : String(value || ""); }

function pageHref(id, query, page) {
  const params = new URLSearchParams();
  for (const key of ["status", "trigger", "entity", "from", "to"]) {
    const value = valueOf(query?.[key]);
    if (value) params.set(key, value);
  }
  params.set("page", String(page));
  return `/dashboard/automacoes/${id}?${params.toString()}#runs`;
}

export default async function AutomationDetailPage({ params, searchParams }) {
  const { activeClinic } = await requireClinicSection("automacoes");
  const timeZone = clinicTimeZone(activeClinic);
  const { id } = await params;
  const query = await searchParams;
  const filters = {
    status: valueOf(query?.status), trigger: valueOf(query?.trigger), entity: valueOf(query?.entity),
    from: valueOf(query?.from), to: valueOf(query?.to), page: valueOf(query?.page),
  };
  let detail;
  try { detail = await getAutomationDetail(activeClinic.id, id, filters); } catch (error) { if (["PGRST116", "22P02"].includes(error?.code)) notFound(); throw error; }
  const { automation, versions, runs, pagination } = detail;

  return <main className="min-w-0 w-full overflow-x-hidden px-4 py-6 sm:px-6 sm:py-8 lg:px-8 xl:px-10">
    <div className="mx-auto w-full min-w-0 max-w-[1680px]">
    <Link href="/dashboard/automacoes" className="inline-flex items-center gap-2 text-sm font-bold text-neutral-600 hover:text-neutral-950"><ArrowLeft size={16}/> Voltar às automações</Link>
    <div className="mt-4"><PageHeader eyebrow="Editor" title={automation.name} description="O rascunho pode evoluir sem modificar versões usadas por execuções já iniciadas." /></div>
    {query?.saved ? <Notice>Rascunho salvo com segurança.</Notice> : null}
    {query?.warning === "invalid" ? <Notice tone="error">O rascunho foi salvo, mas ainda possui pendências de validação e não pode ser publicado.</Notice> : null}
    {query?.published ? <Notice>Nova versão publicada e ativada.</Notice> : null}
    {query?.error ? <Notice tone="error">Não foi possível concluir a operação. {query?.details || "Revise a definição e tente novamente."}</Notice> : null}

    <nav aria-label="Seções da automação" className="mt-6 flex max-w-full gap-2 overflow-x-auto rounded-lg border border-neutral-200 bg-white/75 p-2">
      {[['overview','Visão geral'],['builder','Editor'],['runs','Execuções'],['settings','Configurações']].map(([anchor, label]) => <a key={anchor} href={`#${anchor}`} className="shrink-0 rounded-lg px-4 py-2 text-sm font-bold text-neutral-600 hover:bg-neutral-950 hover:text-white">{label}</a>)}
    </nav>

    <section id="overview" className="mt-6 scroll-mt-6 flex flex-wrap items-center justify-between gap-4 rounded-lg border border-neutral-200 bg-white/75 p-4 sm:p-5">
      <div><p className="text-xs font-black uppercase tracking-[0.16em] text-[var(--clinic-primary)]">Estado atual</p><p className="mt-1 font-black">{automation.status === "active" ? "Ativa" : automation.status === "paused" ? "Pausada" : automation.status === "archived" ? "Arquivada" : "Rascunho"} · {versions.length} versão(ões)</p></div>
      <div className="flex w-full flex-wrap gap-2 sm:w-auto">{automation.current_version_id ? <form action={setAutomationStatusAction} className="w-full sm:w-auto"><input type="hidden" name="automation_id" value={automation.id}/><input type="hidden" name="status" value={automation.status === "active" ? "paused" : "active"}/><ActionButton className="inline-flex w-full items-center justify-center gap-2 rounded-lg border border-neutral-200 bg-white px-4 py-2 text-sm font-bold sm:w-auto">{automation.status === "active" ? <CirclePause size={16}/> : <CirclePlay size={16}/>} {automation.status === "active" ? "Pausar" : "Reativar"}</ActionButton></form> : null}<form action={publishAutomationAction} className="w-full sm:w-auto"><input type="hidden" name="automation_id" value={automation.id}/><ActionButton className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-neutral-950 px-4 py-2 text-sm font-bold text-white sm:w-auto"><ShieldCheck size={16}/> Validar e publicar</ActionButton></form></div>
    </section>

    <section className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
      {versions.slice(0, 4).map((version) => <article key={version.id} className="rounded-lg border border-neutral-200 bg-white/70 p-4"><p className="text-xs font-black uppercase tracking-[0.14em] text-neutral-500">Versão {version.version}</p><p className="mt-2 text-sm font-bold">{version.status === "active" ? "Publicada" : "Substituída"}</p><p className="mt-1 text-xs text-neutral-500">{formatClinicMoment(version.created_at, timeZone)}</p></article>)}
    </section>

    <div id="builder" className="mt-6 scroll-mt-6"><AutomationBuilder automation={automation} saveAction={saveAutomationDraftAction} loadSamplesAction={listAutomationSamplesAction}/></div>

    <section id="runs" className="mt-8 scroll-mt-6 premium-panel rounded-lg p-5"><div className="flex items-center gap-2"><History size={19}/><h2 className="text-xl font-black">Histórico de execuções</h2></div><p className="mt-1 text-sm text-neutral-500">Cada execução fica ligada à versão publicada que a originou.</p>
      <form method="get" className="mt-5 grid gap-3 rounded-lg border border-neutral-200 bg-white/70 p-4 md:grid-cols-3 xl:grid-cols-6">
        <label className="text-xs font-bold text-neutral-600">Status<select name="status" defaultValue={filters.status} className="dashboard-field mt-1 h-11 w-full rounded-lg border border-neutral-200 bg-white px-3"><option value="">Todos</option>{Object.entries(RUN_STATUS_LABELS).map(([status, label]) => <option key={status} value={status}>{label}</option>)}</select></label>
        <label className="text-xs font-bold text-neutral-600">Evento<select name="trigger" defaultValue={filters.trigger} className="dashboard-field mt-1 h-11 w-full rounded-lg border border-neutral-200 bg-white px-3"><option value="">Todos</option>{Object.values(EVENT_REGISTRY).map((item) => <option key={item.type} value={item.type}>{item.label}</option>)}</select></label>
        <label className="text-xs font-bold text-neutral-600">Registro<select name="entity" defaultValue={filters.entity} className="dashboard-field mt-1 h-11 w-full rounded-lg border border-neutral-200 bg-white px-3"><option value="">Todos</option>{Object.entries(ENTITY_LABELS).map(([type, label]) => <option key={type} value={type}>{label}</option>)}</select></label>
        <label className="text-xs font-bold text-neutral-600">De<input type="date" name="from" defaultValue={filters.from} className="dashboard-field mt-1 h-11 w-full rounded-lg border border-neutral-200 bg-white px-3"/></label>
        <label className="text-xs font-bold text-neutral-600">Até<input type="date" name="to" defaultValue={filters.to} className="dashboard-field mt-1 h-11 w-full rounded-lg border border-neutral-200 bg-white px-3"/></label>
        <button className="mt-auto inline-flex h-11 items-center justify-center gap-2 rounded-lg bg-neutral-950 px-4 text-sm font-bold text-white"><SlidersHorizontal size={16}/> Filtrar</button>
      </form>
      <div className="mt-5 space-y-4">{runs.map((run) => <details key={run.id} className="rounded-lg border border-neutral-200 bg-white/75 p-4"><summary className="cursor-pointer list-none"><div className="flex flex-wrap items-center justify-between gap-3"><div><strong>{automationEventLabel(run.source_event_type)}</strong><p className="mt-1 text-xs text-neutral-500">{formatClinicMoment(run.created_at, timeZone)} · {entityLabel(run.entity_type)}</p></div><span className="rounded-full bg-neutral-100 px-3 py-1 text-xs font-bold">{runStatusLabel(run.status)}</span></div></summary>
        <ol className="mt-4 space-y-2 border-t border-neutral-200 pt-4">{(run.automation_run_steps || []).sort((a, b) => new Date(a.started_at) - new Date(b.started_at)).map((step) => <li key={`${step.step_id}-${step.started_at}`} className="rounded-lg bg-neutral-50 p-3 text-sm"><div className="flex items-center justify-between gap-3"><strong>{stepLabel(step)}</strong><span className="text-xs font-bold">{stepStatusLabel(step.status)}</span></div><p className="mt-1 text-xs text-neutral-500">{step.error_message || (step.status === "waiting" && step.result?.resume_at ? `Aguardando até ${formatClinicMoment(step.result.resume_at, timeZone)}` : step.status === "skipped" ? "Condição não atendida" : "Etapa processada")}</p></li>)}</ol>
        {run.status === "waiting" ? <form action={cancelAutomationRunAction} className="mt-3"><input type="hidden" name="automation_id" value={automation.id}/><input type="hidden" name="run_id" value={run.id}/><ActionButton className="rounded-lg border border-red-200 px-3 py-2 text-xs font-bold text-red-700">Cancelar execução</ActionButton></form> : null}
      </details>)}{!runs.length ? <div className="rounded-lg border border-dashed border-neutral-300 p-8 text-center text-sm text-neutral-500">Nenhuma execução corresponde aos filtros informados.</div> : null}</div>
      <div className="mt-5 flex flex-col gap-3 border-t border-neutral-200 pt-4 sm:flex-row sm:items-center sm:justify-between"><p className="text-xs text-neutral-500">Página {pagination.page} de {pagination.pages} · {pagination.total} execução(ões)</p><div className="flex flex-wrap gap-2">{pagination.page > 1 ? <Link href={pageHref(id, query, pagination.page - 1)} className="inline-flex items-center gap-1 rounded-lg border border-neutral-200 bg-white px-3 py-2 text-xs font-bold"><ChevronLeft size={14}/> Anterior</Link> : null}{pagination.page < pagination.pages ? <Link href={pageHref(id, query, pagination.page + 1)} className="inline-flex items-center gap-1 rounded-lg border border-neutral-200 bg-white px-3 py-2 text-xs font-bold">Próxima <ChevronRight size={14}/></Link> : null}</div></div>
    </section>

    <section id="settings" className="mt-8 scroll-mt-6 rounded-lg border border-neutral-200 bg-white/70 p-5"><h2 className="text-xl font-black">Configurações e segurança</h2><p className="mt-2 text-sm text-neutral-600">A versão publicada é imutável. Alterações permanecem no rascunho até uma nova validação e publicação. Ações sensíveis também dependem da política de execução do ambiente.</p></section>
    </div>
  </main>;
}
