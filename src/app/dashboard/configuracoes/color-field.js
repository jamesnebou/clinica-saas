"use client";

import { useState } from "react";

const HEX = /^#[0-9a-f]{6}$/i;
const SUGGESTIONS = [
  ["Verde", "#047857"], ["Azul", "#1d4ed8"], ["Turquesa", "#0f766e"], ["Roxo", "#7e22ce"], ["Rosa", "#be185d"],
  ["Vinho", "#881337"], ["Terracota", "#9b4000"], ["Dourado", "#b7791f"], ["Grafite", "#374151"],
];

export function ColorField({ label, name, defaultValue }) {
  const [value, setValue] = useState(defaultValue);
  const valid = HEX.test(value);

  return (
    <div className="min-w-0" role="group" aria-label={label}>
      <span className="text-sm font-medium text-neutral-700">{label}</span>
      <div className="mt-2 flex items-center gap-2">
        <label className="relative h-11 min-w-0 flex-1 cursor-pointer overflow-hidden rounded-lg border border-neutral-200" style={{ backgroundColor: valid ? value : defaultValue }}>
          <span className="absolute inset-0 flex items-center justify-center">
            <span className="rounded-full bg-black/60 px-3 py-1 text-xs font-bold text-white">Escolher cor</span>
          </span>
          <input type="color" value={valid ? value : defaultValue} onChange={(event) => setValue(event.target.value)} aria-label={`Escolher ${label.toLocaleLowerCase("pt-BR")}`} className="absolute inset-0 h-full w-full cursor-pointer opacity-0" />
        </label>
        <input name={name} value={value} onChange={(event) => setValue(event.target.value.trim())} pattern="#[0-9a-fA-F]{6}" title="Use um código como #047857 ou toque em Escolher cor" aria-label={`Código da ${label.toLocaleLowerCase("pt-BR")}`} maxLength={7} className="dashboard-field h-11 w-28 shrink-0 rounded-lg border border-neutral-200 bg-white px-3 text-sm" />
      </div>
      <div className="mt-3 flex flex-wrap gap-2">
        {SUGGESTIONS.map(([colorName, color]) => (
          <button key={color} type="button" onClick={() => setValue(color)} title={colorName} aria-label={`Usar ${colorName}`} aria-pressed={value.toLowerCase() === color} className={`h-9 w-9 rounded-full border-2 ${value.toLowerCase() === color ? "border-neutral-950 ring-2 ring-white" : "border-white shadow-sm"}`} style={{ backgroundColor: color }} />
        ))}
      </div>
    </div>
  );
}
