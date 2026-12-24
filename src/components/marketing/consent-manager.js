"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { Settings2, X } from "lucide-react";
import { getTrackingConsent, saveTrackingConsent } from "@/lib/tracking/consent";

const choice = "min-h-11 rounded-lg border border-neutral-950 bg-white px-2 text-sm font-bold leading-tight text-neutral-950";

export function ConsentManager() {
  const [consent, setConsent] = useState(null);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const timer = window.setTimeout(() => setConsent(getTrackingConsent()), 0);
    return () => window.clearTimeout(timer);
  }, []);

  // Enquanto a pessoa não escolhe, a barra fica embaixo e o conteúdo continua legível e clicável.
  const asking = Boolean(consent && !consent.decided && !open);
  useEffect(() => {
    if (!asking) return undefined;
    document.body.classList.add("consent-pending");
    return () => document.body.classList.remove("consent-pending");
  }, [asking]);

  if (!consent) return null;

  function persist(next) {
    setConsent(saveTrackingConsent(next));
    setOpen(false);
  }

  // Fica no fim da página: o link de preferências vem depois do rodapé, não antes do cabeçalho.
  return createPortal(
    <>
      {asking ? (
        <section aria-label="Privacidade" className="fixed inset-x-0 bottom-0 z-[100] border-t border-neutral-200 bg-white px-4 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-3 text-neutral-950 shadow-[0_-12px_40px_rgba(0,0,0,0.14)]">
          <div className="mx-auto flex max-w-6xl flex-col gap-2.5 md:flex-row md:items-center md:justify-between">
            <p className="text-sm leading-5 text-neutral-700">Usamos cookies para medir visitas e anúncios. Você decide. <button type="button" onClick={() => setOpen(true)} className="font-bold text-neutral-950 underline">Personalizar</button></p>
            <div className="grid shrink-0 grid-cols-2 gap-2 md:w-80">
              <button type="button" onClick={() => persist({ analytics: false, marketing: false })} className={choice}>Só o necessário</button>
              <button type="button" onClick={() => persist({ analytics: true, marketing: true })} className={choice}>Aceitar</button>
            </div>
          </div>
        </section>
      ) : null}
      {open ? (
        <div className="fixed inset-0 z-[100] flex items-end bg-black/35 p-3 sm:items-center sm:justify-center" role="dialog" aria-modal="true" aria-labelledby="tracking-consent-title">
          <section className="w-full max-w-xl rounded-lg border border-neutral-200 bg-white p-5 text-neutral-950 shadow-2xl sm:p-6">
            <div className="flex items-start justify-between gap-4">
              <div><h2 id="tracking-consent-title" className="text-lg font-black">Privacidade e medição</h2><p className="mt-1 text-sm leading-6 text-neutral-600">Você escolhe como a NexaWi mede a visita e as campanhas. O essencial continua funcionando.</p></div>
              <button type="button" onClick={() => { setConsent(getTrackingConsent()); setOpen(false); }} className="flex h-11 w-11 shrink-0 items-center justify-center rounded-md border border-neutral-200" aria-label="Fechar preferências"><X size={17} /></button>
            </div>
            <div className="mt-5 grid gap-3">
              <label className="flex items-center justify-between gap-4 rounded-md border border-neutral-200 p-4"><span><strong className="block text-sm">Necessários</strong><span className="text-xs text-neutral-500">Segurança, sessão e funcionamento.</span></span><input type="checkbox" checked disabled className="h-4 w-4" /></label>
              <label className="flex items-center justify-between gap-4 rounded-md border border-neutral-200 p-4"><span><strong className="block text-sm">Análise</strong><span className="text-xs text-neutral-500">GA4, desempenho e uso agregado.</span></span><input type="checkbox" checked={consent.analytics} onChange={(event) => setConsent((current) => ({ ...current, analytics: event.target.checked }))} className="h-4 w-4 accent-[#ed7009]" /></label>
              <label className="flex items-center justify-between gap-4 rounded-md border border-neutral-200 p-4"><span><strong className="block text-sm">Marketing</strong><span className="text-xs text-neutral-500">Meta, Google Ads e atribuição de campanhas.</span></span><input type="checkbox" checked={consent.marketing} onChange={(event) => setConsent((current) => ({ ...current, marketing: event.target.checked }))} className="h-4 w-4 accent-[#ed7009]" /></label>
            </div>
            <div className="mt-5 grid gap-2 sm:grid-cols-3"><button type="button" onClick={() => persist({ analytics: false, marketing: false })} className={choice}>Somente necessários</button><button type="button" onClick={() => persist(consent)} className={choice}>Salvar escolhas</button><button type="button" onClick={() => persist({ analytics: true, marketing: true })} className={choice}>Aceitar todos</button></div>
          </section>
        </div>
      ) : null}
      {consent.decided && !open ? (
        <div className="flex justify-center bg-[#141414] px-4 pb-4 pt-2"><button type="button" onClick={() => setOpen(true)} className="inline-flex min-h-11 items-center gap-2 px-3 text-xs font-semibold text-white/75 underline"><Settings2 size={14} aria-hidden="true" /> Preferências de privacidade</button></div>
      ) : null}
    </>,
    document.body,
  );
}
