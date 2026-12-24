"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { confirmSystemAnnouncementAction } from "@/app/dashboard/announcement-actions";

export function PopupCard({ title, body, imageUrl, titleId, children }) {
  return (
    <div className="flex max-h-[calc(100dvh-2rem)] flex-col overflow-hidden rounded-2xl bg-[#171514] text-[#fff]">
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {imageUrl ? <img src={imageUrl} alt={body ? "" : title} className="block max-h-[66dvh] w-full object-contain" /> : null}
        {/* Imagem sem mensagem já traz o texto nela: o título fica só para o leitor de tela. */}
        <div className={imageUrl && !body ? "sr-only" : "px-5 pb-1 pt-5"}>
          <h2 id={titleId} className="!text-[#fff] break-words text-xl font-black leading-tight">{title}</h2>
          {body ? <p className="mt-3 whitespace-pre-wrap break-words text-[15px] leading-6 !text-[#e4dfda]">{body}</p> : null}
        </div>
      </div>
      <div className="p-5 pt-4">{children}</div>
    </div>
  );
}

// Abre sozinho e só sai quando a pessoa toca no botão. Depois disso, não volta para ela.
export function SystemAnnouncementPopup({ announcements }) {
  const [pending, setPending] = useState(announcements);
  const [error, setError] = useState(false);
  const [saving, startTransition] = useTransition();
  const dialog = useRef(null);
  const router = useRouter();
  const current = pending[0];

  useEffect(() => {
    if (current && !dialog.current?.open) dialog.current?.showModal();
  }, [current]);

  if (!current) return null;

  const next = () => { setError(false); setPending((items) => items.slice(1)); };

  function confirm() {
    startTransition(async () => {
      setError(false);
      try {
        const result = await confirmSystemAnnouncementAction(current.id);
        if (!result?.ok) throw new Error("confirmation_failed");
        next();
        router.refresh();
      } catch {
        setError(true);
      }
    });
  }

  return (
    <dialog
      ref={dialog}
      aria-labelledby="system-popup-title"
      onCancel={(event) => event.preventDefault()}
      onClose={() => dialog.current?.showModal()}
      className="m-auto w-[calc(100%-2rem)] max-w-md bg-transparent p-0 backdrop:bg-black/75"
    >
      <PopupCard key={current.id} titleId="system-popup-title" title={current.title} body={current.body} imageUrl={current.image_url}>
        {error ? <p role="alert" className="mb-3 text-sm text-[#ffb4a8]">Não foi possível registrar agora. Tente de novo ou feche e continue usando o sistema.</p> : null}
        <button type="button" disabled={saving} onClick={confirm} className="min-h-12 w-full rounded-xl bg-[#ed7009] px-4 text-base font-black text-[#171514] hover:bg-[#ff8a2b] disabled:opacity-60">{saving ? "Um instante..." : "Entendi"}</button>
        {error ? <button type="button" onClick={next} className="mt-2 min-h-11 w-full text-sm font-bold text-[#fff] underline">Fechar por agora</button> : null}
      </PopupCard>
    </dialog>
  );
}
