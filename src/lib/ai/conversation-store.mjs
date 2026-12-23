import { blockedChatQuestion, containsPersonalData } from "./chat-privacy.mjs";

export const CONVERSATION_RETENTION_DAYS = 30;
const LIST_LIMIT = 30;
const MESSAGE_LIMIT = 60;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const AGENDA_NOTE = "Mostrei aqui os agendamentos pedidos. Por privacidade, nomes e horários não ficam salvos no histórico. Pergunte de novo para ver a agenda atualizada.";

export function isConversationId(value) {
  return typeof value === "string" && UUID.test(value);
}

// Só vai para o histórico o que pode ficar guardado: perguntas com dado pessoal ou de saúde ficam de fora,
// e a lista de agendamentos vira um aviso, sem nomes de clientes.
export function buildStoredExchange({ question, result }) {
  const text = String(question || "").trim().slice(0, 400);
  if (!text || blockedChatQuestion(text)) return null;
  const sources = Array.isArray(result?.sources) ? result.sources : [];
  if (result?.type === "agenda_details") {
    if (result.page) return null;
    return { question: text, sources: [...new Set(["agenda", ...sources])], memory: null, answer: { text: AGENDA_NOTE, local: false } };
  }
  if (!["answer", "local"].includes(result?.type) || typeof result.message !== "string" || containsPersonalData(result.message)) return null;
  // Os marcadores de profissionais dependem da ordem da equipe no dia; não podem ser reaproveitados depois.
  const memory = result.memory ? { ...result.memory, turns: result.memory.turns.map((turn) => ({
    question: turn.question.replace(/\{\{[^}]*\}\}/g, "[dado]"), answer: turn.answer.replace(/\{\{[^}]*\}\}/g, "[dado]"),
  })) } : null;
  return { question: text, sources, memory, answer: {
    text: result.message, local: !sources.length,
    ...(result.confirmed?.length ? { confirmed: result.confirmed, period: result.period || null } : {}),
    ...(result.screen ? { screen: result.screen } : {}),
  } };
}

function check({ error }) {
  if (error) throw Object.assign(new Error("AI_HISTORY_UNAVAILABLE"), { code: error.code });
}

export function createConversationStore({ client, userId, clinicId, now = () => new Date() }) {
  if (!userId || !clinicId) throw new Error("AI_FORBIDDEN");
  const own = (query) => query.eq("user_id", userId).eq("clinica_id", clinicId);
  const table = () => client.from("ai_conversations");
  const active = (query) => own(query).gt("expires_at", now().toISOString());

  async function find(id, columns) {
    if (!isConversationId(id)) return null;
    const result = await active(table().select(columns)).eq("id", id).maybeSingle();
    check(result);
    return result.data;
  }

  return {
    async save({ id, question, result }) {
      const exchange = isConversationId(id) ? buildStoredExchange({ question, result }) : null;
      if (!exchange) return null;
      const updatedAt = now().toISOString();
      const expiresAt = new Date(now().getTime() + CONVERSATION_RETENTION_DAYS * 86_400_000).toISOString();
      const existing = await find(id, "id, sources");
      if (existing) {
        check(await active(table().update({ updated_at: updatedAt, expires_at: expiresAt,
          sources: [...new Set([...existing.sources, ...exchange.sources])],
          ...(exchange.memory ? { memory: exchange.memory } : {}) })).eq("id", id));
      } else {
        // Um id que já existe para outra pessoa viola a chave primária e nada é salvo.
        check(await table().insert({ id, user_id: userId, clinica_id: clinicId, title: exchange.question.slice(0, 80),
          sources: exchange.sources, memory: exchange.memory, updated_at: updatedAt, expires_at: expiresAt }));
      }
      check(await client.from("ai_conversation_messages").insert([
        { conversation_id: id, role: "user", content: { text: exchange.question } },
        { conversation_id: id, role: "assistant", content: exchange.answer },
      ]));
      return { id, updatedAt };
    },

    async list(canRead) {
      const result = await active(table().select("id, title, sources, updated_at")).order("updated_at", { ascending: false }).limit(LIST_LIMIT);
      check(result);
      return result.data.filter((item) => canRead(item.sources)).map((item) => ({ id: item.id, title: item.title, updatedAt: item.updated_at }));
    },

    async open(id, canRead) {
      const conversation = await find(id, "id, title, sources, memory, updated_at");
      if (!conversation || !canRead(conversation.sources)) return null;
      const result = await client.from("ai_conversation_messages").select("id, role, content").eq("conversation_id", conversation.id)
        .order("id", { ascending: false }).limit(MESSAGE_LIMIT);
      check(result);
      return { id: conversation.id, title: conversation.title, sources: conversation.sources, memory: conversation.memory, updatedAt: conversation.updated_at,
        messages: result.data.reverse().map((item, index) => ({ ...item.content, id: index + 1, role: item.role })) };
    },

    async remove(id) {
      if (!isConversationId(id)) return;
      check(await own(table().delete()).eq("id", id));
    },

    async removeAll() {
      check(await own(table().delete()));
    },
  };
}

export async function purgeExpiredConversations(client, now = new Date()) {
  check(await client.from("ai_conversations").delete().lte("expires_at", now.toISOString()));
}
