import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { ArrowLeft } from "lucide-react";
import { ActionButton, ConfirmActionForm } from "@/components/app-shell/form-buttons";
import { ACTIVATION_STEPS, activation, daysLeft, formatPhone, leadAlert, leadMessages, leadScore, leadTemperature } from "@/lib/admin/growth-core.mjs";
import { loadLead } from "@/lib/admin/growth-service";
import { addLeadNoteAction, deleteLeadAction, scheduleLeadAction } from "../../growth-actions";
import { Banner, Empty, Panel, Pill, dateTime, ghostButton, inputClass, primaryButton } from "../../growth-ui";
import { LeadStageSelect } from "../lead-board";
import { LeadWhatsAppButton } from "../whatsapp-button";

import { audienceLabel } from "@/lib/marketing/trial-audiences.mjs";

export const metadata = { title: "Lead | NexaWi Clínicas" };
const planLabel = { nao_sei: "Ainda não sabe", starter: "Starter", growth: "Growth", premium: "Premium" };
const eventLabel = { landing_view: "Visitou a página", cta_click: "Clicou em um botão", demo_click: "Clicou na demonstração", demo_access: "Abriu a demonstração", pricing_click: "Clicou em um plano", pricing_view: "Viu os preços", whatsapp_click: "Clicou no WhatsApp", lead_form_start: "Começou o formulário", lead_submit: "Enviou o formulário", signup_click: "Clicou em criar conta", signup_started: "Começou o cadastro", signup_completed: "Criou a conta", faq_open: "Abriu uma dúvida", video_play: "Começou o vídeo", video_half: "Viu metade do vídeo", video_complete: "Viu o vídeo inteiro" };

