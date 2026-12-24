"use client";

import { useEffect, useRef, useState } from "react";
import { Check, Pause, Play } from "lucide-react";
import { useAudience } from "./audience";
import styles from "./trial.module.css";

// Uma marcação do começo ao fim. O último quadro é o que aparece sem JavaScript ou com movimento reduzido.
const FRAMES = [
  { wait: 1300, caption: "A cliente abre o seu site" },
  { wait: 1100, caption: "Escolhe o horário livre" },
  { wait: 800, caption: "E marca sozinha" },
  { wait: 750, caption: "O horário vai para a sua agenda" },
  { wait: 1900, caption: "O horário vai para a sua agenda" },
  { wait: 3200, caption: "O pagamento entra no financeiro" },
];
const LAST = FRAMES.length - 1;
const BEFORE = 1240;
const brl = (value) => `R$ ${Math.round(value).toLocaleString("pt-BR")}`;

function useCount(target) {
  const [value, setValue] = useState(target);
  const current = useRef(target);
  useEffect(() => {
    const from = current.current;
    const start = performance.now();
    let frame;
    const tick = (now) => {
      const progress = Math.min(1, (now - start) / 700);
      current.current = from + (target - from) * (1 - (1 - progress) ** 3);
      setValue(current.current);
      if (progress < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [target]);
  return value;
}

export function LiveClinic() {
  const [step, setStep] = useState(LAST);
  const [playing, setPlaying] = useState(false);
  const [onScreen, setOnScreen] = useState(false);
  const stage = useRef(null);
  const { services, price } = useAudience();
  const total = useCount(step === LAST ? BEFORE + price : BEFORE);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      if (!window.matchMedia("(prefers-reduced-motion: reduce)").matches) setPlaying(true);
    }, 900);
    const observer = new IntersectionObserver(([entry]) => setOnScreen(entry.isIntersecting), { threshold: 0.25 });
    observer.observe(stage.current);
    return () => { window.clearTimeout(timer); observer.disconnect(); };
  }, []);

  useEffect(() => {
    if (!playing || !onScreen) return undefined;
    const timer = window.setTimeout(() => setStep((now) => (now + 1) % FRAMES.length), FRAMES[step].wait);
    return () => window.clearTimeout(timer);
  }, [playing, onScreen, step]);

  const booked = step >= 4;
  const paid = step === LAST;
  return (
    <div ref={stage}>
      <p className="sr-only">Simulação: a cliente marca um horário pelo site, ele aparece na sua agenda e o pagamento entra no financeiro.</p>
      <div className={styles.stage} data-step={step} aria-hidden="true">
        <div className={styles.agenda}>
          <p className={styles.agendaTitle}>Agenda de hoje</p>
          <div className={styles.row}><b>13:00</b><span>Paula R.<small>{services[0]}</small></span><i data-tone="paid">Pago</i></div>
          <div className={`${styles.row} ${booked ? styles.rowBooked : styles.rowFree}`}>
            <b>14:00</b>
            <span>{booked ? <>Marina C.<small>{services[1]}</small></> : "Livre"}</span>
            {booked ? <i data-tone={paid ? "paid" : "new"}>{paid ? "Pago" : "Marcado"}</i> : null}
          </div>
          <div className={styles.row}><b>15:00</b><span>Bianca L.<small>{services[2]}</small></span><i data-tone="new">Marcado</i></div>
          <div className={`${styles.cash} ${paid ? styles.cashIn : ""}`}><span>Recebido hoje</span><strong>{brl(total)}</strong></div>
        </div>
        <div className={styles.phone}>
          <p>{services[1]}</p>
          <strong>{brl(price)}</strong>
          <div className={styles.times}><span data-off>13:00</span><span data-on={step >= 1 || undefined}>14:00</span><span data-off>15:00</span><span>16:00</span></div>
          <div className={`${styles.book} ${step >= 2 ? styles.bookDone : ""}`}>{step >= 3 ? <><Check size={14} strokeWidth={3} />Marcado</> : "Marcar"}</div>
          <em className={styles.tap} />
        </div>
        <div className={styles.flying}>14:00 Marina</div>
      </div>
      <div className={styles.caption}>
        <button type="button" onClick={() => setPlaying((now) => !now)} aria-label={playing ? "Pausar a simulação" : "Ver a simulação"}>{playing ? <Pause size={16} aria-hidden="true" /> : <Play size={16} aria-hidden="true" />}</button>
        <p aria-hidden="true"><span key={FRAMES[step].caption}>{FRAMES[step].caption}</span><small>Simulação com dados de exemplo</small></p>
      </div>
    </div>
  );
}

const WEEKS = 4;
const MAX_MISSED = 15;

export function MissedCalculator() {
  const [missed, setMissed] = useState(3);
  const audience = useAudience();
  const [chosenPrice, setPrice] = useState(null);
  const price = chosenPrice ?? audience.price;
  const total = useCount(missed * price * WEEKS);
  return (
    <div className={styles.calc}>
      <div>
        <label htmlFor="faltas"><span>Faltas por semana</span><output htmlFor="faltas">{missed}</output></label>
        <input id="faltas" type="range" min="0" max={MAX_MISSED} value={missed} onChange={(event) => setMissed(Number(event.target.value))} style={{ "--fill": `${(missed / MAX_MISSED) * 100}%` }} />
        <label htmlFor="valor"><span>Valor médio do atendimento</span><output htmlFor="valor">{brl(price)}</output></label>
        <input id="valor" type="range" min="30" max="600" step="10" value={price} onChange={(event) => setPrice(Number(event.target.value))} style={{ "--fill": `${((price - 30) / 570) * 100}%` }} />
      </div>
      <div className={styles.loss}>
        <p>Horários vazios em 4 semanas</p>
        <div className={styles.month} aria-hidden="true">{Array.from({ length: WEEKS * MAX_MISSED }, (_, index) => <i key={index} data-missed={index % MAX_MISSED < missed || undefined} style={{ transitionDelay: `${(index % MAX_MISSED) * 14}ms` }} />)}</div>
        <strong>{brl(total)}</strong>
        <p>que deixam de entrar por mês.</p>
      </div>
    </div>
  );
}
