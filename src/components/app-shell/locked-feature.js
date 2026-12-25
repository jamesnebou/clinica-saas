"use client";

import { Check, Lock, X } from "lucide-react";
import { useId, useRef } from "react";

function PlanCard({ plan, needed, canUpgrade }) {
  return (
    <article className={`flex min-w-0 flex-col rounded-lg border p-5 ${needed ? "order-first border-2 border-[#ed7009] bg-[#1c1c1c] !text-[#fff] lg:order-none" : "border-[#dedbd4] bg-[#f8f7f4] !text-[#1c1c1c]"}`}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className={`text-xl font-black ${needed ? "!text-[#fff]" : "!text-[#1c1c1c]"}`}>{plan.name}</h3>
        {plan.current || needed ? <span className={`rounded-full px-3 py-1 text-xs font-black ${needed ? "bg-[#ed7009] !text-[#171514]" : "bg-[#e4e0d8] !text-[#1c1c1c]"}`}>{needed ? "Libera este recurso" : "Seu plano"}</span> : null}
      </div>
      <p className="mt-3 text-3xl font-black">{plan.price}<span className="text-sm font-bold opacity-70">/mês</span></p>
      <ul className={`mb-5 mt-4 space-y-2 border-t pt-4 text-sm leading-5 ${needed ? "border-[#4a4643]" : "border-[#dedbd4]"}`}>
        {[...plan.highlights, ...plan.limits].map((item) => (
          <li key={item} className="flex gap-2"><Check size={16} className={`mt-0.5 shrink-0 ${needed ? "text-[#34d399]" : "text-[#047857]"}`} aria-hidden="true" />{item}</li>
        ))}
      </ul>
      {canUpgrade && !plan.current ? (
        <a href={`/dashboard/assinatura#plano-${plan.slug}`} className={`mt-auto flex min-h-12 items-center justify-center rounded-full px-4 text-sm font-black ${needed ? "bg-[#ed7009] !text-[#171514] hover:bg-[#ff8a2b]" : "bg-[#1c1c1c] !text-[#fff] hover:bg-[#3a3735]"}`}>Quero este plano</a>
      ) : null}
    </article>
  );
}

// Recurso que existe no sistema, mas não no plano da clínica: mostra o cadeado e, ao clicar, compara os planos.
export function LockedFeature({ label, lock, className = "", children }) {
  const dialog = useRef(null);
  const titleId = useId();
  const close = () => dialog.current?.close();

  return (
    <>
      <button type="button" aria-haspopup="dialog" onClick={() => dialog.current?.showModal()} className={className}>
        {children}
        <Lock size={14} className="ml-auto shrink-0 opacity-70" aria-hidden="true" />
        <span className="sr-only">, não incluído no seu plano</span>
      </button>
      <dialog
        ref={dialog}
        aria-labelledby={titleId}
        onClick={(event) => { if (event.target === dialog.current) close(); }}
        className="m-auto max-h-[calc(100dvh-1.5rem)] w-[calc(100%-1.5rem)] max-w-5xl overflow-y-auto overscroll-contain whitespace-normal rounded-2xl bg-[#fff] p-0 text-left font-normal backdrop:bg-black/75"
      >
        <div className="p-5 !text-[#1c1c1c] sm:p-7">
          <div className="flex items-start justify-between gap-4">
            <div className="min-w-0">
              <h2 id={titleId} className="text-xl font-black leading-tight !text-[#1c1c1c] sm:text-2xl">{label} faz parte do plano {lock.planName}</h2>
              <p className="mt-2 text-[15px] leading-6 !text-[#57534e]">{lock.benefit}</p>
              {lock.canUpgrade ? null : <p className="mt-2 text-[15px] font-bold !text-[#1c1c1c]">Peça ao responsável pela clínica para mudar o plano.</p>}
            </div>
            <button type="button" onClick={close} aria-label="Fechar" className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg border border-[#dedbd4] !text-[#1c1c1c] hover:bg-[#f8f7f4]"><X size={20} /></button>
          </div>
          <div className="mt-6 grid gap-4 lg:grid-cols-3">
            {lock.cards.map((plan) => <PlanCard key={plan.slug} plan={plan} needed={plan.slug === lock.planSlug} canUpgrade={lock.canUpgrade} />)}
          </div>
        </div>
      </dialog>
    </>
  );
}
