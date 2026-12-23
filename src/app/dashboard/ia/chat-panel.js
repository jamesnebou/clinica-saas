"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowUp, Bot, LoaderCircle, RotateCcw, Sparkles } from "lucide-react";
import { useClinicAiConversationMemory } from "./conversation-memory";
import { ConversationHistory, keepConversationFresh } from "./conversation-history";

const NO_CONVERSATION = { id: null, updatedAt: null };
const MAX_VISIBLE_MESSAGES = 60;

const suggestions = [
  "Como foi meu mês até agora?",
  "Quem eu atendo hoje?",
  "Quanto entrou e saiu neste período?",
  "Como cadastro um novo cliente?",
  "O que posso melhorar na minha clínica?",
];
const errors = {
  AI_FORBIDDEN: "Sua sessão ou permissão mudou. Entre novamente para continuar.",
  AI_RATE_LIMITED: "O limite diário de perguntas foi atingido. Tente novamente mais tarde.",
  AI_NOT_CONFIGURED: "IA ainda não configurada neste ambiente.",
  AI_INVALID_REQUEST: "Revise a pergunta e tente novamente.",
  AI_UNAVAILABLE: "Não foi possível responder agora. Tente novamente mais tarde.",
};
const formatters = {
  count: new Intl.NumberFormat("pt-BR"),
  currency: new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }),
  percent: new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 1 }),
};
const agendaStatuses = { agendado: "Agendado", confirmado: "Confirmado", em_atendimento: "Em atendimento",
  concluido: "Concluído", cancelado: "Cancelado", faltou: "Faltou" };

function AgendaAnswer({ message, onMore }) {
  return <div className="space-y-5">
    {message.days.map((day) => {
      const items = message.appointments.filter((item) => item.date === day.date);
      return <section key={day.date} className="border-b border-neutral-200 pb-4 last:border-0">
        <h3 className="font-semibold text-neutral-950">{day.label} <span className="ml-2 text-xs font-normal text-neutral-500">{day.total} agendamento{day.total === 1 ? "" : "s"}</span></h3>
        {message.mode === "count" && day.total ? null : items.length ? <ul className="mt-2 space-y-2">{items.map((item, index) => <li key={`${item.date}-${item.time}-${index}`} className="grid gap-1 rounded-md border border-neutral-200 bg-white px-3 py-2 sm:grid-cols-[4rem_1fr_auto] sm:gap-3">
          <time className="font-semibold tabular-nums">{item.time}</time>
          <span className="min-w-0"><span className="block font-medium">{item.client || item.procedures.join(", ")}</span>
            {item.client ? <span className="block text-neutral-600">{item.procedures.join(", ") || "Procedimento indisponível"}</span> : null}
            {item.professional ? <span className="block text-xs text-neutral-500">{item.professional}</span> : null}</span>
          <span className="text-xs font-medium text-neutral-600">{agendaStatuses[item.status] || item.status}</span>
        </li>)}</ul> : <p className="mt-2 text-neutral-600">{day.total ? message.mode === "first" ? "O primeiro horário do período está exibido acima." : "Agendamentos desta data podem estar em outra página." : "Não encontrei agendamentos para essa data."}</p>}
      </section>;
    })}
    {message.hasMore && onMore ? <button type="button" onClick={onMore} className="text-sm font-semibold text-[var(--clinic-primary)] hover:underline">Mostrar mais agendamentos</button> : null}
    {message.limitReached ? <p className="text-sm text-amber-800">Há mais resultados. Refine o período para consultar os demais.</p> : null}
  </div>;
}

function Indicator({ metric }) {
  const formatted = formatters[metric.kind]?.format(metric.value) ?? "—";
  return <div className="flex min-w-0 items-baseline justify-between gap-4 border-b border-neutral-200 py-2 text-sm last:border-0">
    <dt className="text-neutral-600">{metric.label}</dt>
    <dd className="shrink-0 font-semibold tabular-nums text-neutral-900">{formatted}{metric.kind === "percent" ? "%" : ""}</dd>
  </div>;
}

