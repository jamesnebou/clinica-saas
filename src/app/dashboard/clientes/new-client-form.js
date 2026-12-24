"use client";

import { ActionButton } from "@/components/app-shell/form-buttons";
import { useRef, useState } from "react";
import Link from "next/link";
import { createClienteAction } from "../actions";
import { findDuplicateClientsAction } from "./actions";

export function NewClientForm({ children, submitLabel }) {
  const checkedContact = useRef("");
  const [duplicates, setDuplicates] = useState([]);
  const [checking, setChecking] = useState(false);

  function contactKey(form) {
    const data = new FormData(form);
    return `${String(data.get("telefone") || "").trim()}|${String(data.get("email") || "").trim()}`;
  }

  async function handleSubmit(event) {
    const form = event.currentTarget;
    const key = contactKey(form);
    if (key === "|" || checkedContact.current === key) return;

    event.preventDefault();
    if (checking) return;
    setChecking(true);
    const [telefone, email] = key.split("|");
    // Se a consulta falhar, o cadastro segue: o aviso ajuda, mas não pode impedir o atendimento.
    const found = await findDuplicateClientsAction({ telefone, email }).catch(() => []);
    setChecking(false);
    checkedContact.current = key;
    setDuplicates(found);
    if (!found.length) form.requestSubmit();
  }

  function clearWarning() {
    checkedContact.current = "";
    setDuplicates([]);
  }

  return <form action={createClienteAction} onSubmit={handleSubmit} onReset={clearWarning} onChange={(event) => { if (["telefone", "email"].includes(event.target.name) && duplicates.length) clearWarning(); }} className="rounded-lg border border-neutral-200 bg-white p-5 shadow-sm">
    {children}
    {duplicates.length ? <div role="alert" className="mt-4 rounded-lg border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
      <p className="font-bold">Já existe cadastro com este telefone ou e-mail</p>
      <ul className="mt-2 space-y-1">{duplicates.map((client) => <li key={client.id}><Link href={`/dashboard/clientes/${client.id}`} className="font-semibold underline">{client.nome}</Link> <span className="text-xs">{[client.telefone, client.email].filter(Boolean).join(" · ")}</span></li>)}</ul>
      <p className="mt-2 text-xs leading-5">Abra a ficha existente ou, se for outra pessoa, confirme o novo cadastro.</p>
    </div> : null}
    <ActionButton type="submit" disabled={checking} className="mt-4 h-11 rounded-lg bg-[linear-gradient(135deg,var(--clinic-primary),color-mix(in_srgb,var(--clinic-primary)_72%,#111))] px-5 text-sm font-semibold text-white shadow-[0_14px_30px_color-mix(in_srgb,var(--clinic-primary)_22%,transparent)] transition hover:brightness-105 disabled:opacity-60">{checking ? "Conferindo..." : duplicates.length ? "Cadastrar mesmo assim" : submitLabel}</ActionButton>
  </form>;
}
