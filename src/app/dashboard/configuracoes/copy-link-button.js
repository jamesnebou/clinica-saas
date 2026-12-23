"use client";

import { useState } from "react";
import { Check, Copy } from "lucide-react";

export function CopyLinkButton({ href, label = "Copiar link" }) {
  const [status, setStatus] = useState({ type: "idle", url: "" });

  async function copy() {
    const url = new URL(href, window.location.origin).toString();
    try {
      await navigator.clipboard.writeText(url);
      setStatus({ type: "copied", url });
    } catch {
      setStatus({ type: "manual", url });
    }
  }

  return <span className="inline-flex flex-wrap items-center gap-2">
    <button type="button" onClick={copy} className="inline-flex h-9 items-center gap-2 rounded-lg border border-neutral-200 bg-white px-3 text-xs font-bold text-neutral-700 shadow-sm transition hover:border-[var(--clinic-primary)] hover:text-[var(--clinic-primary)]">
      {status.type === "copied" ? <Check size={14} aria-hidden="true" /> : <Copy size={14} aria-hidden="true" />} {status.type === "copied" ? "Link copiado" : label}
    </button>
    <span role="status" className="break-all text-xs text-neutral-500">{status.type === "idle" ? "" : status.type === "copied" ? status.url : `Copie manualmente: ${status.url}`}</span>
  </span>;
}
