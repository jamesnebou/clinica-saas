"use client";

import Link from "next/link";
import { useOptimistic, useState, useTransition } from "react";
import { DndContext, KeyboardSensor, PointerSensor, closestCorners, pointerWithin, useDraggable, useDroppable, useSensor, useSensors } from "@dnd-kit/core";
import { CSS } from "@dnd-kit/utilities";
import { GripVertical } from "lucide-react";
import { LEAD_STAGES, LOSS_REASONS, formatPhone, leadAlert, leadMessages, leadTemperature, stageLabel } from "@/lib/admin/growth-core.mjs";
import { moveLeadAction } from "../growth-actions";
import { LeadWhatsAppButton } from "./whatsapp-button";

const temperature = { quente: "bg-red-50 text-red-800", morno: "bg-amber-50 text-amber-900", frio: "bg-neutral-100 text-neutral-700" };
const alertTone = { danger: "text-red-700", warn: "text-amber-800" };

// Vale a coluna sob o ponteiro. No teclado não há ponteiro, então usa a mais próxima.
function columnUnderPointer(args) {
  const under = pointerWithin(args);
  return under.length || args.pointerCoordinates ? under : closestCorners(args);
}

function LeadCard({ lead, now, onMove, draggable }) {
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, isDragging } = useDraggable({ id: lead.id, data: { status: lead.status }, disabled: !draggable });
  const alert = leadAlert(lead, now);
  const temp = leadTemperature(lead, now);
  const message = leadMessages(lead)[0];
  return (
    <article ref={setNodeRef} style={{ transform: CSS.Translate.toString(transform), zIndex: isDragging ? 20 : undefined, position: "relative" }} className={`rounded-xl border bg-white p-3 ${isDragging ? "border-[#ed7009] shadow-xl" : "border-neutral-200"}`}>
      <div className="flex items-start gap-1">
        <Link href={`/dashboard-admin/leads/${lead.id}`} className="min-w-0 flex-1">
          <p className="break-words text-sm font-black">{lead.nome}</p>
          <p className="mt-0.5 break-words text-xs text-neutral-600">{lead.clinica_nome || formatPhone(lead.whatsapp)}</p>
        </Link>
        {draggable ? <button ref={setActivatorNodeRef} {...attributes} {...listeners} type="button" aria-label={`Arrastar ${lead.nome}`} className="-mr-1 -mt-1 hidden h-9 w-8 cursor-grab touch-none items-center justify-center text-neutral-400 lg:flex"><GripVertical size={16} /></button> : null}
      </div>
      <div className="mt-2 flex flex-wrap items-center gap-1.5 text-xs">
        {!["convertido", "perdido"].includes(lead.status) ? <span className={`rounded-full px-2 py-0.5 font-bold capitalize ${temperature[temp]}`}>{temp}</span> : null}
        <span className="text-neutral-600">{lead.profissionais_qtd || 1} prof.</span>
        {lead.utm_campaign ? <span className="max-w-full truncate text-neutral-600">{lead.utm_campaign}</span> : null}
      </div>
      {alert ? <p className={`mt-2 text-xs font-bold ${alertTone[alert.tone]}`}>{alert.text}</p> : null}
      {lead.status === "perdido" && lead.motivo_perda ? <p className="mt-2 text-xs text-neutral-600">Motivo: {lead.motivo_perda}</p> : null}
      <div className="mt-3 flex gap-2">
        <LeadWhatsAppButton id={lead.id} phone={lead.whatsapp} message={message.text} label={message.label} className="inline-flex min-h-10 flex-1 items-center justify-center gap-1.5 rounded-lg bg-emerald-700 px-2 text-xs font-bold text-white">WhatsApp</LeadWhatsAppButton>
        <label className="min-w-0 flex-1">
          <span className="sr-only">Mover {lead.nome}</span>
          <select value="" onChange={(event) => onMove(lead, event.target.value)} className="h-10 w-full min-w-0 rounded-lg border border-neutral-300 bg-white px-2 text-xs font-bold">
            <option value="" disabled>Mover</option>
            {LEAD_STAGES.filter((stage) => stage.id !== lead.status).map((stage) => <option key={stage.id} value={stage.id}>{stage.label}</option>)}
          </select>
        </label>
      </div>
    </article>
  );
}

function Column({ stage, leads, count, now, onMove, active, listHref }) {
  const { setNodeRef, isOver } = useDroppable({ id: stage.id });
  return (
    <section ref={setNodeRef} aria-label={stage.label} className={`${active ? "block" : "hidden"} min-w-0 rounded-2xl p-2 lg:block lg:w-64 lg:shrink-0 ${isOver ? "bg-orange-100" : "bg-black/[0.035]"}`}>
      <div className="flex items-baseline justify-between gap-2 px-1 pb-2 pt-1">
        <div><h2 className="text-sm font-black">{stage.label}</h2><p className="text-xs text-neutral-600">{stage.hint}</p></div>
        <span className="text-sm font-black tabular-nums">{count.toLocaleString("pt-BR")}</span>
      </div>
      <div className="space-y-2">
        {leads.map((lead) => <LeadCard key={lead.id} lead={lead} now={now} onMove={onMove} draggable />)}
        {!leads.length ? <p className="px-2 py-6 text-center text-xs text-neutral-500">Ninguém nesta etapa.</p> : null}
        {count > leads.length ? <Link href={`${listHref}&status=${stage.id}`} className="block rounded-lg px-2 py-3 text-center text-xs font-bold text-[#9a4306]">Ver todos os {count.toLocaleString("pt-BR")}</Link> : null}
      </div>
    </section>
  );
}

