"use client";

import { ChevronLeft, ChevronRight, Star } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { publicImageSrcSet, publicImageUrl } from "@/lib/public-image";
import { carouselCopies, useAutoCarousel } from "./use-auto-carousel";
import { usePlaceText } from "./place-context";

function money(value) {
  return Number(value || 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
}

function displayPrice(procedimento) {
  return procedimento?.preco_promocional ?? procedimento?.preco ?? 0;
}

function depositValue(procedimento) {
  const price = Number(displayPrice(procedimento));
  const fixed = Number(procedimento?.sinal_valor || 0);
  const percent = Number(procedimento?.sinal_percentual || 0);
  const value = fixed > 0 ? fixed : percent > 0 ? price * (percent / 100) : 0;
  return Math.max(0, Math.min(price, Number(value.toFixed(2))));
}

function serviceLabel(procedimento) {
  const signal = depositValue(procedimento);
  if (signal <= 0) return "Agendamento sem sinal online";
  return `Sinal de ${money(signal)} no checkout`;
}

function fallbackImage(label, dark = false) {
  const bg = dark ? "15120f" : "f5eee8";
  const fg = dark ? "ffffff" : "7a6258";
  return `https://placehold.co/1200x900/${bg}/${fg}?text=${encodeURIComponent(label)}`;
}

// Pixels por segundo: no celular o ritmo é fixo; no computador, uma volta completa leva 58 segundos.
function servicesSpeed(period) {
  return window.innerWidth < 640 ? 55 : period / 58;
}

export function PublicServicesSection({ procedimentos = [], terminology = {} }) {
  const place = usePlaceText();
  const serviceSingular = terminology.procedimento || "Procedimento";
  const servicePlural = terminology.procedimentos || "Procedimentos";
  const professionalLower = String(terminology.profissional || "Profissional").toLocaleLowerCase("pt-BR");
  const [selected, setSelected] = useState(null);
  const { viewportRef, trackRef, draggedRef, handlers, navigate } = useAutoCarousel({ count: procedimentos.length, speed: servicesSpeed, paused: Boolean(selected) });
  const servicesLoop = useMemo(
    () => Array.from({ length: carouselCopies(procedimentos.length) }).flatMap(() => procedimentos),
    [procedimentos]
  );
  const canUsePortal = typeof document !== "undefined";

  useEffect(() => {
    if (!selected) return;

    const handleKeyDown = (event) => {
      if (event.key === "Escape") setSelected(null);
    };

    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", handleKeyDown);

    return () => {
      document.body.style.overflow = "";
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [selected]);

  function handleBookingClick(event) {
    event.preventDefault();
    setSelected(null);

    window.setTimeout(() => {
      const bookingSection = document.getElementById("agendar");
      if (!bookingSection) return;
      bookingSection.scrollIntoView({ behavior: "smooth", block: "start" });
      window.history.replaceState(null, "", "#agendar");
    }, 80);
  }

  return (
    <section id="servicos" className="public-services-section relative overflow-hidden py-16 text-white sm:py-24">
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_22%_0%,color-mix(in_srgb,var(--clinic-accent)_22%,transparent),transparent_32rem),radial-gradient(circle_at_85%_18%,color-mix(in_srgb,var(--clinic-primary)_24%,transparent),transparent_30rem)]" />
      <div className="relative z-10">
        <div className="mx-auto max-w-3xl text-center">
          <p className="text-xs font-bold uppercase tracking-[0.32em] text-[var(--clinic-accent)]">Nossos serviços</p>
          <h2 className="mt-3 text-4xl font-semibold tracking-tight text-white sm:text-5xl">{servicePlural} em destaque</h2>
          <p className="mt-4 text-base leading-8 text-white/68">Clique para conhecer cada {serviceSingular.toLocaleLowerCase("pt-BR")}.</p>
        </div>
      </div>

      <div className="public-services-carousel relative z-10 mt-6">
        <div
          ref={viewportRef}
          className="public-services-viewport relative overflow-x-auto py-8 sm:py-23"
          {...handlers}
        >
          <div ref={trackRef} className="public-services-track flex w-max items-start gap-5 px-16 sm:px-24">
          {servicesLoop.map((item, index) => {
            const featured = Boolean(item.destaque_site);
            return (
              <button
              key={`${item.id}-${index}`}
              type="button"
              data-featured={featured ? "true" : "false"}
              onClick={() => {
                if (draggedRef.current) return;
                setSelected(item);
              }}
              className={`group public-card-reveal public-reveal-up public-service-card public-service-card-dark w-[15.5rem] shrink-0 sm:w-[330px] overflow-hidden rounded-lg border p-0 text-left md:w-[390px] ${featured ? "public-service-card-featured text-[#17130f]" : "border-white/10 bg-white/[0.075] text-white backdrop-blur-2xl"}`}
            >
              <div className={`relative aspect-[4/3] w-full sm:aspect-square overflow-hidden border-b ${featured ? "border-black/10" : "border-white/10"} bg-black/20`}>
                {item.imagem_url ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={publicImageUrl(item.imagem_url, { width: 520, height: 520, quality: 68 })}
                    srcSet={publicImageSrcSet(item.imagem_url, [360, 520, 780], { aspectRatio: 1, quality: 68 })}
                    sizes="(max-width: 640px) 250px, 390px"
                    alt={item.nome}
                    loading="lazy"
                    decoding="async"
                    draggable="false"
                    className="h-full w-full object-cover transition duration-500 group-hover:scale-[1.02]"
                  />
                ) : (
                  <div className="flex h-full w-full flex-col items-center justify-center bg-[radial-gradient(circle_at_30%_20%,color-mix(in_srgb,var(--clinic-accent)_20%,transparent),transparent_45%),linear-gradient(145deg,#17130f,#24201c)] px-5 text-center sm:px-10">
                    <span className="text-xs font-black uppercase tracking-[0.28em] text-[var(--clinic-accent)]">{item.categoria || serviceSingular}</span>
                    <strong className="mt-3 text-lg font-semibold text-white/88 sm:mt-4 sm:text-2xl">{item.nome}</strong>
                  </div>
                )}
                {featured ? <span className="absolute left-3 top-3 z-10 inline-flex items-center gap-1.5 rounded bg-[#17130f] px-2 py-1.5 text-[10px] sm:left-4 sm:top-4 sm:px-3 sm:py-2 sm:text-[11px] font-bold uppercase tracking-[0.08em] text-white shadow-lg"><Star size={13} className="text-[var(--clinic-accent)]" fill="currentColor" aria-hidden="true" /> Em destaque</span> : null}
                <span className="absolute bottom-3 right-3 z-10 rounded-full bg-black/65 px-2.5 py-1 text-[11px] font-bold text-white sm:hidden">{item.duracao_minutos} min</span>
                {featured ? <span className="absolute inset-x-0 bottom-0 h-1 bg-[var(--clinic-primary)]" aria-hidden="true" /> : null}
              </div>
              <div className="flex h-[17rem] flex-col p-4 sm:h-[370px] sm:p-6">
                <div className="flex items-start justify-between gap-4">
                  <div className="min-w-0 flex-1">
                    <p className={`truncate text-[11px] font-bold uppercase tracking-[0.16em] sm:text-xs sm:tracking-[0.22em] ${featured ? "public-service-featured-accent" : "text-[var(--clinic-accent)]"}`}>{item.categoria || serviceSingular}</p>
                    <h3
                      className={`mt-2 h-[3.25rem] overflow-hidden text-lg font-semibold leading-[1.625rem] sm:mt-3 sm:h-16 sm:text-2xl sm:leading-8 ${featured ? "text-[#17130f]" : "text-white"}`}
                      style={{ display: "-webkit-box", WebkitBoxOrient: "vertical", WebkitLineClamp: 2 }}
                    >
                      {item.nome}
                    </h3>
                  </div>
                  <span className={`hidden shrink-0 whitespace-nowrap sm:inline rounded-full border px-3 py-1 text-xs font-bold ${featured ? "border-black/10 bg-white/75 text-[#403b35]" : "border-white/10 bg-white/10 text-white/78"}`}>{item.duracao_minutos} min</span>
                </div>
                <p
                  className={`mt-2 h-[3.75rem] text-[13px] leading-5 sm:mt-5 sm:h-[5.25rem] sm:text-sm sm:leading-7 ${featured ? "text-[#514b44]" : "text-white/62"}`}
                  style={{ display: "-webkit-box", WebkitBoxOrient: "vertical", WebkitLineClamp: 3, overflow: "hidden" }}
                >
                  {item.descricao || `${serviceSingular} com avaliação e orientações personalizadas.`}
                </p>
                <span className={`mt-2 inline-flex text-xs font-black sm:mt-3 ${featured ? "public-service-featured-accent" : "text-[var(--clinic-accent)]"}`}>Ver mais...</span>
                <div className={`mt-auto flex items-end justify-between gap-2 border-t pt-3 sm:gap-4 sm:pt-5 ${featured ? "border-black/10" : "border-white/10"}`}>
                  <div>
                    <p className={`text-xs ${featured ? "text-[#625950]" : "text-white/42"}`}>Valor</p>
                    <strong className={`whitespace-nowrap text-lg sm:text-2xl ${featured ? "text-[#17130f]" : "text-white"}`}>{money(displayPrice(item))}</strong>
                  </div>
                  <p className={`max-w-36 text-right text-[11px] font-semibold leading-4 sm:text-xs ${featured ? "text-[#625950]" : "text-white/50"}`}>{serviceLabel(item)}</p>
                </div>
              </div>
              </button>
            );
          })}
          </div>
        </div>

        {procedimentos.length > 1 ? (
          <div className="pointer-events-none absolute inset-x-0 top-1/2 z-30 flex -translate-y-1/2 items-center justify-between px-2 sm:px-5">
            <button
              type="button"
              onClick={() => navigate(-1)}
              className="public-services-arrow pointer-events-auto grid size-10 place-items-center rounded-full border border-white/15 bg-black/72 text-white shadow-[0_16px_42px_rgba(0,0,0,0.42)] backdrop-blur-xl sm:size-14"
              aria-label={`Ver ${serviceSingular.toLocaleLowerCase("pt-BR")} anterior`}
            >
              <ChevronLeft className="size-6" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => navigate(1)}
              className="public-services-arrow pointer-events-auto grid size-10 place-items-center rounded-full border border-white/15 bg-black/72 text-white shadow-[0_16px_42px_rgba(0,0,0,0.42)] backdrop-blur-xl sm:size-14"
              aria-label={`Ver próximo ${serviceSingular.toLocaleLowerCase("pt-BR")}`}
            >
              <ChevronRight className="size-6" aria-hidden="true" />
            </button>
          </div>
        ) : null}
      </div>

      {selected && canUsePortal ? createPortal(
        <div className="public-site-modal fixed inset-0 z-[100] flex items-center justify-center bg-black/70 px-5 py-10 backdrop-blur-sm" role="dialog" aria-modal="true" onMouseDown={() => setSelected(null)}>
          <button type="button" className="absolute inset-0 cursor-default" aria-label="Fechar detalhes" onClick={() => setSelected(null)} />
          <div className="relative max-h-[90vh] w-full max-w-5xl overflow-auto rounded-[2rem] border border-white/12 bg-[#15120f] p-6 text-white shadow-[0_34px_100px_rgba(0,0,0,0.45)]" onMouseDown={(event) => event.stopPropagation()}>
            <button
              type="button"
              onClick={() => setSelected(null)}
              className="absolute right-5 top-5 z-10 flex h-10 w-10 items-center justify-center rounded-full border border-white/10 bg-white/10 text-xl font-black text-white transition hover:bg-white/18"
              aria-label="Fechar"
            >
              ×
            </button>
            <div className="grid gap-6 lg:grid-cols-[0.92fr_1.08fr]">
              <div className="flex w-full items-start justify-center self-start">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={publicImageUrl(selected.imagem_url || fallbackImage(selected.nome, true), { width: 720, height: 960, quality: 74 })}
                  srcSet={publicImageSrcSet(selected.imagem_url, [420, 720], { aspectRatio: 0.75, quality: 74 })}
                  sizes="(max-width: 1024px) 90vw, 420px"
                  alt={selected.nome}
                  decoding="async"
                  className="aspect-[3/4] h-auto w-full max-w-[420px] rounded-[1.5rem] object-cover"
                />
              </div>
              <div className="pr-0 lg:pr-6">
                <p className="text-xs font-bold uppercase tracking-[0.24em] text-[var(--clinic-accent)]">{selected.categoria || serviceSingular}</p>
                <h3 className="mt-3 text-4xl font-black tracking-tight">{selected.nome}</h3>
                <div className="mt-5 rounded-2xl border border-white/10 bg-white/5 p-4">
                  <p className="text-xs uppercase tracking-[0.18em] text-white/42">O que é</p>
                  <p className="mt-2 whitespace-pre-line text-sm leading-7 text-white/72">{selected.descricao || `${serviceSingular} com avaliação e orientações personalizadas.`}</p>
                </div>
                <div className="mt-6 grid gap-4 sm:grid-cols-2">
                  <div className="rounded-2xl border border-white/10 bg-white/5 p-4">
                    <p className="text-xs uppercase tracking-[0.18em] text-white/42">Cuidados antes</p>
                    <p className="mt-2 whitespace-pre-line text-sm leading-6 text-white/72">{selected.cuidados_antes || place("A clínica orientará os cuidados necessários durante a avaliação.")}</p>
                  </div>
                  <div className="rounded-2xl border border-white/10 bg-white/5 p-4">
                    <p className="text-xs uppercase tracking-[0.18em] text-white/42">Cuidados depois</p>
                    <p className="mt-2 whitespace-pre-line text-sm leading-6 text-white/72">{selected.cuidados_depois || `Após o atendimento, siga as orientações do ${professionalLower}.`}</p>
                  </div>
                </div>
                <div className="mt-6 flex flex-wrap items-center justify-between gap-4 border-t border-white/10 pt-5">
                  <strong className="text-2xl">{money(displayPrice(selected))}</strong>
                  <a href="#agendar" onClick={handleBookingClick} className="public-modal-booking-cta relative z-20 inline-flex items-center justify-center rounded-full border border-white/15 bg-[var(--clinic-accent)] px-6 py-3 text-sm font-black text-white shadow-[0_18px_42px_color-mix(in_srgb,var(--clinic-accent)_38%,transparent)] transition duration-300">Agendar este {serviceSingular.toLocaleLowerCase("pt-BR")}</a>
                </div>
              </div>
            </div>
          </div>
        </div>,
        document.body
      ) : null}
    </section>
  );
}
