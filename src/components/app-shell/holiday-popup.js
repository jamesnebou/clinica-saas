"use client";

import { useEffect, useRef } from "react";

// Mensagem de Natal de 2026. Sai do ar sozinha à meia-noite do dia 27/12 (horário da Bahia).
const ENDS_AT = Date.parse("2026-12-27T00:00:00-03:00");
const OFFICIAL_HOST = "clinicas.nexawi.com.br";
const ALT = "Feliz Natal! Obrigado por fazer parte da nossa história. Que não falte carinho na sua mesa nem descanso para quem cuida de tanta gente. NexaWi Clínicas.";

export function HolidayPopup({ userId, isDemo = false }) {
  const dialog = useRef(null);
  const storageKey = `nexawi-natal-2026:${userId}`;

  useEffect(() => {
    // Visitantes da demonstração não são clientes: no site oficial, a mensagem não aparece para eles.
    if (Date.now() >= ENDS_AT || (isDemo && window.location.hostname === OFFICIAL_HOST)) return;
    try { if (window.localStorage.getItem(storageKey)) return; } catch { /* sem armazenamento, mostra de novo */ }
    if (!dialog.current?.open) dialog.current?.showModal();
  }, [storageKey, isDemo]);

  function close() {
    try { window.localStorage.setItem(storageKey, "1"); } catch { /* segue sem lembrar */ }
    dialog.current?.close();
  }

  return (
    <dialog ref={dialog} aria-label="Mensagem de Natal da NexaWi" onCancel={(event) => { event.preventDefault(); close(); }} className="m-auto w-[calc(100%-2rem)] max-w-md bg-transparent p-0 backdrop:bg-black/75">
      <div className="flex max-h-[calc(100dvh-2rem)] flex-col overflow-hidden rounded-2xl bg-[#171514]">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/comunicados/feliz-natal-2026.webp" alt={ALT} width="1080" height="1350" loading="lazy" className="block h-auto max-h-[72dvh] min-h-0 w-full object-contain" />
        <div className="p-5 pt-4"><button type="button" onClick={close} className="min-h-12 w-full rounded-xl bg-[#ed7009] px-4 text-base font-black text-[#171514] hover:bg-[#ff8a2b]">Fechar</button></div>
      </div>
    </dialog>
  );
}
