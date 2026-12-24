"use client";

import { ActionButton } from "@/components/app-shell/form-buttons";
import { deleteProfissionalAction } from "../actions";

export function DeleteProfissionalButton({ id, nome }) {
  return (
    <form
      action={deleteProfissionalAction}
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
