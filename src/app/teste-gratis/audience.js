"use client";

import { createContext, useContext, useState } from "react";
import { trackMarketingEvent } from "@/components/marketing/conversion-tracker";
import { resolveAudience, TRIAL_AUDIENCES } from "@/lib/marketing/trial-audiences.mjs";

const AudienceContext = createContext(null);

// Com "options", a página usa a própria lista de públicos; sem ela, a do teste grátis.
export function AudienceProvider({ initial, options, children }) {
  const [id, setId] = useState(initial);
  return <AudienceContext.Provider value={{ audience: options ? options.find((item) => item.id === id) || options[0] : resolveAudience(id), setId }}>{children}</AudienceContext.Provider>;
}

export function useAudience() {
  return useContext(AudienceContext).audience;
}

export function useAudienceChoice() {
  return useContext(AudienceContext);
}

export function AudienceHeadline(props) {
  return <h1 {...props}>{useAudience().headline}</h1>;
}

export function AudiencePicker() {
  const { audience, setId } = useContext(AudienceContext);
  function choose(id) {
    setId(id);
    trackMarketingEvent("cta_click", { location: "teste_gratis_publico", segment: id });
  }
  return (
    <div role="group" aria-label="Com o que você trabalha?" className="mb-6 lg:mb-8">
      <p className="mb-2 text-sm font-bold" aria-hidden="true">Com o que você trabalha?</p>
      <div className="flex flex-wrap gap-2">
        {TRIAL_AUDIENCES.map((item) => (
          <button key={item.id} type="button" aria-pressed={audience.id === item.id} onClick={() => choose(item.id)} className="min-h-11 rounded-full border border-white/35 px-4 text-sm font-bold text-white transition hover:border-white aria-pressed:border-white aria-pressed:bg-white aria-pressed:text-neutral-950">{item.label}</button>
        ))}
      </div>
    </div>
  );
}
