"use client";

import { ChevronDown, Plus, X } from "lucide-react";
import { createContext, useContext, useId, useState } from "react";

// Abaixo de 768px o conteúdo começa fechado. No computador ele fica sempre aberto e o botão não aparece.
export function MobileReveal({ label, defaultOpen = false, children }) {
  const [open, setOpen] = useState(defaultOpen);
  const id = useId();

  return (
    <div className="min-w-0">
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        aria-expanded={open}
        aria-controls={id}
        className={`flex min-h-12 w-full items-center justify-center gap-2 rounded-lg px-4 text-sm font-bold md:hidden ${open ? "mb-3 border border-neutral-200 bg-white text-neutral-700" : "bg-[var(--clinic-primary)] text-white"}`}
      >
        {open ? <X size={18} /> : <Plus size={18} />} {open ? "Fechar" : label}
      </button>
      <div id={id} className={open ? "md:contents" : "hidden md:contents"}>{children}</div>
    </div>
  );
}

const MobileCardContext = createContext(null);

// Os trechos com a classe "mobile-more" só aparecem no celular depois do toque (regra em globals.css).
export function MobileCard({ as: Element = "article", defaultOpen = false, children, ...props }) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <MobileCardContext.Provider value={{ open, toggle: () => setOpen((value) => !value) }}>
      <Element {...props} data-mobile-open={open}>{children}</Element>
    </MobileCardContext.Provider>
  );
}

export function MobileCardSummary({ label, className = "", children }) {
  const { open, toggle } = useContext(MobileCardContext);
  return (
    <div className={`relative min-w-0 pr-9 md:pr-0 ${className}`}>
      {children}
      <button type="button" onClick={toggle} aria-expanded={open} aria-label={`${open ? "Fechar" : "Abrir"} ${label}`} className="absolute -inset-2 z-[2] flex items-center justify-end rounded-lg pr-2 text-neutral-500 md:hidden">
        <ChevronDown size={20} className={`transition-transform ${open ? "rotate-180" : ""}`} />
      </button>
    </div>
  );
}
