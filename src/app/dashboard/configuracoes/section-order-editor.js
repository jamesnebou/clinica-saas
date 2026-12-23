"use client";

import { useState } from "react";
import { ChevronDown, ChevronUp } from "lucide-react";
import { PUBLIC_SITE_SECTIONS, normalizeSectionOrder } from "@/lib/public-site/sections.mjs";

const LABELS = Object.fromEntries(PUBLIC_SITE_SECTIONS);

export function SectionOrderEditor({ defaultOrder }) {
  const [order, setOrder] = useState(() => normalizeSectionOrder(defaultOrder));

  function move(index, direction) {
    setOrder((current) => {
      const target = index + direction;
      if (target < 0 || target >= current.length) return current;
      const next = [...current];
      [next[index], next[target]] = [next[target], next[index]];
      return next;
    });
  }

  return <div>
    <ol className="grid gap-2">
      {order.map((key, index) => <li key={key} className="flex items-center gap-3 rounded-lg border border-neutral-200 bg-white px-3 py-2 text-sm">
        <input type="hidden" name="site_secao" value={key} />
        <span className="w-6 text-xs font-bold text-neutral-400">{index + 1}</span>
        <span className="flex-1 font-semibold text-neutral-800">{LABELS[key]}</span>
        <button type="button" onClick={() => move(index, -1)} disabled={!index} aria-label={`Subir ${LABELS[key]}`} className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-neutral-200 disabled:opacity-30"><ChevronUp size={16} /></button>
        <button type="button" onClick={() => move(index, 1)} disabled={index === order.length - 1} aria-label={`Descer ${LABELS[key]}`} className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-neutral-200 disabled:opacity-30"><ChevronDown size={16} /></button>
      </li>)}
    </ol>
    <button type="button" onClick={() => setOrder(normalizeSectionOrder([]))} className="mt-3 h-9 rounded-lg border border-neutral-200 bg-white px-3 text-xs font-bold text-neutral-700">Voltar à ordem original</button>
  </div>;
}
