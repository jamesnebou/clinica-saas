"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { BellRing, ChevronRight, X } from "lucide-react";
import { confirmSystemAnnouncementAction } from "@/app/dashboard/announcement-actions";

export function SystemAnnouncementBanner({ announcements, hasClinicSwitcher = false }) {
  const [pending, setPending] = useState(announcements);
  const [open, setOpen] = useState(false);
  const [error, setError] = useState(false);
  const [saving, startTransition] = useTransition();
  const closeButton = useRef(null);
  const router = useRouter();
  const current = pending[0];

  useEffect(() => {
    if (!open) return;
    closeButton.current?.focus();
    function onKeyDown(event) {
      if (event.key === "Escape") setOpen(false);
      if (event.key === "Tab") {
        const dialog = closeButton.current?.closest('[role="dialog"]');
        const controls = dialog?.querySelectorAll("button:not(:disabled)");
        if (!controls?.length) return;
        const first = controls[0];
        const last = controls[controls.length - 1];
        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault();
          last.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first.focus();
        }
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open]);

  if (!current) return null;

  function confirmRead() {
    startTransition(async () => {
      setError(false);
      try {
        const result = await confirmSystemAnnouncementAction(current.id);
        if (!result?.ok) throw new Error("confirmation_failed");
        setPending((items) => items.filter((item) => item.id !== current.id));
        setOpen(false);
        router.refresh();
      } catch {
        setError(true);
      }
    });
  }

  return (
    <>
      <div className={`sticky z-30 border-b border-amber-300 bg-amber-50 px-4 py-2 text-amber-950 shadow-[0_2px_8px_rgba(0,0,0,0.06)] md:top-0 md:pr-44 ${hasClinicSwitcher ? "top-[122px]" : "top-[65px]"}`} role="status">
        <div className="mx-auto flex max-w-[1480px] items-center gap-3">
          <BellRing size={18} className="shrink-0 text-amber-800" aria-hidden="true" />
          <button type="button" onClick={() => setOpen(true)} className="flex min-h-10 min-w-0 flex-1 flex-wrap items-center justify-between gap-x-3 gap-y-1 text-left text-sm font-semibold hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-800">
            <span className="min-w-0 flex-1 basis-40"><span className="block break-words">{current.title}</span>{pending.length > 1 ? <span className="block text-xs font-normal">Mais {pending.length - 1} comunicado(s) aguardando leitura</span> : null}</span>
            <span className="inline-flex shrink-0 items-center gap-1 text-xs">Ler aviso <ChevronRight size={15} /></span>
          </button>
        </div>
      </div>

      {open ? (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/60 p-4" onMouseDown={(event) => { if (event.target === event.currentTarget) setOpen(false); }}>
          <div role="dialog" aria-modal="true" aria-labelledby="system-announcement-title" aria-describedby="system-announcement-body" className="max-h-[calc(100dvh-2rem)] w-full max-w-lg overflow-y-auto rounded-md bg-white p-5 shadow-2xl sm:p-6">
            <div className="flex items-start justify-between gap-3">
              <div><p className="text-xs font-bold uppercase text-amber-800">Comunicado NexaWi</p><h2 id="system-announcement-title" className="mt-2 text-xl font-semibold leading-7 text-neutral-950">{current.title}</h2></div>
              <button ref={closeButton} type="button" onClick={() => setOpen(false)} aria-label="Fechar comunicado" title="Fechar comunicado" className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-md border border-neutral-200 text-neutral-600 hover:bg-neutral-50"><X size={18} /></button>
            </div>
            <p id="system-announcement-body" className="mt-5 max-h-[50vh] overflow-y-auto whitespace-pre-wrap text-sm leading-6 text-neutral-700">{current.body}</p>
            {error ? <p role="alert" className="mt-4 text-sm text-red-700">Não foi possível confirmar a leitura. Tente novamente.</p> : null}
            <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-neutral-200 pt-4">
              <p className="max-w-64 text-xs leading-5 text-neutral-500">Fechar esta janela mantém o aviso no topo até a confirmação.</p>
              <button type="button" disabled={saving} onClick={confirmRead} className="h-10 rounded-md bg-neutral-900 px-4 text-sm font-semibold text-white disabled:opacity-60">{saving ? "Confirmando..." : "Confirmar leitura"}</button>
            </div>
          </div>
        </div>
      ) : null}
    </>
  );
}
