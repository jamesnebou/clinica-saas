"use client";

import { ActionButton } from "@/components/app-shell/form-buttons";
import { deleteProcedimentoAction } from "../actions";

export function EditProcedimentoButton({ targetId, nome }) {
  function openForm() {
    const details = document.getElementById(targetId);
    if (!details) return;
    details.open = true;
    details.scrollIntoView({ block: "start", behavior: "smooth" });
    details.querySelector('input[name="nome"]')?.focus({ preventScroll: true });
  }

  return <button type="button" onClick={openForm} aria-controls={targetId} aria-label={`Editar ${nome}`} className="h-9 rounded-lg border border-neutral-200 px-3 text-sm font-semibold">Editar</button>;
}

export function DeleteProcedimentoButton({ id, nome }) {
  return (
    <form
      action={deleteProcedimentoAction}
      onSubmit={(event) => {
        if (!window.confirm(`Excluir o cadastro de "${nome}"? Esta ação não pode ser desfeita.`)) {
          event.preventDefault();
        }
      }}
    >
      <input type="hidden" name="id" value={id} />
      <ActionButton type="submit" className="h-9 rounded-lg border border-red-200 px-3 text-sm font-semibold text-red-700">Excluir</ActionButton>
    </form>
  );
}
