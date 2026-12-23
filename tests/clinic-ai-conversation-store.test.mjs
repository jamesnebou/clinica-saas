import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { buildStoredExchange, createConversationStore, purgeExpiredConversations } from "../src/lib/ai/conversation-store.mjs";
import { pickConversationToOpen } from "../src/lib/ai/conversation-view.mjs";

const ID = "11111111-1111-4111-8111-111111111111";
const OTHER = "22222222-2222-4222-8222-222222222222";
const DAY = 86_400_000;
const start = Date.parse("2026-12-23T12:00:00.000Z");
const answer = (message = "Foram 3 faltas.", extra = {}) => ({ type: "answer", message, sources: ["agenda"], ...extra });

function database() {
  const tables = { ai_conversations: [], ai_conversation_messages: [] };
  let serial = 0;
  const from = (name) => {
    const filters = [];
    let mode = "select"; let values = null; let single = false; let order = null; let limit = Infinity;
    const query = {
      select() { return query; },
      insert(rows) { mode = "insert"; values = [].concat(rows); return query; },
      update(next) { mode = "update"; values = next; return query; },
      delete() { mode = "delete"; return query; },
      eq(key, value) { filters.push((row) => row[key] === value); return query; },
      gt(key, value) { filters.push((row) => row[key] > value); return query; },
      lte(key, value) { filters.push((row) => row[key] <= value); return query; },
      order(key, { ascending }) { order = (a, b) => (a[key] < b[key] ? -1 : 1) * (ascending ? 1 : -1); return query; },
      limit(value) { limit = value; return query; },
      maybeSingle() { single = true; return query; },
      then(resolve) {
        const match = (row) => filters.every((filter) => filter(row));
        if (mode === "insert") {
          if (name === "ai_conversations" && values.some((row) => tables[name].some((item) => item.id === row.id))) return resolve({ data: null, error: { code: "23505" } });
          tables[name].push(...structuredClone(values).map((row) => ({ id: ++serial, ...row })));
        } else if (mode === "update") tables[name].filter(match).forEach((row) => Object.assign(row, structuredClone(values)));
        else if (mode === "delete") tables[name] = tables[name].filter((row) => !match(row));
        let data = structuredClone(tables[name].filter(match));
        if (order) data = data.sort(order);
        data = data.slice(0, limit);
        return resolve({ data: single ? data[0] || null : data, error: null });
      },
    };
    return query;
  };
  return { from, tables };
}

test("only the owner, in the same clinic, can see, continue or delete a conversation", async () => {
  const client = database();
  const as = (userId, clinicId) => createConversationStore({ client, userId, clinicId, now: () => new Date(start) });
  const owner = as("ana", "a");
  await owner.save({ id: ID, question: "Quantas faltas eu tive?", result: answer() });
  await owner.save({ id: ID, question: "E o financeiro?", result: answer("Entraram R$ 10,00.", { sources: ["financeiro"] }) });
  const opened = await owner.open(ID, () => true);
  assert.deepEqual(opened.messages.map((item) => item.text), ["Quantas faltas eu tive?", "Foram 3 faltas.", "E o financeiro?", "Entraram R$ 10,00."]);
  assert.deepEqual(opened.sources, ["agenda", "financeiro"]);
  assert.equal(opened.title, "Quantas faltas eu tive?");
  for (const intruder of [as("bia", "a"), as("ana", "b")]) {
    assert.deepEqual(await intruder.list(() => true), []);
    assert.equal(await intruder.open(ID, () => true), null);
    await assert.rejects(intruder.save({ id: ID, question: "Invasão?", result: answer() }), /AI_HISTORY_UNAVAILABLE/);
    await intruder.remove(ID);
    await intruder.removeAll();
  }
  assert.equal((await owner.open(ID, () => true)).messages.length, 4);
  await owner.remove(ID);
  assert.equal(await owner.open(ID, () => true), null);
});

