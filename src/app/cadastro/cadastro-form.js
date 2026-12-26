"use client";

import Link from "next/link";
import { useActionState, useEffect, useRef, useState } from "react";
import { useFormStatus } from "react-dom";
import { MarketingAttributionHiddenFields } from "@/components/marketing/attribution-hidden-fields";
import { signUpAction } from "./actions";
import { trackMarketingEvent } from "@/components/marketing/conversion-tracker";
import { fireGoogleAdsConversion, fireGoogleAnalyticsEvent, setGoogleEnhancedUserData } from "@/lib/tracking/google-client";
import { PublicFormGuard } from "@/components/public-site/public-form-guard";

const initialState = { ok: true, message: "" };

function SubmitButton() {
  const { pending } = useFormStatus();
  return (
    <button type="submit" disabled={pending} className="h-12 w-full rounded-lg bg-neutral-950 px-5 text-sm font-bold text-white transition hover:bg-neutral-800 active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-60">
      {pending ? "Criando sua conta..." : "Começar meu teste"}
    </button>
  );
}

export default function CadastroForm({ selectedPlan }) {
  const [state, formAction] = useActionState(signUpAction, initialState);
  const completedRef = useRef(false);
  const formRef = useRef(null);
  const [showPassword, setShowPassword] = useState(false);

  // Quem acabou de preencher a página de teste não digita nome e WhatsApp de novo.
  useEffect(() => {
    try {
      const saved = JSON.parse(window.sessionStorage.getItem("nexawi_signup_prefill") || "null");
      for (const key of ["name", "phone"]) {
        const input = formRef.current?.elements?.namedItem(key);
        if (input && !input.value && typeof saved?.[key] === "string") input.value = saved[key];
      }
    } catch {}
  }, []);

  useEffect(() => {
    if (!state?.ok || !state?.requiresEmailConfirmation || completedRef.current) return;
    completedRef.current = true;
    try { window.localStorage.setItem("nexawi_signup_completed_tracked", "1"); } catch {}
    fireGoogleAnalyticsEvent("signup_completed", { method: "email", plan: selectedPlan });
    fireGoogleAdsConversion("signup_completed", { value: 1, currency: "BRL" });
  }, [selectedPlan, state]);

  function handleSubmit(event) {
    const form = new FormData(event.currentTarget);
    const nameParts = String(form.get("name") || "").trim().split(/\s+/);
    setGoogleEnhancedUserData({ email: form.get("email"), phone: form.get("phone"), firstName: nameParts[0], lastName: nameParts.slice(1).join(" ") });
    trackMarketingEvent("signup_started", { plan: selectedPlan }, { skipInternal: true });
  }

  if (state?.ok && state?.requiresEmailConfirmation) {
    return (
      <div className="mt-6 rounded-lg border border-emerald-200 bg-emerald-50 p-5 text-sm text-emerald-900">
        <p className="font-black">Confira seu e-mail</p>
        <p className="mt-2 leading-6">{state.message}</p>
        <p className="mt-2 leading-6">Não chegou em alguns minutos? Olhe o spam. Se este e-mail já tinha uma conta, é só entrar com ela.</p>
        <Link href="/login-cliente" className="mt-4 inline-flex font-bold underline">Já tenho conta, quero entrar</Link>
      </div>
    );
  }

  return (
    <form ref={formRef} action={formAction} onSubmit={handleSubmit} className="mt-6 space-y-4">
      <MarketingAttributionHiddenFields pageType="self_service_signup" includeRegistrationEvent={false} includeSession />
      <input type="hidden" name="selected_plan" value={selectedPlan} />
      <PublicFormGuard />

      <label className="block">
        <span className="text-sm font-semibold text-neutral-700">Nome completo</span>
        <input className="mt-2 h-11 w-full rounded-lg border border-neutral-200 px-3 text-sm outline-none transition focus:border-[#ed7009]" name="name" autoComplete="name" required maxLength={120} />
      </label>

      <div className="grid gap-4 sm:grid-cols-2">
        <label className="block">
          <span className="text-sm font-semibold text-neutral-700">E-mail</span>
          <input className="mt-2 h-11 w-full rounded-lg border border-neutral-200 px-3 text-sm outline-none transition focus:border-[#ed7009]" name="email" type="email" autoComplete="email" required maxLength={320} />
        </label>
        <label className="block">
          <span className="text-sm font-semibold text-neutral-700">WhatsApp</span>
          <input className="mt-2 h-11 w-full rounded-lg border border-neutral-200 px-3 text-sm outline-none transition focus:border-[#ed7009]" name="phone" type="tel" inputMode="tel" autoComplete="tel" placeholder="(77) 99999-9999" required maxLength={20} />
        </label>
      </div>

      <div>
        <label className="block">
          <span className="text-sm font-semibold text-neutral-700">Crie uma senha</span>
          <input className="mt-2 h-11 w-full rounded-lg border border-neutral-200 px-3 text-sm outline-none transition focus:border-[#ed7009]" name="password" type={showPassword ? "text" : "password"} autoComplete="new-password" minLength={8} required aria-describedby="password-help" />
        </label>
        <div className="mt-1.5 flex flex-wrap items-center justify-between gap-x-4 text-sm text-neutral-600">
          <span id="password-help">Pelo menos 8 caracteres.</span>
          <label className="inline-flex min-h-10 items-center gap-2 font-semibold"><input type="checkbox" checked={showPassword} onChange={(event) => setShowPassword(event.target.checked)} className="h-4 w-4 accent-[#ed7009]" />Mostrar senha</label>
        </div>
      </div>

      <label className="flex items-start gap-3 rounded-lg border border-neutral-200 bg-neutral-50 p-4 text-sm leading-6 text-neutral-600">
        <input className="mt-1 h-4 w-4 shrink-0 accent-[#ed7009]" type="checkbox" name="terms" required />
        <span>
          Li e aceito os <Link className="font-bold text-neutral-900 underline" href="/termos" target="_blank">Termos de Uso</Link> e a <Link className="font-bold text-neutral-900 underline" href="/privacidade" target="_blank">Política de Privacidade</Link>.
        </span>
      </label>

      {state?.message ? (
        <p className={`rounded-lg border px-3 py-2 text-sm font-semibold ${state.ok ? "border-emerald-200 bg-emerald-50 text-emerald-800" : "border-red-200 bg-red-50 text-red-700"}`}>{state.message}</p>
      ) : null}

      <SubmitButton />
    </form>
  );
}