function ChatMessage({ message, onMore }) {
  if (message.role === "user") return (
    <div className="flex justify-end">
      <div className="max-w-[88%] rounded-md bg-neutral-900 px-4 py-3 text-sm leading-6 text-white sm:max-w-[75%]">{message.text}</div>
    </div>
  );
  return (
    <div className="flex gap-3">
      <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-[var(--clinic-primary)] text-white"><Bot size={17} /></div>
      <div className="min-w-0 max-w-3xl flex-1 text-sm leading-6 text-neutral-800">
        {message.agenda ? <AgendaAnswer message={message} onMore={onMore} /> : <>
          <p className="whitespace-pre-wrap pt-1">{message.text}</p>
          {message.confirmed?.length ? <div className="mt-4 max-w-xl rounded-md border border-neutral-200 bg-white px-3 py-2">
            <p className="text-xs font-semibold text-neutral-500">Números do sistema{message.period?.label ? ` · ${message.period.label}` : ""}</p>
            <dl className="mt-1">{message.confirmed.map((metric) => <Indicator key={metric.label} metric={metric} />)}</dl>
          </div> : null}
          {message.screen ? <Link href={message.screen.href} className="mt-3 inline-block text-sm font-semibold text-[var(--clinic-primary)] hover:underline">Abrir {message.screen.label}</Link> : null}
        </>}
      </div>
    </div>
  );
}