test("a conversation disappears when one of its areas is no longer allowed", async () => {
  const store = createConversationStore({ client: database(), userId: "ana", clinicId: "a", now: () => new Date(start) });
  await store.save({ id: ID, question: "Quanto entrou?", result: answer("Entraram R$ 10,00.", { sources: ["agenda", "financeiro"] }) });
  const withoutFinance = (sources) => !sources.includes("financeiro");
  assert.deepEqual(await store.list(withoutFinance), []);
  assert.equal(await store.open(ID, withoutFinance), null);
  assert.equal((await store.list(() => true)).length, 1);
});

test("conversations expire 30 days after the last question and are purged", async () => {
  const client = database();
  let time = start;
  const store = createConversationStore({ client, userId: "ana", clinicId: "a", now: () => new Date(time) });
  await store.save({ id: ID, question: "Primeira pergunta?", result: answer() });
  await store.save({ id: OTHER, question: "Outra conversa?", result: answer() });
  time += 20 * DAY;
  await store.save({ id: ID, question: "Segunda pergunta?", result: answer() });
  time += 11 * DAY;
  assert.deepEqual((await store.list(() => true)).map((item) => item.id), [ID]);
  assert.equal(await store.open(OTHER, () => true), null);
  await purgeExpiredConversations(client, new Date(time));
  assert.deepEqual(client.tables.ai_conversations.map((item) => item.id), [ID]);
});

test("personal, health and client data stay out of the history", () => {
  for (const question of ["O CPF é 123.456.789-09", "Ligue para 77 99999-1234", "Qual a dosagem do remédio?"]) assert.equal(buildStoredExchange({ question, result: answer() }), null);
  assert.equal(buildStoredExchange({ question: "Contato?", result: answer("Escreva para ana@example.invalid") }), null);
  const agenda = { type: "agenda_details", sources: ["agenda", "clientes"], page: 0, appointments: [{ client: "Ana Silva", time: "09:00" }] };
  assert.doesNotMatch(JSON.stringify(buildStoredExchange({ question: "Quem eu atendo hoje?", result: agenda })), /Ana Silva|09:00/);
  assert.equal(buildStoredExchange({ question: "Me mostre mais", result: { ...agenda, page: 1 } }), null);
  const { memory } = buildStoredExchange({ question: "Quem atende mais?", result: answer("Lia.", { memory: { scopeKey: "x", periodKey: null, turns: [{ question: "Quem?", answer: "{{prof_1}}" }] } }) });
  assert.equal(memory.turns[0].answer, "[dado]");
});

test("the screen reopens the current or the latest recent conversation only when it should", () => {
  const conversations = [{ id: ID, updatedAt: "2026-12-23T11:00:00+00:00" }, { id: OTHER, updatedAt: "2026-12-20T11:00:00+00:00" }];
  const pick = (options) => pickConversationToOpen({ conversations, active: { id: null }, allowLatest: true, now: start, ...options });
  assert.equal(pick({}), ID);
  assert.equal(pick({ allowLatest: false }), null);
  assert.equal(pick({ now: start + DAY }), null);
  assert.equal(pick({ active: { id: ID, updatedAt: "2026-12-23T11:00:00.000Z" } }), null);
  assert.equal(pick({ active: { id: ID, updatedAt: "2026-12-23T10:00:00.000Z" } }), ID);
  assert.equal(pick({ active: { id: "new", updatedAt: null } }), null);
});

test("tables are closed to the browser and the shared demo login never stores anything", () => {
  const sql = readFileSync(new URL("../supabase/migrations/20261224100000_ai_conversation_history.sql", import.meta.url), "utf8");
  for (const table of ["ai_conversations", "ai_conversation_messages"]) {
    assert.match(sql, new RegExp(`alter table public\\.${table} enable row level security`));
    assert.match(sql, new RegExp(`revoke all on public\\.${table} from public, anon, authenticated`));
  }
  assert.doesNotMatch(sql, /grant [^;]+ to (?:anon|authenticated)/);
  assert.match(readFileSync(new URL("../src/lib/ai/conversation-access.js", import.meta.url), "utf8"), /if \(isDemoLoginEmail\(user\.email\)\) return null;/);
  assert.match(readFileSync(new URL("../src/app/api/cron/finance-recurring/route.js", import.meta.url), "utf8"), /purgeExpiredConversations\(supabaseAdmin\)\.catch/);
});