export default async function LeadPage({ params }) {
  await connection();
  const { id } = await params;
  const data = await loadLead(id);
  if (!data) notFound();
  const { lead, history, clinic, health, visits } = data;
  const now = new Date().getTime();
  const alert = leadAlert(lead, now);
  const progress = health ? activation(health) : null;
  const facts = [
    ["Área", audienceLabel(lead.segmento_interesse) || lead.segmento_interesse || "Não informada"], ["Negócio", lead.clinica_nome || "Não informado"], ["E-mail", lead.email || "Não informado"], ["Profissionais", lead.profissionais_qtd || 1],
    ["Plano de interesse", planLabel[lead.plano_interesse] || lead.plano_interesse], ["Origem", lead.utm_source || lead.origem], ["Campanha", lead.utm_campaign || "Sem campanha"],
    ["Anúncio", lead.utm_content || "Não identificado"], ["Chegou em", dateTime(lead.created_at)], ["Primeiro contato", lead.primeiro_contato_em ? dateTime(lead.primeiro_contato_em) : "Ainda não feito"],
  ];
  return (
    <div className="min-w-0 space-y-5">
      <Link href="/dashboard-admin/leads" className="inline-flex min-h-10 items-center gap-2 text-sm font-bold text-neutral-600"><ArrowLeft size={16} />Leads</Link>
      <header className="min-w-0">
        <h1 className="break-words text-2xl font-black tracking-tight sm:text-3xl">{lead.nome}</h1>
        <div className="mt-2 flex flex-wrap items-center gap-2 text-sm text-neutral-700"><span className="font-semibold tabular-nums">{formatPhone(lead.whatsapp)}</span><Pill tone={leadTemperature(lead, now) === "quente" ? "danger" : "neutral"}>Contato {leadTemperature(lead, now)} · {leadScore(lead, now)}/100</Pill></div>
      </header>
      {alert ? <Banner tone={alert.tone}>{alert.text}. Chame agora com uma das mensagens prontas.</Banner> : null}

      <div className="grid min-w-0 gap-5 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="min-w-0 space-y-5">
          <Panel title="Falar no WhatsApp" description="A mensagem abre pronta. Você confere, muda o que quiser e envia.">
            <ul className="space-y-3">
              {leadMessages(lead).map((message) => (
                <li key={message.id} className="rounded-xl border border-neutral-200 p-3.5">
                  <p className="text-sm font-bold">{message.label}</p>
                  <p className="mt-1 break-words text-sm leading-6 text-neutral-600">{message.text}</p>
                  <LeadWhatsAppButton id={lead.id} phone={lead.whatsapp} message={message.text} label={message.label} className="mt-3 inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-emerald-700 px-4 text-sm font-bold text-white">Abrir conversa</LeadWhatsAppButton>
                </li>
              ))}
            </ul>
          </Panel>

          <Panel title="Histórico">
            <form action={addLeadNoteAction} className="flex flex-col gap-2 sm:flex-row">
              <input type="hidden" name="id" value={lead.id} />
              <label className="min-w-0 flex-1"><span className="sr-only">Anotação</span><input name="nota" required maxLength={1000} placeholder="Anote o que a pessoa disse" className={inputClass} /></label>
              <ActionButton className={primaryButton}>Anotar</ActionButton>
            </form>
            {lead.observacoes ? <p className="mt-4 rounded-xl bg-neutral-50 p-3 text-sm">{lead.observacoes}</p> : null}
            {history.length ? (
              <ol className="mt-4 space-y-4 border-l-2 border-neutral-200 pl-4">
                {history.map((item) => <li key={item.id}><p className="break-words text-sm leading-6">{item.descricao}</p><p className="text-xs text-neutral-500">{dateTime(item.created_at)}</p></li>)}
              </ol>
            ) : <div className="mt-4"><Empty>Nada registrado ainda.</Empty></div>}
          </Panel>

          {visits.length ? (
            <Panel title="O que fez no site">
              <ol className="space-y-2">{visits.map((item, index) => <li key={index} className="flex flex-wrap justify-between gap-x-4 text-sm"><span>{eventLabel[item.event_name] || "Outra ação"} <span className="text-neutral-500">{item.pagina}</span></span><time className="text-xs text-neutral-500">{dateTime(item.created_at)}</time></li>)}</ol>
            </Panel>
          ) : null}
        </div>

        <aside className="min-w-0 space-y-5">
          <Panel><LeadStageSelect lead={lead} />{lead.motivo_perda ? <p className="mt-2 text-sm text-neutral-600">Motivo: {lead.motivo_perda}</p> : null}</Panel>
          <Panel title="Próximo retorno">
            {lead.proxima_acao_em ? (
              <div className="mb-4 rounded-xl bg-orange-50 p-3">
                <p className="text-sm font-bold">{lead.proxima_acao}</p><p className="text-sm text-neutral-700">{dateTime(lead.proxima_acao_em)}</p>
                <form action={scheduleLeadAction} className="mt-2"><input type="hidden" name="id" value={lead.id} /><input type="hidden" name="limpar" value="1" /><ActionButton className={ghostButton}>Já fiz</ActionButton></form>
              </div>
            ) : null}
            <form action={scheduleLeadAction} className="space-y-3">
              <input type="hidden" name="id" value={lead.id} />
              <label className="block text-sm font-semibold">Quando<input required type="datetime-local" name="quando" className={`${inputClass} mt-1`} /></label>
              <label className="block text-sm font-semibold">O que fazer<input name="acao" maxLength={160} placeholder="Retornar no WhatsApp" className={`${inputClass} mt-1`} /></label>
              <ActionButton className={`${ghostButton} w-full`}>Marcar retorno</ActionButton>
            </form>
          </Panel>
          <Panel title="Dados do contato">
            <dl className="space-y-2.5 text-sm">{facts.map(([label, value]) => <div key={label} className="flex justify-between gap-4"><dt className="shrink-0 text-neutral-500">{label}</dt><dd className="min-w-0 break-words text-right font-semibold">{value}</dd></div>)}</dl>
          </Panel>
          {clinic ? (
            <Panel title="Clínica no sistema">
              <p className="font-bold">{clinic.nome}</p>
              <p className="mt-1 text-sm text-neutral-600">{clinic.status === "trial" ? daysLeft(clinic.trial_ends_at, now) > 0 ? `Teste termina em ${daysLeft(clinic.trial_ends_at, now)} dias` : "Teste terminado" : "Fora do teste"} · Plano {clinic.plano}</p>
              <ul className="mt-3 space-y-1.5 text-sm">{ACTIVATION_STEPS.map((step) => <li key={step.id}>{progress.done.includes(step.id) ? "✓" : "○"} {step.label}</li>)}</ul>
              <Link href={`/dashboard-admin/clinicas?q=${encodeURIComponent(clinic.slug)}`} className={`${ghostButton} mt-3 w-full`}>Abrir clínica</Link>
            </Panel>
          ) : null}
          <ConfirmActionForm action={deleteLeadAction} message={`Excluir ${lead.nome} e todo o histórico? Não dá para desfazer.`}>
            <input type="hidden" name="id" value={lead.id} />
            <ActionButton className="min-h-11 w-full text-sm font-bold text-red-700">Excluir contato</ActionButton>
          </ConfirmActionForm>
        </aside>
      </div>
    </div>
  );
}
