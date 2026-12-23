"use client";

import { useEffect, useRef, useState } from "react";
import { ChevronDown, History, Trash2 } from "lucide-react";
import { pickConversationToOpen, sameMoment } from "@/lib/ai/conversation-view.mjs";

const POLL_MS = 3000;
const POLL_ATTEMPTS = 15;
// Quem clicou em "Nova conversa" não deve reencontrar a anterior ao voltar para a tela.
const startedFresh = new Set();

export function keepConversationFresh(scopeKey) {
  startedFresh.add(scopeKey);
}

async function request(path = "", options = {}) {
  const response = await fetch(`/api/ai/conversations${path}`, { credentials: "same-origin", cache: "no-store", ...options });
  if (response.status === 404) return null;
  if (!response.ok) throw new Error("AI_UNAVAILABLE");
  return response.json();
}

const load = async (id, signal) => (await request(`/${id}`, { signal }))?.conversation || null;
const dateFormat = new Intl.DateTimeFormat("pt-BR", { dateStyle: "short", timeStyle: "short" });

export function ConversationHistory({ scopeKey, locked, busy, waiting, active, version, onOpen, onRemoved, onGiveUp }) {
  const [state, setState] = useState({ enabled: false, conversations: [] });
  const [expanded, setExpanded] = useState(false);
  const [confirming, setConfirming] = useState(null);
  const [failure, setFailure] = useState("");
  const [working, setWorking] = useState(false);
  const autoOpenRef = useRef(true);
  const latest = useRef({});

  useEffect(() => { latest.current = { active, enabled: state.enabled, onOpen, onGiveUp }; });

  useEffect(() => {
    if (locked || busy) return undefined;
    const controller = new AbortController();
    (async () => {
      try {
        const next = await request("", { signal: controller.signal });
        if (controller.signal.aborted) return;
        setState(next);
        if (!next.enabled) return;
        const id = pickConversationToOpen({ conversations: next.conversations, active: latest.current.active,
          allowLatest: autoOpenRef.current && !startedFresh.has(scopeKey) });
        autoOpenRef.current = false;
        const conversation = id ? await load(id, controller.signal) : null;
        if (conversation && !controller.signal.aborted) latest.current.onOpen(conversation, { automatic: true });
      } catch {
        // Sem o histórico, a conversa atual continua funcionando.
      }
    })();
    return () => controller.abort();
  }, [busy, locked, scopeKey, version]);

  // A resposta que ficou pela metade quando a pessoa saiu da janela termina no servidor; aqui ela é buscada.
  useEffect(() => {
    if (!waiting || locked) return undefined;
    const controller = new AbortController();
    let timer = null;
    let attempts = 0;
    const poll = async () => {
      const { id, updatedAt } = latest.current.active;
      attempts += 1;
      const conversation = id ? await load(id, controller.signal).catch(() => null) : null;
      if (controller.signal.aborted) return;
      if (conversation && !sameMoment(conversation.updatedAt, updatedAt)) latest.current.onOpen(conversation, { automatic: false });
      else if (!id || !latest.current.enabled || attempts >= POLL_ATTEMPTS) latest.current.onGiveUp();
      else timer = setTimeout(poll, POLL_MS);
    };
    poll();
    return () => { controller.abort(); clearTimeout(timer); };
  }, [locked, waiting]);

  async function run(action) {
    setWorking(true);
    setFailure("");
    try {
      await action();
    } catch {
      setFailure("Não foi possível concluir agora. Tente novamente.");
    } finally {
      setWorking(false);
    }
  }

  const open = (id) => run(async () => {
    const conversation = await load(id);
    if (!conversation) throw new Error("AI_NOT_FOUND");
    startedFresh.delete(scopeKey);
    onOpen(conversation, { automatic: false });
    setExpanded(false);
  });

  const remove = (id) => {
    if (confirming !== id) { setConfirming(id); return; }
    run(async () => {
      await request(id === "all" ? "" : `/${id}`, { method: "DELETE" });
      setConfirming(null);
      setState((current) => ({ ...current, conversations: id === "all" ? [] : current.conversations.filter((item) => item.id !== id) }));
      if (id === "all" || active.id === id) onRemoved();
    });
  };

  if (locked || !state.enabled) return null;
  const { conversations } = state;
  return (
    <div className="border-b border-neutral-200 py-3">
      <button type="button" aria-expanded={expanded} aria-controls="ai-conversation-history" onClick={() => { setExpanded(!expanded); setConfirming(null); }}
        className="inline-flex min-h-10 items-center gap-2 rounded-md text-sm font-semibold text-neutral-700 hover:text-neutral-950">
        <History size={16} /> Conversas anteriores{conversations.length ? ` (${conversations.length})` : ""}
        <ChevronDown size={16} className={expanded ? "rotate-180" : ""} />
      </button>
      {expanded ? <div id="ai-conversation-history" className="mt-2">
        <p className="text-xs leading-5 text-neutral-500">Só você vê estas conversas. Cada uma é apagada 30 dias depois da última pergunta.</p>
        {conversations.length ? <ul className="mt-2 max-h-72 space-y-2 overflow-y-auto">
          {conversations.map((item) => <li key={item.id} className="flex items-center gap-2 rounded-md border border-neutral-200 bg-white px-3 py-2">
            <button type="button" disabled={working || busy} onClick={() => open(item.id)} aria-current={item.id === active.id ? "true" : undefined}
              className="min-h-10 min-w-0 flex-1 text-left disabled:opacity-60">
              <span className="block truncate text-sm font-medium text-neutral-900">{item.title}</span>
              <span className="block text-xs text-neutral-500">{dateFormat.format(new Date(item.updatedAt))}{item.id === active.id ? " · aberta agora" : ""}</span>
            </button>
            <button type="button" disabled={working || busy} onClick={() => remove(item.id)} aria-label={`${confirming === item.id ? "Confirmar: apagar" : "Apagar"} conversa ${item.title}`}
              className="inline-flex min-h-10 shrink-0 items-center gap-1 rounded-md px-2 text-xs font-semibold text-red-700 hover:bg-red-50 disabled:opacity-60">
              <Trash2 size={15} />{confirming === item.id ? "Confirmar" : "Apagar"}
            </button>
          </li>)}
        </ul> : <p className="mt-2 text-sm text-neutral-600">Nenhuma conversa salva ainda.</p>}
        {conversations.length > 1 ? <button type="button" disabled={working || busy} onClick={() => remove("all")}
          className="mt-3 min-h-10 text-xs font-semibold text-red-700 hover:underline disabled:opacity-60">{confirming === "all" ? "Confirmar: apagar todas as conversas" : "Apagar todas"}</button> : null}
        {failure ? <p role="alert" className="mt-2 text-sm text-red-700">{failure}</p> : null}
      </div> : null}
    </div>
  );
}
