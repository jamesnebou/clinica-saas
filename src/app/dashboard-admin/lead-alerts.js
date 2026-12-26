"use client";

import { BellRing, LoaderCircle } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { InstallApp } from "@/components/app-shell/install-app";
import { PUSH_STATUS, currentSubscription, pushBlocker, subscribeDevice } from "@/components/app-shell/push-device";
import { pushStatusAction, removePushAction, saveAlertEmailAction, savePushAction, testAlertAction } from "./alert-actions";
import { ghostButton, inputClass, primaryButton } from "./growth-ui";

async function detect(publicKey) {
  const blocker = pushBlocker(publicKey);
  if (blocker) return blocker;
  const subscription = await currentSubscription();
  return subscription && (await pushStatusAction(subscription.endpoint)).ok ? "on" : "off";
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
    // A inscrição do navegador fica: ela pode servir também aos avisos de um negócio.
    const subscription = await currentSubscription();
    if (subscription) await removePushAction(subscription.endpoint);
    setStatus("off");
    return null;
  });

  const spinner = (name) => (busy === name ? <LoaderCircle size={16} className="animate-spin" aria-hidden="true" /> : null);

  return (
    <details open={status === "off" || status === "apple" || status === "denied" || undefined} className="rounded-2xl border border-neutral-200 bg-white">
      <summary className="flex min-h-14 cursor-pointer list-none items-center gap-3 px-4 py-3">
        <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${status === "on" ? "bg-emerald-100 text-emerald-800" : "bg-orange-100 text-[#a94a07]"}`}><BellRing size={18} aria-hidden="true" /></span>
        <span className="min-w-0"><strong className="block text-sm">Avisos de novos contatos</strong><span className="block text-sm text-neutral-600">{PUSH_STATUS[status]}</span></span>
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
