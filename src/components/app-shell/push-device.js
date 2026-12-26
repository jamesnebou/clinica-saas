"use client";

import { useEffect, useRef } from "react";
import { isAppleMobile, isInstalled } from "./install-app";

export const PUSH_STATUS = {
  checking: "Verificando este aparelho.",
  off: "Este aparelho ainda não recebe avisos.",
  on: "Este aparelho recebe os avisos.",
  denied: "Os avisos estão bloqueados neste navegador. Libere em Configurações do site, Notificações.",
  apple: "No iPhone e no iPad, instale o app primeiro e abra por ele para ligar os avisos.",
  unsupported: "Este navegador não recebe avisos. Use o Chrome no Android ou no computador.",
};

const keyBytes = (key) => Uint8Array.from(atob(key.replace(/-/g, "+").replace(/_/g, "/").padEnd(Math.ceil(key.length / 4) * 4, "=")), (char) => char.charCodeAt(0));
const sameKey = (buffer, bytes) => !buffer || (buffer.byteLength === bytes.length && new Uint8Array(buffer).every((value, index) => value === bytes[index]));

export async function subscribeDevice(publicKey) {
  const registration = await navigator.serviceWorker.register("/sw.js");
  await navigator.serviceWorker.ready;
  const applicationServerKey = keyBytes(publicKey);
  const current = await registration.pushManager.getSubscription();
  if (current && sameKey(current.options?.applicationServerKey, applicationServerKey)) return current;
  if (current) await current.unsubscribe();
  return registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey });
}

const hasPush = () => "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;

export async function currentSubscription() {
  if (!hasPush()) return null;
  const registration = await navigator.serviceWorker.getRegistration("/");
  return (await registration?.pushManager.getSubscription()) || null;
}

// O que impede este aparelho de receber, ou null quando dá para seguir.
export function pushBlocker(publicKey) {
  if (!publicKey) return "unsupported";
  if (!hasPush()) return isAppleMobile() && !isInstalled() ? "apple" : "unsupported";
  if (Notification.permission === "denied") return "denied";
  return Notification.permission === "granted" ? null : "off";
}

// Vai junto com o botão Sair, para o aparelho parar de receber quando a pessoa sai.
export function PushDeviceField() {
  const field = useRef(null);
  useEffect(() => {
    const fill = () => currentSubscription().then((item) => { if (field.current) field.current.value = item?.endpoint || ""; }).catch(() => {});
    fill();
    window.addEventListener("nexawi:push", fill);
    return () => window.removeEventListener("nexawi:push", fill);
  }, []);
  return <input ref={field} type="hidden" name="push_endpoint" defaultValue="" />;
}
