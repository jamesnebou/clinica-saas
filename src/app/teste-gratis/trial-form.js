"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ArrowRight, LoaderCircle, MessageCircle } from "lucide-react";
import { createMarketingEventId, getMarketingAttribution, getMarketingSessionId } from "@/lib/tracking/client-attribution";
import { trackMarketingEvent, trackMetaStandardEvent } from "@/components/marketing/conversion-tracker";
import { fireGoogleAdsConversion, setGoogleEnhancedUserData } from "@/lib/tracking/google-client";
import { buildMarketingLeadPayload } from "@/lib/tracking/marketing-lead.mjs";
import { marketingSignupHref, marketingWhatsAppHref } from "@/lib/marketing/commercial-links.mjs";
import { PublicFormGuard } from "@/components/public-site/public-form-guard";
import { useAudience } from "./audience";

const field = "mt-1.5 h-12 w-full rounded-lg border border-neutral-400 bg-white px-3.5 text-base font-normal text-neutral-950 outline-none placeholder:text-neutral-500 focus:border-[#c4570a] focus:ring-2 focus:ring-[#ed7009]/30";

export function TrialForm() {
  const audience = useAudience();
  const [state, setState] = useState({ status: "idle" });
  const started = useRef(false);
  const doneRef = useRef(null);

  useEffect(() => { if (state.status === "success") doneRef.current?.focus(); }, [state.status]);

  function trackStart() {
    if (started.current) return;
    started.current = true;
    trackMarketingEvent("lead_form_start", { segment: audience.id, location: "teste_gratis" });
  }

  async function submit(event) {
    event.preventDefault();
    const payload = Object.fromEntries(new FormData(event.currentTarget).entries());
    if (String(payload.whatsapp || "").replace(/\D/g, "").length < 10) { setState({ status: "error", message: "Confira o WhatsApp com DDD." }); return; }
    setState({ status: "loading" });
    const eventId = createMarketingEventId("lead");
    try {
      const response = await fetch("/api/public/marketing-leads", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(buildMarketingLeadPayload({ formPayload: payload, attribution: getMarketingAttribution(), plan: "nao_sei", sessionId: getMarketingSessionId(), metaEventId: eventId, segment: audience.id })),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error);
      try { window.sessionStorage.setItem("nexawi_signup_prefill", JSON.stringify({ name: payload.name, phone: payload.whatsapp })); } catch {}
      trackMetaStandardEvent("Lead", { segment: audience.id }, data.event_id || eventId);
      const names = String(payload.name).trim().split(/\s+/);
      setGoogleEnhancedUserData({ phone: payload.whatsapp, firstName: names[0], lastName: names.slice(1).join(" ") });
      fireGoogleAdsConversion("lead_submit", { value: 1, currency: "BRL", transaction_id: data.lead_id });
      setState({ status: "success", name: names[0] });
    } catch (error) {
      setState({ status: "error", message: error.message || "Não foi possível enviar agora. Tente de novo." });
    }
  }

  if (state.status === "success") {
    return (
      <div ref={doneRef} tabIndex={-1} className="outline-none">
        <h2 className="text-2xl font-black">Pronto, {state.name}.</h2>
        <p className="mt-2 text-base leading-7 text-neutral-700">Falta só criar o seu acesso. São cerca de 2 minutos: você cria uma senha e confirma o seu e-mail.</p>
        <Link href={marketingSignupHref("growth", audience.id)} onClick={() => trackMarketingEvent("signup_click", { location: "teste_gratis_obrigado", segment: audience.id })} className="mt-5 flex min-h-13 w-full items-center justify-center gap-2 rounded-lg bg-[#c4570a] px-5 text-base font-bold text-white hover:bg-[#a94a07]">Criar meu acesso <ArrowRight size={18} aria-hidden="true" /></Link>
        <a href={marketingWhatsAppHref("teste")} target="_blank" rel="noopener noreferrer" onClick={() => trackMarketingEvent("whatsapp_click", { location: "teste_gratis_obrigado" })} className="mt-3 flex min-h-13 w-full items-center justify-center gap-2 rounded-lg border border-neutral-400 px-5 text-base font-bold"><MessageCircle size={18} aria-hidden="true" />Prefiro ajuda no WhatsApp</a>
      </div>
    );
  }

  return (
    <form onSubmit={submit} onFocus={trackStart}>
      <h2 className="text-xl font-black">Comece seu teste de 14 dias</h2>
      <PublicFormGuard />
      <div className="mt-4 space-y-3.5">
        <label className="block text-sm font-bold">Seu nome<input name="name" required minLength={2} maxLength={100} autoComplete="name" className={field} /></label>
        <label className="block text-sm font-bold">WhatsApp com DDD<input name="whatsapp" type="tel" required inputMode="tel" autoComplete="tel-national" maxLength={20} placeholder="(00) 00000-0000" className={field} /></label>
        <label className="block text-sm font-bold">Quantas pessoas atendem no seu {audience.place}?
          <select name="professionals_count" defaultValue="1" className={field}><option value="1">Só eu</option><option value="2">2 a 4 pessoas</option><option value="5">5 a 10 pessoas</option><option value="11">Mais de 10</option></select>
        </label>
        <label className="flex items-start gap-3 text-sm leading-5 text-neutral-700"><input type="checkbox" name="contact_consent" required className="mt-0.5 h-5 w-5 shrink-0 accent-[#c4570a]" /><span>Aceito que a NexaWi fale comigo sobre o teste. <Link href="/privacidade" target="_blank" className="font-bold underline">Privacidade</Link></span></label>
      </div>
      {state.status === "error" ? <p role="alert" className="mt-3 rounded-lg bg-red-50 px-3 py-2 text-sm font-semibold text-red-800">{state.message}</p> : null}
      <button disabled={state.status === "loading"} className="mt-4 flex min-h-13 w-full items-center justify-center gap-2 rounded-lg bg-[#c4570a] px-5 text-base font-bold text-white transition hover:bg-[#a94a07] disabled:opacity-60">{state.status === "loading" ? <><LoaderCircle size={18} className="animate-spin" aria-hidden="true" />Enviando</> : "Quero testar grátis"}</button>
      <p className="mt-2.5 text-center text-sm text-neutral-600">Sem cartão. Nada é cobrado no teste.</p>
    </form>
  );
}

// No celular, o botão some enquanto o formulário está na tela.
export function StickyTrialButton() {
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    const target = document.getElementById("comecar");
    if (!target) return undefined;
    const observer = new IntersectionObserver(([entry]) => setVisible(!entry.isIntersecting));
    observer.observe(target);
    return () => observer.disconnect();
  }, []);
  if (!visible) return null;
  return (
    <div className="hide-while-consent fixed inset-x-0 bottom-0 z-40 border-t border-neutral-200 bg-white p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] lg:hidden">
      <a href="#comecar" onClick={() => trackMarketingEvent("cta_click", { location: "teste_gratis_fixo" })} className="flex min-h-12 items-center justify-center rounded-lg bg-[#c4570a] text-base font-bold text-white">Testar 14 dias grátis</a>
    </div>
  );
}

export function TrackedDetails({ question, children }) {
  return <details className="group border-b border-neutral-300" onToggle={(event) => { if (event.currentTarget.open) trackMarketingEvent("faq_open", { question }); }}><summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-4 py-3 text-lg font-bold">{question}<span aria-hidden="true" className="text-2xl font-normal text-[#c4570a] group-open:rotate-45">+</span></summary><div className="pb-5 pr-8 text-base leading-7 text-neutral-700">{children}</div></details>;
}
