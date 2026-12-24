"use client";

import { useState } from "react";

const SERIES = [
  { id: "leads", label: "Contatos" },
  { id: "visitantes", label: "Visitantes" },
  { id: "clinicas", label: "Testes" },
];
const day = (value) => `${value.slice(8, 10)}/${value.slice(5, 7)}`;

export function DailyChart({ data = [] }) {
  const [serie, setSerie] = useState("leads");
  const [selected, setSelected] = useState(null);
  const top = Math.max(1, ...data.map((item) => Number(item[serie] || 0)));
  const total = data.reduce((sum, item) => sum + Number(item[serie] || 0), 0);
  const label = SERIES.find((item) => item.id === serie).label;
  const focus = selected !== null ? data[selected] : null;
  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex rounded-xl bg-neutral-100 p-1" role="group" aria-label="O que mostrar">
          {SERIES.map((item) => <button key={item.id} type="button" aria-pressed={serie === item.id} onClick={() => setSerie(item.id)} className={`min-h-10 rounded-lg px-3 text-sm font-bold ${serie === item.id ? "bg-white text-neutral-950 shadow" : "text-neutral-600"}`}>{item.label}</button>)}
        </div>
        <p className="text-sm text-neutral-600" aria-live="polite">{focus ? <><strong className="text-neutral-950">{Number(focus[serie]).toLocaleString("pt-BR")}</strong> em {day(focus.dia)}</> : <><strong className="text-neutral-950">{total.toLocaleString("pt-BR")}</strong> no período</>}</p>
      </div>
      <div className="mt-4 flex items-stretch gap-2">
        <div className="flex h-40 flex-col justify-between text-right text-xs tabular-nums text-neutral-500" aria-hidden="true"><span>{top.toLocaleString("pt-BR")}</span><span>0</span></div>
        <div className="flex h-40 min-w-0 flex-1 items-end gap-[2px] border-b border-t border-neutral-200" onMouseLeave={() => setSelected(null)}>
          {data.map((item, index) => (
            <button key={item.dia} type="button" tabIndex={-1} aria-hidden="true" onMouseEnter={() => setSelected(index)} onClick={() => setSelected(index)} className="flex h-full min-w-0 flex-1 items-end justify-center">
              <span className={`block w-full max-w-7 rounded-t ${selected === index ? "bg-[#8f3e05]" : "bg-[#d9640c]"}`} style={{ height: `${(Number(item[serie] || 0) / top) * 100}%`, minHeight: Number(item[serie]) ? 3 : 0 }} />
            </button>
          ))}
        </div>
      </div>
      {data.length ? <div className="mt-1.5 flex justify-between pl-6 text-xs text-neutral-500"><span>{day(data[0].dia)}</span>{data.length > 1 ? <span>{day(data[data.length - 1].dia)}</span> : null}</div> : null}
      <details className="mt-3 text-sm">
        <summary className="inline-flex min-h-10 cursor-pointer items-center font-semibold text-neutral-600">Ver em tabela</summary>
        <div className="mt-2 max-h-64 overflow-y-auto">
          <table className="w-full text-left tabular-nums"><thead><tr className="text-xs text-neutral-500"><th className="py-1.5">Dia</th><th className="py-1.5 text-right">{label}</th></tr></thead>
            <tbody>{data.map((item) => <tr key={item.dia} className="border-t border-neutral-100"><td className="py-1.5">{day(item.dia)}</td><td className="py-1.5 text-right">{Number(item[serie]).toLocaleString("pt-BR")}</td></tr>)}</tbody></table>
        </div>
      </details>
    </div>
  );
}
