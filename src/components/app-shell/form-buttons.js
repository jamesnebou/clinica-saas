"use client";

import { useFormStatus } from "react-dom";

// Botão de envio que trava enquanto o formulário está sendo processado, para um clique duplo não repetir a ação.
export function ActionButton({ children, className = "", disabled = false, type = "submit", ...props }) {
  const { pending } = useFormStatus();
  return (
    <button {...props} type={type} disabled={disabled || pending} aria-busy={pending || undefined} className={`${className} disabled:cursor-wait disabled:opacity-60`}>
      {children}
    </button>
  );
}

export function SubmitButton({ children }) {
  return (
    <ActionButton className="min-h-11 rounded-lg bg-[linear-gradient(135deg,var(--clinic-primary),color-mix(in_srgb,var(--clinic-primary)_72%,#111))] px-5 py-2 text-sm font-semibold text-white shadow-[0_14px_30px_color-mix(in_srgb,var(--clinic-primary)_22%,transparent)] transition hover:-translate-y-0.5 hover:brightness-105">
      {children}
    </ActionButton>
  );
}

export function ConfirmActionForm({ action, message, className, children }) {
  return (
    <form
      action={action}
      className={className}
      onSubmit={(event) => {
        if (!window.confirm(message)) event.preventDefault();
      }}
    >
      {children}
    </form>
  );
}
