"use client";

import { MessageCircle, Sparkles } from "lucide-react";
import Link from "next/link";
import { trackMarketingEvent } from "@/components/marketing/conversion-tracker";

export function DemoConversionCta() {
  return (
    <div className="fixed bottom-3 left-3 z-40 sm:left-auto max-w-[calc(100vw-2rem)] rounded-full border border-white/10 bg-[#111315]/95 p-1.5 sm:rounded-2xl sm:p-3 text-white shadow-[0_24px_80px_rgba(0,0,0,0.42)] backdrop-blur-xl sm:bottom-6 sm:right-6">
      <p className="hidden px-2 pb-2 text-xs font-semibold text-white/58 sm:block">Gostou do que viu? Leve essa operação para sua clínica.</p>
      <div className="flex gap-2">
        <Link href="/auth/leave-demo?next=%2Fcadastro" prefetch={false} onClick={() => trackMarketingEvent("signup_click", { location: "demo_dashboard" })} className="inline-flex h-10 items-center gap-1.5 rounded-full bg-orange-400 px-3 sm:gap-2 sm:px-4 text-xs font-black text-[#1c1c1c]"><Sparkles size={15} /> <span className="sm:hidden">Criar clínica</span><span className="hidden sm:inline">Criar minha clínica</span></Link>
        <a href="https://wa.me/5577988656394?text=Ol%C3%A1%2C%20testei%20a%20demo%20da%20NexaWi%20Cl%C3%ADnicas%20e%20quero%20saber%20mais." target="_blank" rel="noreferrer" onClick={() => trackMarketingEvent("demo_cta_click", { destination: "whatsapp" })} className="flex h-10 w-10 items-center justify-center rounded-full border border-white/12 text-white/75 hover:bg-white/10" aria-label="Falar no WhatsApp"><MessageCircle size={17} /></a>
      </div>
    </div>
  );
}
