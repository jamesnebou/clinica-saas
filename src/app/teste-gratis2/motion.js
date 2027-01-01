"use client";

import { useEffect, useRef, useState } from "react";
import { ArrowUpRight, LoaderCircle, Pause, Play } from "lucide-react";
import { trackMarketingEvent } from "@/components/marketing/conversion-tracker";
import { startCinema } from "./cinema";

export function CinemaMotion() {
  const mark = useRef(null);
  useEffect(() => startCinema(mark.current.closest(".cine")), []);
  return <span ref={mark} hidden />;
}

// No celular, o botão aparece depois da abertura e some enquanto o formulário está na tela.
export function CinemaSticky({ page = "teste_gratis2" }) {
  const [seen, setSeen] = useState({ abertura: true, comecar: false });
  useEffect(() => {
    const observer = new IntersectionObserver((entries) => setSeen((now) => ({ ...now, ...Object.fromEntries(entries.map((entry) => [entry.target.id, entry.isIntersecting])) })));
    ["abertura", "comecar"].forEach((id) => { const target = document.getElementById(id); if (target) observer.observe(target); });
    return () => observer.disconnect();
  }, []);
  if (seen.abertura || seen.comecar) return null;
  return <div className="fixo hide-while-consent"><a className="botao" href="#comecar" onClick={() => trackMarketingEvent("cta_click", { location: `${page}_fixo` })}>Testar 14 dias grátis</a></div>;
}

// Gravação do sistema em uso. Só baixa perto da tela, toca sem som e para quando sai de vista.
export function SystemVideo({ src, poster }) {
  const video = useRef(null);
  const wanted = useRef(true);
  const [playing, setPlaying] = useState(false);
  useEffect(() => {
    const target = video.current;
    wanted.current = !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting && wanted.current) target.play().catch(() => null);
      else target.pause();
    }, { threshold: 0.15 });
    observer.observe(target);
    return () => observer.disconnect();
  }, []);
  function toggle() {
    wanted.current = video.current.paused;
    if (wanted.current) video.current.play().catch(() => null);
    else video.current.pause();
  }
  return (
    <>
      <video ref={video} src={src} poster={poster} preload="none" muted loop playsInline aria-label="Sistema em uso: um horário é marcado na agenda, depois aparecem o financeiro e os gráficos" onPlay={() => setPlaying(true)} onPause={() => setPlaying(false)} />
      <button type="button" className="note__pausa" onClick={toggle} aria-label={playing ? "Pausar a gravação" : "Ver a gravação"}>{playing ? <Pause size={18} aria-hidden="true" /> : <Play size={18} aria-hidden="true" />}</button>
    </>
  );
}

// A demonstração é preparada na hora e leva alguns segundos: o botão avisa que está abrindo.
export function DemoButton({ place, page = "teste_gratis2" }) {
  const [opening, setOpening] = useState(false);
  useEffect(() => {
    const reset = () => setOpening(false);
    window.addEventListener("pageshow", reset);
    return () => window.removeEventListener("pageshow", reset);
  }, []);
  function open(event) {
    if (opening) { event.preventDefault(); return; }
    trackMarketingEvent("demo_click", { location: `${page}_${place}` });
    if (!event.ctrlKey && !event.metaKey && !event.shiftKey) setOpening(true);
  }
  return (
    <a href="/demo" rel="nofollow" onClick={open} aria-busy={opening} className="botao-demo">
      <span aria-live="polite">{opening ? "Abrindo, leva alguns segundos" : "Abrir demonstração grátis"}</span>
      {opening ? <LoaderCircle size={18} className="animate-spin" aria-hidden="true" /> : <ArrowUpRight size={18} aria-hidden="true" />}
    </a>
  );
}
