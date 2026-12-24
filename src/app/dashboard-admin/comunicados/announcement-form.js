"use client";

import { useEffect, useRef, useState } from "react";
import { ActionButton } from "@/components/app-shell/form-buttons";
import { PopupCard } from "@/components/app-shell/system-announcement-popup";

const MAX_WIDTH = 1080;
const field = "mt-1 w-full rounded-md border border-neutral-300 bg-white px-3 text-base font-normal";

// Reduz a imagem no próprio aparelho: o envio fica leve e a cliente abre rápido no celular.
async function shrink(file) {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, MAX_WIDTH / bitmap.width);
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  const context = canvas.getContext("2d");
  context.fillStyle = "#fff";
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  const blob = await new Promise((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.88));
  return new File([blob], "comunicado.jpg", { type: "image/jpeg" });
}

export function AnnouncementForm({ action, today, defaultUntil }) {
  const [kind, setKind] = useState("popup");
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [preview, setPreview] = useState("");
  const [problem, setProblem] = useState("");
  const input = useRef(null);
  const popup = kind === "popup";

  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview); }, [preview]);

  async function chooseImage(event) {
    const file = event.target.files?.[0];
    setProblem("");
    setPreview("");
    if (!file) return;
    try {
      const small = await shrink(file);
      const transfer = new DataTransfer();
      transfer.items.add(small);
      input.current.files = transfer.files;
      setPreview(URL.createObjectURL(small));
    } catch {
      input.current.value = "";
      setProblem("Não consegui abrir esta imagem. Use JPG, PNG ou WebP.");
    }
  }

  return (
    <form action={action} className="space-y-4">
      <h2 className="text-lg font-semibold">Novo comunicado</h2>
      <fieldset>
        <legend className="text-sm font-medium">Como a cliente vai ver</legend>
        <div className="mt-2 grid gap-2 sm:grid-cols-2">
          {[["popup", "Popup na tela", "Abre sozinho quando ela entra. Pode ter imagem."], ["aviso", "Faixa no topo", "Só texto. Fica no topo até ela confirmar."]].map(([value, label, hint]) => (
            <label key={value} className="flex cursor-pointer gap-3 rounded-md border border-neutral-300 bg-white p-3 has-[:checked]:border-[#aa4b06] has-[:checked]:bg-orange-50">
              <input type="radio" name="kind" value={value} checked={kind === value} onChange={() => setKind(value)} className="mt-1 accent-[#aa4b06]" />
              <span><strong className="block text-sm">{label}</strong><span className="text-sm text-neutral-600">{hint}</span></span>
            </label>
          ))}
        </div>
      </fieldset>
      {popup ? (
        <label className="block text-sm font-medium">Imagem
          <input ref={input} type="file" name="image" accept="image/jpeg,image/png,image/webp" onChange={chooseImage} className="mt-1 block w-full text-sm file:mr-3 file:min-h-11 file:rounded-md file:border-0 file:bg-neutral-900 file:px-4 file:font-semibold file:text-white" />
          <span className="mt-1 block text-sm font-normal text-neutral-600">Melhor em pé, 1080 x 1350 (o formato do feed do Instagram).</span>
        </label>
      ) : null}
      {problem ? <p role="alert" className="text-sm font-semibold text-red-700">{problem}</p> : null}
      <label className="block text-sm font-medium">Título
        <input name="title" minLength={4} maxLength={120} required value={title} onChange={(event) => setTitle(event.target.value)} placeholder="Feliz Natal!" className={`${field} h-11`} />
      </label>
      <label className="block text-sm font-medium">Mensagem{popup && preview ? " (opcional)" : ""}
        <textarea name="body" minLength={popup && preview ? undefined : 10} maxLength={3000} required={!(popup && preview)} rows={6} value={body} onChange={(event) => setBody(event.target.value)} className={`${field} py-2 leading-6`} />
      </label>
      {popup ? (
        <label className="block text-sm font-medium">Mostrar até
          <input key="until" type="date" name="until" required min={today} defaultValue={defaultUntil} className={`${field} h-11`} />
          <span className="mt-1 block text-sm font-normal text-neutral-600">Depois desse dia, ninguém mais recebe.</span>
        </label>
      ) : null}
      <ActionButton className="min-h-11 rounded-md bg-neutral-900 px-4 text-sm font-semibold text-white">Salvar rascunho</ActionButton>
      <p className="text-sm text-neutral-600">O rascunho não aparece para ninguém até você publicar.</p>
      {popup && (preview || title || body) ? (
        <div>
          <p className="mb-2 text-sm font-medium">Como a cliente vai ver</p>
          <div className="max-w-sm"><PopupCard title={title || "Título"} body={body} imageUrl={preview || null}><span className="flex min-h-12 items-center justify-center rounded-xl bg-[#ed7009] text-base font-black text-[#171514]">Entendi</span></PopupCard></div>
        </div>
      ) : null}
    </form>
  );
}
