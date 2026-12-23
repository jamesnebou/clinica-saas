import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { runInNewContext } from "node:vm";

const require = createRequire(import.meta.url);
const ts = require("typescript");
const source = ts.transpileModule(readFileSync(new URL("../src/app/dashboard/ia/chat-panel.js", import.meta.url), "utf8"), {
  fileName: "chat-panel.jsx", compilerOptions: { jsx: ts.JsxEmit.ReactJSX, module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText;

function target() {
  const listeners = new Map();
  return {
    addEventListener(name, listener) { if (!listeners.has(name)) listeners.set(name, new Set()); listeners.get(name).add(listener); },
    removeEventListener(name, listener) { listeners.get(name)?.delete(listener); },
    dispatch(name) { for (const listener of listeners.get(name) || []) listener(); },
  };
}

function deferred() {
  let resolve;
  let reject;
  const promise = new Promise((yes, no) => { resolve = yes; reject = no; });
  return { promise, resolve, reject };
}

function children(node) {
  if (Array.isArray(node)) return node.flatMap(children);
  if (!node || typeof node !== "object") return [];
  if (typeof node.type === "function") return children(node.type(node.props));
  return [node, ...children(node.props?.children)];
}

function text(node) {
  if (Array.isArray(node)) return node.map(text).join("");
  if (node === null || node === undefined || typeof node === "boolean") return "";
  if (typeof node !== "object") return String(node);
  if (typeof node.type === "function") return text(node.type(node.props));
  return text(node.props?.children);
}

function createChat(scopeKey = "user-a:clinic-a", memory = { read: () => null, save() {}, clear() {} }) {
  let historyProps = null;
  const fresh = [];
  let ids = 0;
  const document = { ...target(), hidden: false };
  const window = target();
  const requests = [];
  const hooks = [];
  let cursor = 0;
  let dirty = false;
  let mounted = true;
  let updatesAfterUnmount = 0;
  let tree;
  let currentScope = scopeKey;
  const jsx = (type, props, key) => ({ type, props: props || {}, key });
  const react = {
    useCallback(callback, deps) {
      const index = cursor++;
      if (!hooks[index] || deps.some((value, i) => value !== hooks[index].deps[i])) hooks[index] = { kind: "callback", value: callback, deps };
      return hooks[index].value;
    },
    useState(initial) {
      const index = cursor++;
      if (!hooks[index]) hooks[index] = { kind: "state", value: initial };
      return [hooks[index].value, (value) => {
        if (!mounted) { updatesAfterUnmount++; return; }
        hooks[index].value = typeof value === "function" ? value(hooks[index].value) : value;
        dirty = true;
      }];
    },
    useRef(initial) {
      const index = cursor++;
      if (!hooks[index]) hooks[index] = { kind: "ref", value: { current: initial } };
      return hooks[index].value;
    },
    useEffect(effect, deps) {
      const index = cursor++;
      if (!hooks[index]) hooks[index] = { kind: "effect", deps: null, cleanup: null };
      const hook = hooks[index];
      if (!hook.deps || deps.some((value, i) => value !== hook.deps[i])) hook.pending = { effect, deps };
    },
  };
  const exports = {};
  runInNewContext(source, {
    exports, document, window, crypto: { randomUUID: () => `conversation-${++ids}` }, AbortController, Intl, URLSearchParams,
    fetch: (url, options) => { const pending = deferred(); requests.push({ url, options, pending }); return pending.promise; },
    require(specifier) {
      if (specifier === "react") return react;
      if (specifier === "react/jsx-runtime") return { jsx, jsxs: jsx, Fragment: "fragment" };
      if (specifier === "lucide-react") return Object.fromEntries(["ArrowUp", "Bot", "LoaderCircle", "RotateCcw", "Sparkles"].map((name) => [name, name]));
      if (specifier === "next/link") return { __esModule: true, default: "a" };
      if (specifier === "./conversation-memory") return { useClinicAiConversationMemory: () => memory };
      if (specifier === "./conversation-history") return { ConversationHistory: (props) => { historyProps = props; return null; }, keepConversationFresh: (key) => fresh.push(key) };
      throw new Error(`Unexpected import: ${specifier}`);
    },
  });
  function render(scope = currentScope) {
    currentScope = scope;
    do {
      dirty = false;
      cursor = 0;
      tree = exports.ClinicChatPanel({ scopeKey: currentScope });
      for (const hook of hooks) if (hook?.pending) {
        hook.cleanup?.();
        const { effect, deps } = hook.pending;
        hook.pending = null;
        hook.deps = deps;
        hook.cleanup = effect();
      }
    } while (dirty);
    return tree;
  }
  function find(predicate) {
    const match = children(tree).find(predicate);
    assert.ok(match, "expected UI element exists");
    return match;
  }
  function button(label) { return find((node) => node.type === "button" && (text(node).includes(label) || node.props?.["aria-label"] === label)); }
  function unmount() { mounted = false; for (const hook of hooks) if (hook?.kind === "effect") hook.cleanup?.(); }
  render();
  return { render, find, button, unmount, document, window, requests, fresh,
    get history() { children(tree); return historyProps; },
    get text() { return text(tree); }, get updatesAfterUnmount() { return updatesAfterUnmount; } };
}

async function finish(chat, index, body, status = 200) {
  chat.requests[index].pending.resolve({ ok: status >= 200 && status < 300, status, json: async () => body });
  await new Promise((resolve) => setImmediate(resolve));
  chat.render();
}

const memory = { scopeKey: "a".repeat(64), periodKey: "last_30_days", turns: [{ question: "Como foi meu mês até agora?", answer: "Acompanhe a agenda." }] };
const analysis = { type: "answer", lastIntent: null, sources: ["agenda"], confirmed: [{ label: "Agendamentos", value: 12, kind: "count" }],
  message: "Acompanhe a agenda.", period: { key: "last_30_days", label: "Últimos 30 dias" }, screen: { label: "Agenda", href: "/dashboard/agenda" }, memory };
const agenda = { type: "agenda_details", lastIntent: "agenda_details", sources: ["agenda"], period: { startDate: "2026-11-04", endDate: "2026-11-05" },
  agendaContext: { startDate: "2026-11-04", endDate: "2026-11-05", status: null, mode: "list" },
  days: [{ date: "2026-11-04", label: "Hoje", total: 1 }, { date: "2026-11-05", label: "Amanhã", total: 1 }],
  appointments: [{ date: "2026-11-04", time: "09:00", client: "Ana Silva", procedures: ["Limpeza"], professional: "Lia", status: "agendado" }],
  total: 2, hasMore: true, page: 0, mode: "list" };

test("answer renders text, confirmed numbers and a link to the screen; how-to answers show only the text", async () => {
  const chat = createChat();
  const action = chat.button("Como foi meu mês até agora?").props.onClick();
  await finish(chat, 0, analysis);
  await action;
  assert.match(chat.text, /Acompanhe a agenda\..*Números do sistema · Últimos 30 dias.*Agendamentos12/);
  assert.equal(chat.find((node) => node.type === "a").props.href, "/dashboard/agenda");
  chat.unmount();
  const guide = createChat();
  const ask = guide.button("Como cadastro um novo cliente?").props.onClick();
  await finish(guide, 0, { ...analysis, message: "Preencha o cadastro e salve.", confirmed: [], period: null, screen: null, sources: [] });
  await ask;
  assert.match(guide.text, /Preencha o cadastro/);
  assert.doesNotMatch(guide.text, /Números do sistema|Abrir /);
  guide.unmount();
});

test("agenda answer shows days and paginates without model text or client-provided IDs", async () => {
  const chat = createChat();
  chat.find((node) => node.type === "textarea").props.onChange({ target: { value: "Quais clientes tenho hoje e amanhã?" } });
  chat.render();
  const first = chat.button("Enviar pergunta").props.onClick();
  await finish(chat, 0, agenda);
  await first;
  assert.match(chat.text, /Hoje 1 agendamento/);
  assert.match(chat.text, /Ana Silva/);
  assert.doesNotMatch(chat.text, /Leitura gerencial|Próximos passos/);
  const more = chat.button("Mostrar mais agendamentos").props.onClick();
  const body = JSON.parse(chat.requests[1].options.body);
  assert.equal(body.lastIntent, "agenda_details");
  assert.equal(body.agendaPage, 1);
  assert.deepEqual(body.agendaContext, agenda.agendaContext);
  assert.equal(Object.hasOwn(body, "clinicId"), false);
  await finish(chat, 1, { ...agenda, appointments: [{ date: "2026-11-05", time: "10:00", client: "Bia Lima", procedures: ["Drenagem"], professional: null, status: "confirmado" }], hasMore: false, page: 1 });
  await more;
  assert.match(chat.text, /Bia Lima/);
  assert.match(chat.text, /Ana Silva/);
  chat.render("user-b:clinic-b");
  assert.doesNotMatch(chat.text, /Ana Silva|Bia Lima/);
  chat.unmount();
});

test("suggestion sends manually, renders confirmed metrics and keeps temporary history for follow-up", async () => {
  const chat = createChat();
  assert.equal(chat.requests.length, 0);
  const first = chat.button("Como foi meu mês até agora?").props.onClick();
  assert.equal(chat.requests.length, 1);
  assert.equal(chat.requests[0].url, "/api/ai/chat");
  assert.equal(JSON.parse(chat.requests[0].options.body).lastIntent, null);
  await finish(chat, 0, analysis);
  await first;
  assert.match(chat.text, /Agendamentos12/);
  assert.match(chat.text, /Acompanhe a agenda/);
  const textarea = chat.find((node) => node.type === "textarea");
  textarea.props.onChange({ target: { value: "Explique melhor essa tendência" } });
  chat.render();
  let prevented = false;
  chat.find((node) => node.type === "textarea").props.onKeyDown({ key: "Enter", shiftKey: true, preventDefault() { prevented = true; } });
  assert.equal(chat.requests.length, 1);
  assert.equal(prevented, false);
  const second = chat.find((node) => node.type === "textarea").props.onKeyDown({ key: "Enter", shiftKey: false, preventDefault() { prevented = true; } });
  assert.equal(prevented, true);
  assert.equal(chat.requests.length, 2);
  assert.deepEqual(JSON.parse(chat.requests[1].options.body).memory, memory);
  await finish(chat, 1, { ...analysis, message: "Detalhamento limitado à agenda." });
  await second;
  assert.match(chat.text, /Detalhamento limitado à agenda/);
  assert.match(chat.text, /Como foi meu mês até agora?/);
  chat.unmount();
});

test("new conversation and period change clear history without automatic generation", async () => {
  const chat = createChat();
  const action = chat.button("Como foi meu mês até agora?").props.onClick();
  await finish(chat, 0, analysis);
  await action;
  chat.button("Nova conversa").props.onClick();
  chat.render();
  assert.doesNotMatch(chat.text, /Acompanhe a agenda/);
  assert.equal(chat.requests.length, 1);
  chat.button("7 dias").props.onClick();
  chat.render();
  assert.equal(chat.requests.length, 1);
  const next = chat.button("Como foi meu mês até agora?").props.onClick();
  const sent = JSON.parse(chat.requests[1].options.body);
  assert.equal(sent.days, 7);
  assert.equal(sent.lastIntent, null);
  await finish(chat, 1, analysis);
  await next;
  chat.unmount();
});

test("authorization clears history while recoverable failures preserve it without leaking details", async () => {
  for (const failure of [401, 403, 503, "network", "partial"]) {
    const chat = createChat();
    const first = chat.button("Como foi meu mês até agora?").props.onClick();
    await finish(chat, 0, analysis);
    await first;
    chat.find((node) => node.type === "textarea").props.onChange({ target: { value: "Como vai a agenda?" } });
    chat.render();
    const retry = chat.button("Enviar pergunta").props.onClick();
    if (failure === "network") chat.requests[1].pending.reject(new Error("private-network-detail"));
    else await finish(chat, 1, failure === "partial" ? { type: "answer", confirmed: [] } : { error: failure === 403 ? "AI_FORBIDDEN" : "AI_UNAVAILABLE" }, failure === "partial" ? 200 : failure);
    await retry;
    chat.render();
    if (failure === 401 || failure === 403) assert.doesNotMatch(chat.text, /Acompanhe a agenda/);
    else assert.match(chat.text, /Acompanhe a agenda/);
    assert.doesNotMatch(chat.text, /private-network-detail/);
    assert.match(chat.text, failure === 403 ? /Sua sessão ou permissão mudou/ : /Não foi possível responder/);
    chat.unmount();
  }
});

test("scope changes and stale responses cannot restore another tenant's messages", async () => {
  const chat = createChat();
  const first = chat.button("Como foi meu mês até agora?").props.onClick();
  await finish(chat, 0, analysis);
  await first;
  chat.find((node) => node.type === "textarea").props.onChange({ target: { value: "Explique melhor" } });
  chat.render();
  const pending = chat.button("Enviar pergunta").props.onClick();
  chat.render("user-a:clinic-b");
  assert.doesNotMatch(chat.text, /Acompanhe a agenda/);
  assert.equal(chat.requests[1].options.signal.aborted, true);
  await finish(chat, 1, { ...analysis, message: "LATE_OLD_TENANT" });
  await pending;
  assert.doesNotMatch(chat.text, /LATE_OLD_TENANT/);
  chat.render("user-b:clinic-b");
  chat.render("user-a:clinic-a");
  assert.doesNotMatch(chat.text, /Acompanhe a agenda/);
  chat.unmount();
});

test("tab switch and blur hide content until read-only session revalidation", async () => {
  for (const [hide, reveal] of [["visibilitychange", "visibilitychange"], ["pagehide", "pageshow"], ["blur", "focus"]]) {
    const chat = createChat();
    const action = chat.button("Como foi meu mês até agora?").props.onClick();
    await finish(chat, 0, analysis);
    await action;
    if (hide === "visibilitychange") chat.document.hidden = true;
    (hide === "visibilitychange" ? chat.document : chat.window).dispatch(hide);
    chat.render();
    assert.doesNotMatch(chat.text, /Acompanhe a agenda/);
    assert.equal(chat.requests.length, 1);
    if (reveal === "visibilitychange") chat.document.hidden = false;
    (reveal === "visibilitychange" ? chat.document : chat.window).dispatch(reveal);
    chat.render();
    assert.equal(chat.requests[1].url, "/api/ai/session?source=agenda");
    assert.equal(chat.requests[1].options.method, "GET");
    assert.equal(chat.requests[1].options.cache, "no-store");
    assert.doesNotMatch(chat.text, /Acompanhe a agenda/);
    await finish(chat, 1, { scopeKey: "user-a:clinic-a" });
    assert.match(chat.text, /Acompanhe a agenda/);
    chat.unmount();
  }
});

test("failed or changed-session revalidation erases sensitive history and context", async () => {
  for (const [body, status] of [[{ scopeKey: "user-b:clinic-b" }, 200], [{ error: "AI_FORBIDDEN" }, 403], [{ error: "AI_UNAVAILABLE" }, 503]]) {
    const chat = createChat();
    const action = chat.button("Como foi meu mês até agora?").props.onClick();
    await finish(chat, 0, analysis);
    await action;
    chat.window.dispatch("blur");
    chat.render();
    chat.window.dispatch("focus");
    await finish(chat, 1, body, status);
    assert.doesNotMatch(chat.text, /Acompanhe a agenda/);
    const next = chat.button("Como foi meu mês até agora?").props.onClick();
    assert.equal(JSON.parse(chat.requests[2].options.body).lastIntent, null);
    await finish(chat, 2, analysis);
    await next;
    chat.unmount();
  }
});

test("late chat and verification responses cannot reveal data after a focus or scope change", async () => {
  const chat = createChat();
  const first = chat.button("Como foi meu mês até agora?").props.onClick();
  chat.window.dispatch("blur");
  chat.render();
  assert.equal(chat.requests[0].options.signal.aborted, true);
  chat.window.dispatch("focus");
  chat.render();
  chat.render("user-b:clinic-b");
  assert.equal(chat.requests[1].options.signal.aborted, true);
  await finish(chat, 0, { ...analysis, message: "LATE_PATIENT_DATA" });
  await first;
  await finish(chat, 1, { scopeKey: "user-a:clinic-a" });
  assert.doesNotMatch(chat.text, /LATE_PATIENT_DATA/);
  chat.unmount();
});

test("unmount aborts pending requests without updating state", async () => {
  const chat = createChat();
  const pending = chat.button("Como foi meu mês até agora?").props.onClick();
  chat.unmount();
  assert.equal(chat.requests[0].options.signal.aborted, true);
  await finish(chat, 0, analysis);
  await pending;
  assert.equal(chat.updatesAfterUnmount, 0);
});

test("rapid duplicate send starts only one request", async () => {
  const chat = createChat();
  const send = chat.button("Como foi meu mês até agora?").props.onClick;
  const first = send();
  const second = send();
  assert.equal(chat.requests.length, 1);
  await finish(chat, 0, analysis);
  await Promise.all([first, second]);
  chat.unmount();
});

test("navigation to agenda and finance restores a bounded conversation only after session revalidation", async () => {
  let saved = null;
  const memory = { read: () => saved, save: (value) => { saved = value; }, clear: () => { saved = null; } };
  const first = createChat("user-a:clinic-a", memory);
  const request = first.button("Como foi meu mês até agora?").props.onClick();
  await finish(first, 0, agenda);
  await request;
  assert.match(first.text, /Ana Silva/);
  first.unmount();

  for (const route of ["Agenda", "Financeiro"]) {
    const returned = createChat("user-a:clinic-a", memory);
    assert.doesNotMatch(returned.text, /Ana Silva/, `${route}: hidden before verification`);
    await Promise.resolve();
    assert.equal(returned.requests[0].url, "/api/ai/session?source=agenda");
    await finish(returned, 0, { scopeKey: "user-a:clinic-a" });
    assert.match(returned.text, /Ana Silva/, `${route}: restored after verification`);
    returned.find((node) => node.type === "textarea").props.onChange({ target: { value: "E amanhã?" } });
    returned.render();
    const followUp = returned.button("Enviar pergunta").props.onClick();
    const body = JSON.parse(returned.requests[1].options.body);
    assert.equal(body.lastIntent, "agenda_details");
    assert.deepEqual(body.agendaContext, agenda.agendaContext);
    await finish(returned, 1, agenda);
    await followUp;
    returned.unmount();
  }
});

test("invalid session discards saved conversation before it can be displayed", async () => {
  let saved = null;
  const memory = { read: () => saved, save: (value) => { saved = value; }, clear: () => { saved = null; } };
  const original = createChat("user-a:clinic-a", memory);
  const action = original.button("Como foi meu mês até agora?").props.onClick();
  await finish(original, 0, analysis);
  await action;
  original.unmount();
  const returned = createChat("user-a:clinic-a", memory);
  assert.doesNotMatch(returned.text, /Acompanhe a agenda/);
  await Promise.resolve();
  await finish(returned, 0, { error: "AI_FORBIDDEN" }, 403);
  assert.doesNotMatch(returned.text, /Acompanhe a agenda/);
  assert.equal(saved, null);
  returned.unmount();
});

test("revoked module permission prevents restoring a mixed-source conversation", async () => {
  let saved = null;
  const memory = { read: () => saved, save: (value) => { saved = value; }, clear: () => { saved = null; } };
  const original = createChat("user-a:clinic-a", memory);
  const first = original.button("Como foi meu mês até agora?").props.onClick();
  await finish(original, 0, analysis);
  await first;
  original.find((node) => node.type === "textarea").props.onChange({ target: { value: "Entender meu financeiro" } });
  original.render();
  const second = original.button("Enviar pergunta").props.onClick();
  await finish(original, 1, { ...analysis, sources: ["financeiro"],
    message: "Revise o financeiro." });
  await second;
  assert.deepEqual(Array.from(saved.usedSources), ["agenda", "financeiro"]);
  original.unmount();

  const returned = createChat("user-a:clinic-a", memory);
  await Promise.resolve();
  assert.equal(returned.requests[0].url, "/api/ai/session?source=agenda&source=financeiro");
  assert.doesNotMatch(returned.text, /Revise o financeiro/);
  await finish(returned, 0, { error: "AI_FORBIDDEN" }, 403);
  assert.equal(saved, null);
  assert.doesNotMatch(returned.text, /Revise o financeiro|Acompanhe a agenda/);
  returned.unmount();
});

test("restored chat remains private on tab switch and new conversation clears retained context", async () => {
  let saved = null;
  const memory = { read: () => saved, save: (value) => { saved = value; }, clear: () => { saved = null; } };
  const original = createChat("user-a:clinic-a", memory);
  const first = original.button("Como foi meu mês até agora?").props.onClick();
  await finish(original, 0, agenda);
  await first;
  original.unmount();

  const returned = createChat("user-a:clinic-a", memory);
  await Promise.resolve();
  await finish(returned, 0, { scopeKey: "user-a:clinic-a" });
  assert.match(returned.text, /Ana Silva/);
  returned.document.hidden = true;
  returned.document.dispatch("visibilitychange");
  returned.render();
  assert.doesNotMatch(returned.text, /Ana Silva/);
  returned.document.hidden = false;
  returned.document.dispatch("visibilitychange");
  assert.doesNotMatch(returned.text, /Ana Silva/);
  await finish(returned, 1, { scopeKey: "user-a:clinic-a" });
  assert.match(returned.text, /Ana Silva/);

  returned.button("Nova conversa").props.onClick();
  returned.render();
  assert.equal(saved, null);
  assert.doesNotMatch(returned.text, /Ana Silva/);
  const followUp = returned.button("Como foi meu mês até agora?").props.onClick();
  const body = JSON.parse(returned.requests[2].options.body);
  assert.equal(body.lastIntent, null);
  assert.equal(body.agendaContext, null);
  await finish(returned, 2, analysis);
  await followUp;
  returned.unmount();
});

test("route exit aborts pending chat without retaining an unanswered question", async () => {
  let saved = null;
  const memory = { read: () => saved, save: (value) => { saved = value; }, clear: () => { saved = null; } };
  const chat = createChat("user-a:clinic-a", memory);
  const action = chat.button("Como foi meu mês até agora?").props.onClick();
  chat.render();
  chat.unmount();
  assert.equal(chat.requests[0].options.signal.aborted, true);
  await finish(chat, 0, analysis);
  await action;
  assert.equal(saved, null);
});

const savedConversation = { id: "conversation-saved", updatedAt: "2026-12-23T10:00:00.000Z", sources: ["agenda"], memory,
  messages: [{ id: 1, role: "user", text: "Pergunta antiga" }, { id: 2, role: "assistant", local: false, text: "Resposta antiga" }] };

test("each conversation keeps one id until a new one starts", async () => {
  const chat = createChat();
  const ask = async (index) => {
    const action = chat.button("Enviar pergunta").props.onClick();
    await finish(chat, index, { ...analysis, conversation: { id: JSON.parse(chat.requests[index].options.body).conversationId, updatedAt: `2026-12-23T10:0${index}:00.000Z` } });
    await action;
    return JSON.parse(chat.requests[index].options.body).conversationId;
  };
  const type = () => { chat.find((node) => node.type === "textarea").props.onChange({ target: { value: "Como foi meu mês?" } }); chat.render(); };
  type();
  assert.equal(await ask(0), "conversation-1");
  assert.equal(chat.history.active.updatedAt, "2026-12-23T10:00:00.000Z");
  assert.equal(chat.history.version, 1);
  type();
  assert.equal(await ask(1), "conversation-1");
  chat.button("Nova conversa").props.onClick();
  chat.render();
  assert.equal(chat.history.active.id, null);
  assert.deepEqual(chat.fresh, ["user-a:clinic-a"]);
  type();
  assert.equal(await ask(2), "conversation-2");
  chat.unmount();
});

test("a saved conversation reopens with its context, but never over one already started or while hidden", async () => {
  const chat = createChat();
  chat.history.onOpen(savedConversation, { automatic: true });
  chat.render();
  assert.match(chat.text, /Pergunta antiga.*Resposta antiga/);
  chat.find((node) => node.type === "textarea").props.onChange({ target: { value: "E agora?" } });
  chat.render();
  const action = chat.button("Enviar pergunta").props.onClick();
  const body = JSON.parse(chat.requests[0].options.body);
  assert.equal(body.conversationId, "conversation-saved");
  assert.deepEqual(body.memory, memory);
  await finish(chat, 0, analysis);
  await action;
  chat.history.onOpen({ ...savedConversation, id: "other", messages: [{ id: 1, role: "user", text: "Outra conversa" }] }, { automatic: true });
  chat.render();
  assert.doesNotMatch(chat.text, /Outra conversa/);
  chat.window.dispatch("blur");
  chat.render();
  assert.equal(chat.history.locked, true);
  chat.history.onOpen(savedConversation, { automatic: false });
  chat.render();
  assert.doesNotMatch(chat.text, /Pergunta antiga/);
  chat.unmount();
});

test("an answer interrupted by leaving the window is recovered from the history", async () => {
  const chat = createChat();
  const action = chat.button("Como foi meu mês até agora?").props.onClick();
  chat.render();
  chat.window.dispatch("blur");
  chat.render();
  chat.window.dispatch("focus");
  await finish(chat, 1, { scopeKey: "user-a:clinic-a" });
  assert.equal(chat.history.waiting, true);
  assert.match(chat.text, /Pensando na resposta/);
  chat.history.onOpen({ ...savedConversation, id: chat.history.active.id }, { automatic: false });
  chat.render();
  assert.equal(chat.history.waiting, false);
  assert.match(chat.text, /Resposta antiga/);
  await finish(chat, 0, analysis);
  await action;
  chat.unmount();

  const lost = createChat();
  const pending = lost.button("Como foi meu mês até agora?").props.onClick();
  lost.window.dispatch("blur");
  lost.window.dispatch("focus");
  await finish(lost, 1, { scopeKey: "user-a:clinic-a" });
  lost.history.onGiveUp();
  lost.render();
  assert.match(lost.text, /interrompida/);
  await finish(lost, 0, analysis);
  await pending;
  lost.unmount();
});
