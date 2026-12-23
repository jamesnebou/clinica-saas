"use client";

import { useRef } from "react";

export function PublicFormGuard({ requestField = "" }) {
  // O React limpa o campo oculto a cada nova renderização; o horário de abertura precisa sobreviver a isso,
  // senão quem confirma rápido depois de abrir o resumo é tratado como robô.
  const startedAt = useRef("");
  return (
    <>
      <div className="pointer-events-none absolute -left-[10000px] top-auto h-px w-px overflow-hidden" aria-hidden="true">
        <label>
          Website
          <input name="website" tabIndex={-1} autoComplete="off" />
        </label>
      </div>
      <input
        type="hidden"
        name="form_started_at"
        defaultValue=""
        ref={(node) => {
          if (!node) return;
          startedAt.current ||= String(Date.now());
          node.value = startedAt.current;
        }}
      />
      {requestField ? (
        <input
          type="hidden"
          name={requestField}
          defaultValue=""
          ref={(node) => { if (node && !node.value) node.value = globalThis.crypto?.randomUUID?.() || ""; }}
        />
      ) : null}
    </>
  );
}
