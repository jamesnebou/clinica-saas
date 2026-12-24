"use client";

import { useCallback, useEffect, useRef } from "react";

const RESUME_AFTER_MS = 1800;

// Faixas com poucos itens precisam de mais cópias para dar a volta sem deixar espaço vazio.
export function carouselCopies(count) {
  return count ? Math.max(3, Math.ceil(1.5 + 9 / count)) : 0;
}

function measure(viewport, track, count) {
  const first = track?.children[0];
  const nextCopy = track?.children[count];
  if (!viewport || !first || !nextCopy) return null;
  const period = nextCopy.offsetLeft - first.offsetLeft;
  if (!period) return null;
  const inset = Math.max(0, Math.min(96, (viewport.clientWidth - first.offsetWidth) / 2));
  return { period, step: period / count, base: first.offsetLeft - inset };
}

// No toque, quem move a faixa é a rolagem nativa do aparelho. Imitá-la por código travava no iPhone.
// O código só passa a faixa sozinho, trata as setas e o arrastar com o mouse.
export function useAutoCarousel({ count, speed, paused = false }) {
  const viewportRef = useRef(null);
  const trackRef = useRef(null);
  const draggedRef = useRef(false);
  const pausedRef = useRef(paused);
  const speedRef = useRef(speed);
  const stateRef = useRef({ touching: false, hovering: false, focused: false, holdUntil: 0, position: null, target: null, mouse: null });

  useEffect(() => {
    pausedRef.current = paused;
    speedRef.current = speed;
  }, [paused, speed]);

  useEffect(() => {
    const viewport = viewportRef.current;
    const track = trackRef.current;
    if (!viewport || !track || !count) return undefined;

    const state = stateRef.current;
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
    let frame = 0;
    let lastTime = 0;
    let lastWidth = 0;

    const write = (value) => {
      viewport.scrollLeft = value;
      state.position = value;
    };
    const place = () => {
      // No celular, a barra de endereço dispara "resize" ao rolar a página: só a largura interessa.
      if (viewport.clientWidth === lastWidth) return;
      lastWidth = viewport.clientWidth;
      const size = measure(viewport, track, count);
      if (size) write(size.base + size.period);
    };
    const animate = (time) => {
      frame = window.requestAnimationFrame(animate);
      const delta = Math.min(64, time - (lastTime || time));
      lastTime = time;
      const current = viewport.scrollLeft;
      if (state.position === null || Math.abs(current - state.position) > 2) {
        // Alguém moveu a faixa (dedo, embalo, setas ou teclado): espera parar.
        state.position = current;
        state.holdUntil = Math.max(state.holdUntil, time + RESUME_AFTER_MS);
      }
      if (state.touching || state.mouse || time < state.holdUntil) return;
      state.target = null;
      if (state.hovering || state.focused || pausedRef.current || reducedMotion.matches) return;

      const size = measure(viewport, track, count);
      if (!size) return;
      const perSecond = typeof speedRef.current === "function" ? speedRef.current(size.period) : speedRef.current;
      let next = state.position + (perSecond * delta) / 1000;
      if (next >= size.base + size.period * 1.5) next -= size.period;
      if (next < size.base + size.period * 0.5) next += size.period;
      write(next);
    };
    const start = () => { state.touching = true; };
    const end = (event) => {
      if (event.touches.length) return;
      state.touching = false;
      state.holdUntil = performance.now() + RESUME_AFTER_MS;
    };

    place();
    // Fora da tela a faixa não precisa andar.
    const observer = new IntersectionObserver(([entry]) => {
      window.cancelAnimationFrame(frame);
      lastTime = 0;
      if (entry.isIntersecting) frame = window.requestAnimationFrame(animate);
    });
    observer.observe(viewport);
    window.addEventListener("resize", place);
    viewport.addEventListener("touchstart", start, { passive: true });
    viewport.addEventListener("touchend", end, { passive: true });
    viewport.addEventListener("touchcancel", end, { passive: true });
    return () => {
      window.cancelAnimationFrame(frame);
      observer.disconnect();
      window.removeEventListener("resize", place);
      viewport.removeEventListener("touchstart", start);
      viewport.removeEventListener("touchend", end);
      viewport.removeEventListener("touchcancel", end);
    };
  }, [count]);

  const navigate = useCallback((direction) => {
    const viewport = viewportRef.current;
    const size = measure(viewport, trackRef.current, count);
    if (!size) return;
    const state = stateRef.current;
    const from = state.target ?? viewport.scrollLeft;
    let target = size.base + (Math.round((from - size.base) / size.step) + direction) * size.step;
    const shift = target < size.base ? size.period : target > size.base + size.period * 2 ? -size.period : 0;
    if (shift) {
      viewport.scrollLeft += shift;
      target += shift;
    }
    state.target = target;
    state.position = viewport.scrollLeft;
    state.holdUntil = performance.now() + RESUME_AFTER_MS;
    viewport.scrollTo({ left: target, behavior: "smooth" });
  }, [count]);

  const finishMouse = useCallback((event) => {
    const { mouse } = stateRef.current;
    if (!mouse) return;
    stateRef.current.mouse = null;
    if (mouse.captured) viewportRef.current?.releasePointerCapture?.(event.pointerId);
    window.setTimeout(() => { draggedRef.current = false; }, 120);
  }, []);

  const handlers = {
    onPointerDown(event) {
      if (event.pointerType !== "mouse" || event.button !== 0) return;
      draggedRef.current = false;
      stateRef.current.mouse = { captured: false, startX: event.clientX, startScroll: viewportRef.current.scrollLeft };
    },
    onPointerMove(event) {
      const { mouse } = stateRef.current;
      if (!mouse || event.pointerType !== "mouse") return;
      const distance = event.clientX - mouse.startX;
      if (Math.abs(distance) <= 6 && !draggedRef.current) return;
      draggedRef.current = true;
      if (!mouse.captured) {
        viewportRef.current.setPointerCapture?.(event.pointerId);
        mouse.captured = true;
      }
      viewportRef.current.scrollLeft = mouse.startScroll - distance;
    },
    onPointerUp: finishMouse,
    onPointerCancel: finishMouse,
    // O toque também simula "passar o mouse", e isso deixava a faixa parada para sempre.
    onPointerEnter(event) { if (event.pointerType === "mouse") stateRef.current.hovering = true; },
    onPointerLeave(event) {
      if (event.pointerType !== "mouse") return;
      stateRef.current.hovering = false;
      if (!stateRef.current.mouse?.captured) finishMouse(event);
    },
    onFocus(event) { stateRef.current.focused = event.target.matches(":focus-visible"); },
    onBlur() { stateRef.current.focused = false; },
  };

  return { viewportRef, trackRef, draggedRef, handlers, navigate };
}