export function ClinicChatPanel({ scopeKey }) {
  const conversationMemory = useClinicAiConversationMemory();
  const [days, setDays] = useState(30);
  const [draft, setDraft] = useState("");
  const [messages, setMessages] = useState([]);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [waiting, setWaiting] = useState(false);
  const [conversation, setConversationState] = useState(NO_CONVERSATION);
  const [historyVersion, setHistoryVersion] = useState(0);
  const [privacyLocked, setPrivacyLocked] = useState(Boolean(conversationMemory.read()));
  const [renderScope, setRenderScope] = useState(scopeKey);
  const requestRef = useRef(null);
  const conversationRef = useRef(NO_CONVERSATION);
  const interruptedRef = useRef(false);
  const verificationRef = useRef(null);
  const verificationGenerationRef = useRef(0);
  const privacyLockedRef = useRef(privacyLocked);
  const hydratedRef = useRef(false);
  const generationRef = useRef(0);
  const messageIdRef = useRef(0);
  const lastIntentRef = useRef(null);
  const agendaContextRef = useRef(null);
  const memoryRef = useRef(null);
  const usedSourcesRef = useRef([]);
  const mountedRef = useRef(false);
  const scopeRef = useRef(scopeKey);
  const endRef = useRef(null);

  if (renderScope !== scopeKey) {
    setRenderScope(scopeKey);
    setDays(30);
    setMessages([]);
    setDraft("");
    setError("");
    setLoading(false);
    setWaiting(false);
    setConversationState(NO_CONVERSATION);
  }

  const setConversation = useCallback((next) => {
    conversationRef.current = next;
    setConversationState(next);
  }, []);

  const abortCurrent = useCallback(() => {
    generationRef.current += 1;
    requestRef.current?.abort();
    requestRef.current = null;
    lastIntentRef.current = null;
    agendaContextRef.current = null;
    memoryRef.current = null;
    usedSourcesRef.current = [];
    conversationRef.current = NO_CONVERSATION;
    interruptedRef.current = false;
  }, []);

  const lockConversation = useCallback(() => {
    privacyLockedRef.current = true;
    setPrivacyLocked(true);
    if (requestRef.current) interruptedRef.current = true;
    generationRef.current += 1;
    requestRef.current?.abort();
    requestRef.current = null;
    verificationGenerationRef.current += 1;
    verificationRef.current?.abort();
    verificationRef.current = null;
    setLoading(false);
  }, []);

  const clearConversation = useCallback(() => {
    abortCurrent();
    conversationMemory.clear();
    hydratedRef.current = true;
    setMessages([]);
    setDraft("");
    setError("");
    setLoading(false);
    setWaiting(false);
    setConversation(NO_CONVERSATION);
  }, [abortCurrent, conversationMemory, setConversation]);

  const startNewConversation = useCallback(() => {
    keepConversationFresh(scopeKey);
    clearConversation();
  }, [clearConversation, scopeKey]);

  const openConversation = useCallback((saved, { automatic }) => {
    if (privacyLockedRef.current || requestRef.current) return;
    // A abertura automática não substitui uma conversa que a pessoa já começou.
    if (automatic && conversationRef.current.id && conversationRef.current.id !== saved.id) return;
    abortCurrent();
    hydratedRef.current = true;
    messageIdRef.current = saved.messages.length;
    memoryRef.current = saved.memory;
    usedSourcesRef.current = saved.sources;
    setConversation({ id: saved.id, updatedAt: saved.updatedAt });
    setMessages(saved.messages);
    setError("");
    setWaiting(false);
  }, [abortCurrent, setConversation]);

  const giveUpWaiting = useCallback(() => {
    setWaiting(false);
    setError("A resposta foi interrompida. Pergunte de novo.");
  }, []);

  const revalidateConversation = useCallback(async () => {
    if (!mountedRef.current || document.hidden || !privacyLockedRef.current) return;
    const controller = new AbortController();
    const generation = ++verificationGenerationRef.current;
    verificationRef.current?.abort();
    verificationRef.current = controller;
    const expectedScope = scopeRef.current;
    try {
      const saved = !hydratedRef.current ? conversationMemory.read() : null;
      if (saved?.messages?.some((message) => !message.local && message.role === "assistant") && !saved.usedSources?.length) {
        throw new Error("AI_FORBIDDEN");
      }
      const sources = saved?.usedSources || usedSourcesRef.current;
      const params = new URLSearchParams();
      for (const source of sources) params.append("source", source);
      const response = await fetch(`/api/ai/session?${params}`, { method: "GET", credentials: "same-origin", cache: "no-store", signal: controller.signal });
      const payload = await response.json();
      if (!response.ok || payload?.scopeKey !== expectedScope) throw new Error("AI_FORBIDDEN");
      if (mountedRef.current && generation === verificationGenerationRef.current && scopeRef.current === expectedScope && !document.hidden) {
        if (!hydratedRef.current) {
          if (saved) {
            if (conversationMemory.read() !== saved) throw new Error("AI_FORBIDDEN");
            setDays(saved.days);
            setMessages(saved.messages);
            messageIdRef.current = saved.messageId;
            lastIntentRef.current = saved.lastIntent;
            agendaContextRef.current = saved.agendaContext;
            memoryRef.current = saved.memory;
            usedSourcesRef.current = saved.usedSources || [];
            setConversation(saved.conversation || NO_CONVERSATION);
          }
          hydratedRef.current = true;
        }
        verificationRef.current = null;
        privacyLockedRef.current = false;
        setPrivacyLocked(false);
        if (interruptedRef.current) {
          interruptedRef.current = false;
          setWaiting(true);
        }
      }
    } catch {
      if (mountedRef.current && generation === verificationGenerationRef.current && scopeRef.current === expectedScope && !document.hidden) {
        verificationRef.current = null;
        clearConversation();
        privacyLockedRef.current = false;
        setPrivacyLocked(false);
        setError(errors.AI_FORBIDDEN);
      }
    }
  }, [clearConversation, conversationMemory, setConversation]);

  useEffect(() => {
    mountedRef.current = true;
    if (scopeRef.current !== scopeKey) {
      conversationMemory.clear();
      hydratedRef.current = false;
    }
    scopeRef.current = scopeKey;
    abortCurrent();
    if (conversationMemory.read()) {
      privacyLockedRef.current = true;
      if (!document.hidden) Promise.resolve().then(revalidateConversation);
    } else {
      hydratedRef.current = true;
      privacyLockedRef.current = false;
    }
    const onVisibilityChange = () => { if (document.hidden) lockConversation(); else revalidateConversation(); };
    const onPageHide = () => lockConversation();
    const onReturn = () => revalidateConversation();
    document.addEventListener("visibilitychange", onVisibilityChange);
    window.addEventListener("pagehide", onPageHide);
    window.addEventListener("pageshow", onReturn);
    window.addEventListener("blur", onPageHide);
    window.addEventListener("focus", onReturn);
    return () => {
      mountedRef.current = false;
      abortCurrent();
      verificationGenerationRef.current += 1;
      verificationRef.current?.abort();
      document.removeEventListener("visibilitychange", onVisibilityChange);
      window.removeEventListener("pagehide", onPageHide);
      window.removeEventListener("pageshow", onReturn);
      window.removeEventListener("blur", onPageHide);
      window.removeEventListener("focus", onReturn);
    };
  }, [abortCurrent, conversationMemory, lockConversation, revalidateConversation, scopeKey]);

  useEffect(() => {
    if (!hydratedRef.current || privacyLockedRef.current || loading || waiting) return;
    if (!messages.length && days === 30) {
      conversationMemory.clear();
      return;
    }
    conversationMemory.save({ messages, days, messageId: messageIdRef.current,
      lastIntent: lastIntentRef.current, agendaContext: agendaContextRef.current, memory: memoryRef.current,
      usedSources: usedSourcesRef.current, conversation: conversationRef.current });
  }, [conversationMemory, days, loading, messages, waiting]);

  useEffect(() => conversationMemory.subscribe?.(clearConversation), [clearConversation, conversationMemory]);

  useEffect(() => { endRef.current?.scrollIntoView({ block: "end", behavior: "smooth" }); }, [messages, loading, waiting]);

  async function submit(suggestion, agendaPage = 0) {
    if (requestRef.current || privacyLockedRef.current || waiting) return;
    const question = (agendaPage ? "Me mostre mais desses agendamentos" : typeof suggestion === "string" ? suggestion : draft).trim();
    if (question.length < 2 || question.length > 400) {
      setError("Escreva uma pergunta com 2 a 400 caracteres.");
      return;
    }
    const controller = new AbortController();
    const generation = ++generationRef.current;
    const requestScope = scopeKey;
    const isCurrent = () => mountedRef.current && !privacyLockedRef.current && generationRef.current === generation && scopeRef.current === requestScope;
    requestRef.current = controller;
    if (!conversationRef.current.id) setConversation({ id: globalThis.crypto?.randomUUID?.() || null, updatedAt: null });
    const lastIntent = lastIntentRef.current;
    if (!agendaPage) setMessages((current) => [...current.slice(2 - MAX_VISIBLE_MESSAGES), { id: ++messageIdRef.current, role: "user", text: question }]);
    setDraft("");
    setError("");
    setLoading(true);
    try {
      const response = await fetch("/api/ai/chat", { method: "POST", credentials: "same-origin", cache: "no-store",
        headers: { "Content-Type": "application/json" }, body: JSON.stringify({ question, days, lastIntent, memory: memoryRef.current,
          agendaContext: agendaContextRef.current, agendaPage, conversationId: conversationRef.current.id }), signal: controller.signal });
      const payload = await response.json();
      if (!response.ok) {
        const failure = new Error(payload?.error || "AI_UNAVAILABLE");
        failure.status = response.status;
        throw failure;
      }
      if (!["local", "answer", "agenda_details"].includes(payload?.type)) throw new Error("AI_UNAVAILABLE");
      if (payload.type === "answer" && (!Array.isArray(payload.confirmed) || typeof payload.message !== "string")) throw new Error("AI_UNAVAILABLE");
      if (payload.type === "local" && typeof payload.message !== "string") throw new Error("AI_UNAVAILABLE");
      if (payload.type === "agenda_details" && (!Array.isArray(payload.days) || !Array.isArray(payload.appointments) || !payload.agendaContext)) throw new Error("AI_UNAVAILABLE");
      if (isCurrent()) {
        if (payload.conversation) {
          setConversation(payload.conversation);
          setHistoryVersion((current) => current + 1);
        }
        lastIntentRef.current = payload.lastIntent || null;
        agendaContextRef.current = payload.type === "agenda_details" ? payload.agendaContext : null;
        if (payload.memory) memoryRef.current = payload.memory;
        if (Array.isArray(payload.sources)) usedSourcesRef.current = [...new Set([...usedSourcesRef.current, ...payload.sources])];
        if (agendaPage) setMessages((current) => current.map((item, index) => index === current.length - 1 && item.agenda
          ? { ...item, appointments: [...item.appointments, ...payload.appointments], hasMore: payload.hasMore, page: payload.page } : item));
        else setMessages((current) => [...current.slice(1 - MAX_VISIBLE_MESSAGES), { id: ++messageIdRef.current, role: "assistant",
          ...(payload.type === "local" ? { local: true, text: payload.message }
            : payload.type === "agenda_details" ? { agenda: true, ...payload }
              : { local: !payload.sources?.length, text: payload.message, confirmed: payload.confirmed, period: payload.period || null, screen: payload.screen || null }) }]);
      }
    } catch (cause) {
      if (isCurrent()) {
        if (cause?.status === 401 || cause?.status === 403 || cause?.message === "AI_FORBIDDEN") clearConversation();
        setError(errors[cause?.message] || errors.AI_UNAVAILABLE);
      }
    } finally {
      if (isCurrent()) {
        requestRef.current = null;
        setLoading(false);
      }
    }
  }

  const visibleMessages = renderScope === scopeKey && !privacyLocked ? messages : [];
  const busy = loading || waiting;
  return (
    <section className="mt-6">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-neutral-200 pb-4">
        <div className="flex items-center gap-3">
          <Sparkles size={18} className="text-[var(--clinic-primary)]" />
          <span className="text-sm font-semibold text-neutral-900">Conversa</span>
          <span className="text-xs text-neutral-500">Últimos {days} dias</span>
        </div>
        <button type="button" onClick={startNewConversation} disabled={privacyLocked} className="inline-flex h-9 items-center gap-2 rounded-md border border-neutral-300 px-3 text-xs font-semibold text-neutral-700 hover:bg-neutral-50 disabled:opacity-50">
          <RotateCcw size={15} /> Nova conversa
        </button>
      </div>

      <ConversationHistory scopeKey={scopeKey} locked={privacyLocked} busy={busy} waiting={waiting} active={conversation} version={historyVersion}
        onOpen={openConversation} onRemoved={startNewConversation} onGiveUp={giveUpWaiting} />

      <div role="log" aria-label="Conversa com NexaWi IA" aria-live="polite" className="max-h-[52vh] min-h-[280px] space-y-6 overflow-y-auto py-6 pr-1 sm:min-h-[360px]">
        {privacyLocked ? <p className="text-sm text-neutral-600">Verificando sua sessão...</p> : visibleMessages.length === 0 ? <div className="max-w-2xl py-4">
          <h2 className="text-lg font-bold text-neutral-950">Como posso ajudar hoje?</h2>
          <p className="mt-2 text-sm leading-6 text-neutral-600">Pergunte sobre a sua clínica ou sobre como usar o sistema. Para sua segurança, não escreva CPF, telefone ou informações de saúde de clientes.</p>
          <div className="mt-6 flex flex-wrap gap-2">{suggestions.map((suggestion) => <button key={suggestion} type="button" disabled={busy} onClick={() => submit(suggestion)}
            className="rounded-md border border-neutral-300 bg-white px-3 py-2 text-left text-xs font-medium text-neutral-700 hover:border-[var(--clinic-primary)] hover:text-neutral-950 disabled:opacity-60">{suggestion}</button>)}</div>
        </div> : visibleMessages.map((message, index) => <ChatMessage key={message.id} message={message}
          onMore={index === visibleMessages.length - 1 ? () => submit(null, message.page + 1) : undefined} />)}
        {busy && !privacyLocked ? <div className="flex items-center gap-2 text-sm text-neutral-500"><LoaderCircle size={17} className="animate-spin" /> Pensando na resposta...</div> : null}
        <div ref={endRef} />
      </div>

      {error && !privacyLocked ? <p role="alert" className="mb-3 text-sm text-red-700">{error}</p> : null}
      {!privacyLocked ? <div className="border-t border-neutral-200 pt-4">
        <div role="group" aria-label="Período da conversa" className="mb-3 inline-flex overflow-hidden rounded-md border border-neutral-300">
          {[7, 30].map((value) => <button key={value} type="button" disabled={busy} aria-pressed={days === value}
            onClick={() => { if (value !== days) { startNewConversation(); setDays(value); } }}
            className={`h-9 min-w-18 px-3 text-xs font-semibold disabled:opacity-60 ${days === value ? "bg-[var(--clinic-primary)] text-white" : "bg-white text-neutral-700 hover:bg-neutral-50"}`}>{value} dias</button>)}
        </div>
        <div className="flex items-end gap-2 rounded-md border border-neutral-300 bg-white p-2 focus-within:border-[var(--clinic-primary)]">
          <textarea aria-label="Pergunta para NexaWi IA" placeholder="Pergunte sobre a clínica ou sobre o sistema..." value={draft} maxLength={400} disabled={busy}
            onChange={(event) => setDraft(event.target.value.slice(0, 400))}
            onKeyDown={(event) => { if (event.key === "Enter" && !event.shiftKey) { event.preventDefault(); submit(); } }}
            rows={2} className="min-h-16 min-w-0 flex-1 resize-y bg-transparent px-2 py-2 text-sm text-neutral-900 outline-none placeholder:text-neutral-400 disabled:opacity-60" />
          <button type="button" aria-label="Enviar pergunta" title="Enviar pergunta" onClick={() => submit()} disabled={busy || !draft.trim()}
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md bg-neutral-950 text-white disabled:opacity-40"><ArrowUp size={19} /></button>
        </div>
        <div className="mt-2 flex justify-end text-xs tabular-nums text-neutral-500">{draft.length}/400</div>
      </div> : null}
    </section>
  );
}