export function LeadBoard({ board, now, listHref }) {
  const [tab, setTab] = useState("novo");
  const [lost, setLost] = useState(null);
  const [error, setError] = useState("");
  const [, startTransition] = useTransition();
  const [state, applyMove] = useOptimistic(board, (current, { lead, status }) => ({
    ...current,
    [lead.status]: { rows: current[lead.status].rows.filter((item) => item.id !== lead.id), count: Math.max(0, current[lead.status].count - 1) },
    [status]: { rows: [{ ...lead, status }, ...current[status].rows], count: current[status].count + 1 },
  }));
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 6 } }), useSensor(KeyboardSensor));

  function move(lead, status, reason) {
    if (!status || status === lead.status) return;
    if (status === "perdido" && !reason) { setLost(lead); return; }
    setLost(null);
    setError("");
    startTransition(async () => {
      applyMove({ lead, status });
      const result = await moveLeadAction(lead.id, status, reason).catch(() => null);
      if (!result?.ok) setError(result?.message || "Não foi possível mover agora. Tente de novo.");
    });
  }

  return (
    <div>
      {error ? <p role="alert" className="mb-3 rounded-xl bg-red-50 px-4 py-3 text-sm font-semibold text-red-800">{error}</p> : null}
      <label className="mb-3 block lg:hidden">
        <span className="text-sm font-semibold text-neutral-700">Etapa</span>
        <select value={tab} onChange={(event) => setTab(event.target.value)} className="mt-1 h-12 w-full rounded-xl border border-neutral-300 bg-white px-3 text-base font-bold">
          {LEAD_STAGES.map((stage) => <option key={stage.id} value={stage.id}>{stage.label} ({state[stage.id].count})</option>)}
        </select>
      </label>
      <DndContext id="leads" sensors={sensors} collisionDetection={columnUnderPointer} onDragEnd={({ active, over }) => {
        const from = active.data.current?.status;
        const lead = state[from]?.rows.find((item) => item.id === active.id);
        if (lead && over) move(lead, over.id);
      }}>
        <div className="lg:flex lg:items-start lg:gap-3 lg:overflow-x-auto lg:pb-4">
          {LEAD_STAGES.map((stage) => <Column key={stage.id} stage={stage} leads={state[stage.id].rows} count={state[stage.id].count} now={now} onMove={move} active={tab === stage.id} listHref={listHref} />)}
        </div>
      </DndContext>
      {lost ? (
        <div className="fixed inset-0 z-[100] flex items-end justify-center bg-black/50 p-3 sm:items-center" onClick={() => setLost(null)}>
          <div role="dialog" aria-modal="true" aria-labelledby="lost-title" className="w-full max-w-md rounded-2xl bg-white p-5" onClick={(event) => event.stopPropagation()} onKeyDown={(event) => event.key === "Escape" && setLost(null)}>
            <h2 id="lost-title" className="text-lg font-black">Por que {lost.nome} não seguiu?</h2>
            <p className="mt-1 text-sm text-neutral-600">O motivo mostra o que melhorar na venda e no anúncio.</p>
            <div className="mt-4 grid grid-cols-2 gap-2">
              {LOSS_REASONS.map((reason, index) => <button key={reason} type="button" autoFocus={index === 0} onClick={() => move(lost, "perdido", reason)} className="min-h-11 rounded-xl border border-neutral-300 px-3 text-sm font-bold hover:border-[#ed7009]">{reason}</button>)}
            </div>
            <button type="button" onClick={() => setLost(null)} className="mt-3 min-h-11 w-full text-sm font-bold text-neutral-600">Manter em {stageLabel(lost.status)}</button>
          </div>
        </div>
      ) : null}
    </div>
  );
}

export function LeadStageSelect({ lead }) {
  const [pending, startTransition] = useTransition();
  const [asking, setAsking] = useState(false);
  const [error, setError] = useState("");
  const send = (status, reason) => startTransition(async () => {
    const result = await moveLeadAction(lead.id, status, reason).catch(() => null);
    setError(result?.ok ? "" : result?.message || "Não foi possível mover agora.");
    if (result?.ok) setAsking(false);
  });
  return (
    <div>
      <label className="block text-sm font-semibold text-neutral-700">Etapa
        <select value={asking ? "perdido" : lead.status} disabled={pending} onChange={(event) => event.target.value === "perdido" ? setAsking(true) : (setAsking(false), send(event.target.value))} className="mt-1.5 h-11 w-full rounded-xl border border-neutral-300 bg-white px-3 text-sm font-bold disabled:opacity-60">
          {LEAD_STAGES.map((stage) => <option key={stage.id} value={stage.id}>{stage.label}</option>)}
        </select>
      </label>
      {asking && lead.status !== "perdido" ? (
        <label className="mt-3 block text-sm font-semibold text-neutral-700">Motivo da perda
          <select defaultValue="" disabled={pending} onChange={(event) => send("perdido", event.target.value)} className="mt-1.5 h-11 w-full rounded-xl border border-neutral-300 bg-white px-3 text-sm">
            <option value="" disabled>Escolha o motivo</option>
            {LOSS_REASONS.map((reason) => <option key={reason}>{reason}</option>)}
          </select>
        </label>
      ) : null}
      {error ? <p role="alert" className="mt-2 text-sm font-semibold text-red-700">{error}</p> : null}
    </div>
  );
}
