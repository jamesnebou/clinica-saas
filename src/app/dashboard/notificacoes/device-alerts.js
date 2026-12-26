"use client";

import { BellRing, LoaderCircle } from "lucide-react";
import { useEffect, useState } from "react";
import { InstallApp } from "@/components/app-shell/install-app";
import { PUSH_STATUS, currentSubscription, pushBlocker, subscribeDevice } from "@/components/app-shell/push-device";
import { clinicPushStatusAction, removeClinicPushAction, saveClinicPushAction, testClinicPushAction } from "./push-actions";

const quiet = "inline-flex min-h-11 items-center justify-center gap-2 rounded-lg border border-neutral-200 bg-white px-4 text-sm font-semibold text-neutral-800 disabled:opacity-60";
const strong = "inline-flex min-h-11 items-center justify-center gap-2 rounded-lg bg-neutral-950 px-4 text-sm font-bold text-white disabled:opacity-60";

async function detect(publicKey) {
  const blocker = pushBlocker(publicKey);
  if (blocker) return blocker;
  const subscription = await currentSubscription();
  return subscription && (await clinicPushStatusAction(subscription.endpoint)).ok ? "on" : "off";
}

export function DeviceAlerts({ publicKey }) {
  const [status, setStatus] = useState("checking");
  const [busy, setBusy] = useState("");
  const [message, setMessage] = useState(null);

  useEffect(() => {
    let active = true;
    detect(publicKey).catch(() => "off").then((value) => { if (active) setStatus(value); });
    return () => { active = false; };
  }, [publicKey]);

  async function run(name, task) {
    setBusy(name); setMessage(null);
    try { setMessage(await task()); } catch { setMessage({ ok: false, message: "Não deu certo agora. Tente de novo." }); }
    setBusy("");
  }

  const turnOn = () => run("push", async () => {
    const permission = await Notification.requestPermission();
    if (permission !== "granted") { setStatus(permission === "denied" ? "denied" : "off"); return null; }
    const saved = await saveClinicPushAction((await subscribeDevice(publicKey)).toJSON());
    if (saved.ok) { setStatus("on"); window.dispatchEvent(new Event("nexawi:push")); }
    return saved;
  });

  const turnOff = () => run("push", async () => {
    const subscription = await currentSubscription();
    const removed = subscription ? await removeClinicPushAction(subscription.endpoint) : { ok: true };
    if (removed.ok) setStatus("off");
    return removed;
  });

  const spinner = (name) => (busy === name ? <LoaderCircle size={16} className="animate-spin" aria-hidden="true" /> : null);

  return (
    <section aria-labelledby="avisos-aparelho" className="mt-6 flex flex-col gap-4 rounded-lg border border-neutral-200 bg-white p-5 shadow-sm lg:flex-row lg:items-center lg:justify-between">
      <div className="flex min-w-0 items-start gap-3">
        <span className={`inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-lg ${status === "on" ? "bg-emerald-50 text-emerald-700" : "bg-neutral-100 text-[var(--clinic-primary)]"}`}><BellRing size={19} aria-hidden="true" /></span>
        <div className="min-w-0">
          <h2 id="avisos-aparelho" className="font-semibold">Avisar quando marcarem pelo site</h2>
          <p className="mt-1 text-sm leading-6 text-neutral-600">{busy === "push" && status === "off" ? "Ligando. Na primeira vez pode levar até um minuto." : PUSH_STATUS[status]}</p>
          <p role="status" className={`mt-1 text-sm font-semibold empty:hidden ${message?.ok ? "text-emerald-800" : "text-red-700"}`}>{message?.message}</p>
        </div>
      </div>
      <div className="flex shrink-0 flex-wrap gap-2">
        {status === "off" ? <button type="button" disabled={Boolean(busy)} onClick={turnOn} className={strong}>{spinner("push")}Receber avisos neste aparelho</button> : null}
        {status === "on" ? <button type="button" disabled={Boolean(busy)} onClick={() => run("test", testClinicPushAction)} className={quiet}>{spinner("test")}Enviar um teste</button> : null}
        <InstallApp className={quiet} />
        {status === "on" ? <button type="button" disabled={Boolean(busy)} onClick={turnOff} className={quiet}>{spinner("push")}Desligar</button> : null}
      </div>
    </section>
  );
}
