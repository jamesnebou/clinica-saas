"use client";

import { Lock } from "lucide-react";
import { useId, useRef } from "react";
import { PopupCard } from "@/components/app-shell/system-announcement-popup";

// Recurso que existe no sistema, mas não no plano da clínica: mostra o cadeado e, ao clicar, explica como liberar.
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
        className="m-auto w-[calc(100%-2rem)] max-w-md whitespace-normal bg-transparent p-0 text-left backdrop:bg-black/75"
      >
        <PopupCard titleId={titleId} title={`${label} faz parte do plano ${lock.planName}`} body={lock.benefit}>
          {lock.price ? <p className="mb-4 text-[15px] !text-[#e4dfda]">Plano {lock.planName}: <strong className="!text-[#fff]">{lock.price}/mês</strong></p> : null}
          {lock.canUpgrade ? (
            <a href={`/dashboard/assinatura?recurso=${encodeURIComponent(lock.capability)}#planos`} className="flex min-h-12 w-full items-center justify-center rounded-xl bg-[#ed7009] px-4 text-base font-black !text-[#171514] hover:bg-[#ff8a2b]">Ver planos</a>
          ) : <p className="text-[15px] !text-[#e4dfda]">Peça ao responsável pela clínica para mudar o plano.</p>}
          <button type="button" onClick={close} className="mt-2 min-h-11 w-full text-sm font-bold !text-[#fff] underline">Agora não</button>
        </PopupCard>
      </dialog>
    </>
  );
}
