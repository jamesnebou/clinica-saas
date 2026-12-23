"use client";

import { useEffect, useRef, useState } from "react";
import { listAgendaSlotsAction } from "./actions";

const FIELD = "dashboard-field mt-2 h-11 w-full rounded-lg border border-neutral-200 bg-white px-3 text-sm text-neutral-900 outline-none transition focus:border-[var(--clinic-primary)]";

function performs(professional, procedureId) {
  return !procedureId || !professional?.procedimentos?.length || professional.procedimentos.includes(procedureId);
}

export function AgendaScheduleFields({ professionals, procedures, labels, defaultProfessional = "", defaultProcedure = "", defaultStart = "" }) {
  const containerRef = useRef(null);
  const defaultValue = String(procedures.find((item) => item.id === defaultProcedure)?.preco ?? 0);
  const [professionalId, setProfessionalId] = useState(defaultProfessional);
  const [procedureId, setProcedureId] = useState(defaultProcedure);
  const [start, setStart] = useState(defaultStart);
  const [end, setEnd] = useState("");
  const [value, setValue] = useState(defaultValue);
  const [result, setResult] = useState({ key: "", slots: [], message: "" });
  const date = start.slice(0, 10);
  const ready = Boolean(professionalId && procedureId && date.length === 10);
  const requestKey = ready ? `${professionalId}|${procedureId}|${date}` : "";
  const loading = ready && result.key !== requestKey;
  const professional = professionals.find((item) => item.id === professionalId);

  useEffect(() => {
    if (!requestKey) return undefined;
    let active = true;
    const [nextProfessional, nextProcedure, nextDate] = requestKey.split("|");
    listAgendaSlotsAction({ professionalId: nextProfessional, procedureId: nextProcedure, date: nextDate })
      .catch(() => ({ slots: [], message: "Não foi possível consultar os horários agora." }))
      .then((data) => { if (active) setResult({ key: requestKey, slots: data?.slots || [], message: data?.message || "" }); });
    return () => { active = false; };
  }, [requestKey]);

  // O navegador limpa o formulário depois do envio; os campos controlados acompanham essa limpeza.
  useEffect(() => {
    const form = containerRef.current?.closest("form");
    if (!form) return undefined;
    const handleReset = () => {
      setProfessionalId(defaultProfessional);
      setProcedureId(defaultProcedure);
      setStart(defaultStart);
      setEnd("");
      setValue(defaultValue);
    };
    form.addEventListener("reset", handleReset);
    return () => form.removeEventListener("reset", handleReset);
  }, [defaultProfessional, defaultProcedure, defaultStart, defaultValue]);

  // Escolher o procedimento preenche o valor com o preço atual dele; a equipe ainda pode alterar.
  function chooseProcedure(nextId) {
    setProcedureId(nextId);
    setValue(String(procedures.find((item) => item.id === nextId)?.preco ?? 0));
  }

  return <div ref={containerRef} className="space-y-4">
    <label className="block">
      <span className="text-sm font-medium text-neutral-700">{labels.professional}</span>
      <select name="profissional_id" value={professionalId} onChange={(event) => setProfessionalId(event.target.value)} required className={FIELD}>
        <option value="">Selecione</option>
        {professionals.map((item) => <option key={item.id} value={item.id} disabled={!performs(item, procedureId)}>{item.nome}{performs(item, procedureId) ? "" : " (não realiza)"}</option>)}
      </select>
    </label>
    <label className="block">
      <span className="text-sm font-medium text-neutral-700">{labels.procedure}</span>
      <select name="procedimento_id" value={procedureId} onChange={(event) => chooseProcedure(event.target.value)} required className={FIELD}>
        <option value="">Selecione</option>
        {procedures.map((item) => <option key={item.id} value={item.id} disabled={!performs(professional, item.id)}>{item.label}{performs(professional, item.id) ? "" : " (não realiza)"}</option>)}
      </select>
    </label>
    <div className="grid gap-4 sm:grid-cols-2">
      <label className="block">
        <span className="text-sm font-medium text-neutral-700">Início</span>
        <input name="inicio" type="datetime-local" required value={start} onChange={(event) => setStart(event.target.value)} className={FIELD} />
      </label>
      <label className="block">
        <span className="text-sm font-medium text-neutral-700">Fim (opcional)</span>
        <input name="fim" type="datetime-local" value={end} onChange={(event) => setEnd(event.target.value)} className={FIELD} />
      </label>
    </div>
    <div className="rounded-lg border border-neutral-200 bg-neutral-50 p-3" aria-live="polite">
      <p className="text-xs font-bold text-neutral-700">Horários livres{date ? ` em ${date.split("-").reverse().join("/")}` : ""}</p>
      {!ready ? <p className="mt-2 text-xs leading-5 text-neutral-500">Escolha {labels.professional.toLocaleLowerCase("pt-BR")}, {labels.procedure.toLocaleLowerCase("pt-BR")} e a data para ver os horários.</p> : null}
      {loading ? <p className="mt-2 text-xs text-neutral-500">Consultando horários...</p> : null}
      {ready && !loading && result.slots.length ? <div className="mt-2 flex max-h-40 flex-wrap gap-2 overflow-y-auto" role="group" aria-label="Horários livres">
        {result.slots.map((slot) => <button key={slot.value} type="button" aria-pressed={start === slot.value} onClick={() => { setStart(slot.value); setEnd(""); }} className={`h-9 rounded-lg border px-3 text-xs font-bold transition ${start === slot.value ? "border-transparent bg-[var(--clinic-primary)] text-white" : "border-neutral-200 bg-white text-neutral-700 hover:border-[var(--clinic-primary)]"}`}>{slot.label}</button>)}
      </div> : null}
      {ready && !loading && !result.slots.length ? <p className="mt-2 text-xs font-semibold text-amber-800">{result.message || "Nenhum horário livre nesta data."}</p> : null}
    </div>
    <p className="text-xs leading-5 text-neutral-500">Se o fim ficar vazio, o sistema calcula pela duração do procedimento.</p>
    <label className="block">
      <span className="text-sm font-medium text-neutral-700">Valor</span>
      <input name="valor" type="number" step="0.01" value={value} onChange={(event) => setValue(event.target.value)} className={FIELD} />
    </label>
  </div>;
}
