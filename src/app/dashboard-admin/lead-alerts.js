"use client";

import { BellRing, LoaderCircle } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { InstallApp, isAppleMobile, isInstalled } from "@/components/app-shell/install-app";
import { removePushAction, saveAlertEmailAction, savePushAction, testAlertAction } from "./alert-actions";
import { ghostButton, inputClass, primaryButton } from "./growth-ui";

const STATUS = {
  checking: "Verificando este aparelho.",
  off: "Este aparelho ainda não recebe avisos.",
  on: "Este aparelho recebe os avisos.",
  denied: "Os avisos estão bloqueados neste navegador. Libere em Configurações do site, Notificações.",
  apple: "No iPhone e no iPad, instale o app primeiro e abra por ele para ligar os avisos.",
  unsupported: "Este navegador não recebe avisos. Use o Chrome no Android ou no computador.",
};

const keyBytes = (key) => Uint8Array.from(atob(key.replace(/-/g, "+").replace(/_/g, "/").padEnd(Math.ceil(key.length / 4) * 4, "=")), (char) => char.charCodeAt(0));
const sameKey = (buffer, bytes) => !buffer || (buffer.byteLength === bytes.length && new Uint8Array(buffer).every((value, index) => value === bytes[index]));

async function subscribeDevice(publicKey) {
  const registration = await navigator.serviceWorker.register("/sw.js");
  await navigator.serviceWorker.ready;
  const applicationServerKey = keyBytes(publicKey);
  const current = await registration.pushManager.getSubscription();
  if (current && sameKey(current.options?.applicationServerKey, applicationServerKey)) return current;
  if (current) await current.unsubscribe();
  return registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey });
}

async function detect(publicKey) {
  if (!publicKey) return "unsupported";
  if (!("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window)) return isAppleMobile() && !isInstalled() ? "apple" : "unsupported";
  if (Notification.permission === "denied") return "denied";
  if (Notification.permission !== "granted") return "off";
  const registration = await navigator.serviceWorker.getRegistration("/");
  if (!(await registration?.pushManager.getSubscription())) return "off";
  // Confirma o cadastro a cada visita, para o aparelho não sair da lista em silêncio.
  const saved = await savePushAction((await subscribeDevice(publicKey)).toJSON());
  return saved.ok ? "on" : "off";
}

export function LeadAlerts({ publicKey, email }) {
  const [status, setStatus] = useState("checking");
  const [busy, setBusy] = useState("");
  const [message, setMessage] = useState(null);

  useEffect(() => {
    let active = true;
    detect(publicKey).catch(() => "off").then((value) => { if (active) setStatus(value); });
    return () => { active = false; };
  }, [publicKey]);

  const run = useCallback(async (name, task) => {
    setBusy(name); setMessage(null);
    try { setMessage(await task()); } catch { setMessage({ ok: false, message: "Não deu certo agora. Tente de novo." }); }
    setBusy("");
  }, []);

  const turnOn = () => run("push", async () => {
    const permission = await Notification.requestPermission();
    if (permission !== "granted") { setStatus(permission === "denied" ? "denied" : "off"); return null; }
    const saved = await savePushAction((await subscribeDevice(publicKey)).toJSON());
    if (saved.ok) setStatus("on");
    return saved.ok ? { ok: true, message: "Pronto. Agora envie um teste." } : saved;
  });

  const turnOff = () => run("push", async () => {
    const registration = await navigator.serviceWorker.getRegistration("/");
    const subscription = await registration?.pushManager.getSubscription();
    if (subscription) { await removePushAction(subscription.endpoint); await subscription.unsubscribe(); }
    setStatus("off");
    return null;
  });

  const spinner = (name) => (busy === name ? <LoaderCircle size={16} className="animate-spin" aria-hidden="true" /> : null);

  return (
    <details open={status === "off" || status === "apple" || status === "denied" || undefined} className="rounded-2xl border border-neutral-200 bg-white">
      <summary className="flex min-h-14 cursor-pointer list-none items-center gap-3 px-4 py-3">
        <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${status === "on" ? "bg-emerald-100 text-emerald-800" : "bg-orange-100 text-[#a94a07]"}`}><BellRing size={18} aria-hidden="true" /></span>
        <span className="min-w-0"><strong className="block text-sm">Avisos de novos contatos</strong><span className="block text-sm text-neutral-600">{STATUS[status]}</span></span>
      </summary>
      <div className="grid gap-4 border-t border-neutral-200 p-4">
        <div className="flex flex-wrap gap-2">
          {status === "off" ? <button type="button" disabled={Boolean(busy)} onClick={turnOn} className={primaryButton}>{spinner("push")}Receber avisos neste aparelho</button> : null}
          <button type="button" disabled={Boolean(busy)} onClick={() => run("test", testAlertAction)} className={ghostButton}>{spinner("test")}Enviar um teste</button>
          <InstallApp className={ghostButton} />
          {status === "on" ? <button type="button" disabled={Boolean(busy)} onClick={turnOff} className={ghostButton}>Desligar neste aparelho</button> : null}
        </div>
        <form action={(data) => run("email", () => saveAlertEmailAction(data.get("email")))} className="grid max-w-xl grid-cols-[minmax(0,1fr)_auto] items-end gap-2">
          <label className="text-sm font-semibold">E-mail que também recebe<input key={email} name="email" type="email" required defaultValue={email} autoComplete="email" className={`${inputClass} mt-1`} /></label>
          <button disabled={Boolean(busy)} className={ghostButton}>{spinner("email")}Salvar</button>
        </form>
        <p role="status" className={`text-sm font-semibold empty:hidden ${message?.ok ? "text-emerald-800" : "text-red-800"}`}>{message?.message}</p>
      </div>
    </details>
  );
}
