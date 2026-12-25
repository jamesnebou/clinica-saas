"use client";

import { useEffect, useRef, useState } from "react";
import { trackMarketingEvent } from "@/components/marketing/conversion-tracker";
import { startCinema } from "./cinema";

export function CinemaMotion() {
  const mark = useRef(null);
  useEffect(() => startCinema(mark.current.closest(".cine")), []);
  return <span ref={mark} hidden />;
}

// No celular, o botão aparece depois da abertura e some enquanto o formulário está na tela.
export function CinemaSticky() {
  const [seen, setSeen] = useState({ abertura: true, comecar: false });
  useEffect(() => {
    const observer = new IntersectionObserver((entries) => setSeen((now) => ({ ...now, ...Object.fromEntries(entries.map((entry) => [entry.target.id, entry.isIntersecting])) })));
    ["abertura", "comecar"].forEach((id) => { const target = document.getElementById(id); if (target) observer.observe(target); });
    return () => observer.disconnect();
  }, []);
  if (seen.abertura || seen.comecar) return null;
  return <div className="fixo hide-while-consent"><a className="botao" href="#comecar" onClick={() => trackMarketingEvent("cta_click", { location: "teste_gratis2_fixo" })}>Testar 14 dias grátis</a></div>;
}
