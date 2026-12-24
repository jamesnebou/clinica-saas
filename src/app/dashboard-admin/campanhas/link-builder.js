"use client";

import { useState } from "react";
import { Check, Copy } from "lucide-react";
import { buildCampaignUrl } from "@/lib/admin/growth-core.mjs";

const field = "mt-1 h-11 w-full min-w-0 rounded-xl border border-neutral-200 bg-white px-3 text-sm";

export function LinkBuilder({ pages }) {
  const [values, setValues] = useState({ base: pages[0].url, channel: "instagram", campaign: "", ad: "" });
  const [copied, setCopied] = useState(false);
  const url = buildCampaignUrl(values);
  const set = (key) => (event) => { setCopied(false); setValues((current) => ({ ...current, [key]: event.target.value })); };
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <label className="text-sm font-semibold">Página<select value={values.base} onChange={set("base")} className={field}>{pages.map((page) => <option key={page.url} value={page.url}>{page.label}</option>)}</select></label>
      <label className="text-sm font-semibold">Onde vai anunciar<select value={values.channel} onChange={set("channel")} className={field}><option value="instagram">Instagram</option><option value="facebook">Facebook</option><option value="google">Google</option><option value="whatsapp">WhatsApp</option></select></label>
      <label className="text-sm font-semibold">Nome da campanha<input value={values.campaign} onChange={set("campaign")} placeholder="Ex.: estética teste 14 dias" className={field} /></label>
      <label className="text-sm font-semibold">Nome do anúncio<input value={values.ad} onChange={set("ad")} placeholder="Ex.: vídeo 1" className={field} /></label>
      <div className="sm:col-span-2">
        <p className="break-all rounded-xl bg-neutral-100 p-3 font-mono text-xs leading-5">{url}</p>
        <button type="button" onClick={() => navigator.clipboard.writeText(url).then(() => setCopied(true)).catch(() => {})} className="mt-2 inline-flex min-h-11 items-center gap-2 rounded-xl bg-[#1c1c1c] px-4 text-sm font-bold text-white">{copied ? <Check size={16} /> : <Copy size={16} />}<span aria-live="polite">{copied ? "Link copiado" : "Copiar link"}</span></button>
      </div>
    </div>
  );
}
