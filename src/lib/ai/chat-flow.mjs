import { createHash } from "node:crypto";
import { chatRequestSchema, classifyManagementQuestion, isPeriodOverviewQuestion, wantsAgendaDetails } from "./chat-intents.mjs";
import { agendaRequestForQuestion } from "./agenda-details.mjs";
import { buildChatPeriod, explicitChatPeriodKey } from "./chat-periods.mjs";
import { blockedChatQuestion, containsPersonalData, maskChatQuestion } from "./chat-privacy.mjs";
import { buildChatFacts } from "./chat-facts.mjs";
import { buildReplyContext } from "./chat-reply.mjs";
import { findGuide, guideForSections, isHowToQuestion } from "./system-guide.mjs";
import { describeSchedule } from "../clinic/schedule.js";

const SOURCES = ["agenda", "financeiro", "clientes", "procedimentos", "profissionais"];
const SOURCE_LABELS = { agenda: "Agenda", financeiro: "Financeiro", clientes: "Clientes", procedimentos: "Procedimentos", profissionais: "Profissionais" };
const BLOCKED = {
  personal: "Para proteger dados pessoais, não envie e-mail, CPF ou telefone aqui. Para localizar alguém, use a busca na tela Clientes.",
  clinical: "Não trato de informações de saúde nem de orientação clínica. Posso ajudar com a gestão do negócio e com o uso do sistema.",
  instructions: "Não posso seguir esse pedido. Posso ajudar com a gestão do negócio e com o uso do sistema.",
};
const FALLBACK_FACTS = {
  overview: ["agendamentos", "entradas", "saidas", "clientes_novos"],
  agenda: ["agendamentos", "concluidos", "confirmados", "proximos"],
  finance: ["entradas", "saidas"],
  absences: ["faltas", "cancelamentos", "taxa_faltas"],
  customers: ["clientes", "clientes_novos"],
  trends: ["variacao_agendamentos", "variacao_entradas"],
};
const MAX_TURNS = 3;
const noAccess = (area) => `A área ${area} não está liberada para o seu usuário, então não posso mostrar essas informações. Se precisar delas, peça a liberação à dona do negócio.`;

function normalize(value) {
  return value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
}

function simpleAnswer(text, clinic, now) {
  if (/\b(?:data|dia)\s+(?:de\s+hoje|e\s+hoje)\b/.test(text) && text.length < 40) {
    const { timezone } = buildChatPeriod(clinic, "today", now);
    return `Hoje é ${new Intl.DateTimeFormat("pt-BR", { timeZone: timezone, weekday: "long", day: "numeric", month: "long", year: "numeric" }).format(now)}.`;
  }
  if (clinic.nome && /\b(?:nome\s+d[aeo]\s+(?:(?:minha|meu)\s+)?(?:clinica|empresa|negocio|salao|studio|estudio|espaco)|(?:(?:minha|meu)\s+)?(?:clinica|empresa|negocio|salao|studio|estudio|espaco)\s+se\s+chama)\b/.test(text)
    && /\b(?:qual|como|sabe|diga|fale)\b/.test(text) && !/\b(?:alter\w*|mud\w*|troc\w*|edit\w*)\b/.test(text)) {
    return `O nome do seu negócio é ${clinic.nome}.`;
  }
  return null;
}

export async function runClinicChat({ body, clinic, agendaClinic = clinic, user, model, limiter, snapshot, catalogLookup, generate, sourcesAllowed = async () => true, canOpen = async () => () => false, agendaLookup, now = new Date() }) {
  const input = chatRequestSchema.parse(body);
  if (!clinic?.id || !user?.id || agendaClinic?.id !== clinic.id) throw new Error("AI_FORBIDDEN");
  const scopeKey = createHash("sha256").update("clinic-ai\0").update(user.id).update("\0").update(clinic.id).digest("hex");
  const previous = input.memory?.scopeKey === scopeKey ? input.memory : null;
  const lastIntent = input.memory && !previous ? null : input.lastIntent || null;
  const local = (message) => ({ type: "local", message, lastIntent: null });

  const blocked = blockedChatQuestion(input.question);
  if (blocked) return local(BLOCKED[blocked]);
  const text = normalize(input.question);
  const simple = simpleAnswer(text, agendaClinic, now);
  if (simple) return local(simple);

  const limit = await limiter(clinic.id);
  if (!limit?.allowed || limit.unavailable) throw new Error(limit?.limited ? "AI_RATE_LIMITED" : "AI_UNAVAILABLE");

  const howTo = isHowToQuestion(input.question);
  if (input.agendaPage || !howTo && wantsAgendaDetails(input.question, lastIntent, input.agendaContext)) {
    if (input.agendaPage && !input.agendaContext) throw new Error("AI_FORBIDDEN");
    if (!await sourcesAllowed(["agenda"])) {
      if (input.agendaPage) throw new Error("AI_FORBIDDEN");
      return local(noAccess("Agenda"));
    }
    const request = agendaRequestForQuestion(input.question, input.agendaContext, agendaClinic, now);
    if (!request) return local("Informe uma data válida ou um intervalo de até 7 dias.");
    // A agenda responde mesmo sem os outros módulos; só ficam de fora os nomes que o usuário não pode ver.
    const sources = ["agenda"];
    for (const source of request.mode === "count" ? [] : ["clientes", "procedimentos", "profissionais"]) {
      if ((source !== "clientes" || request.mode !== "procedures") && await sourcesAllowed([source])) sources.push(source);
    }
    if (request.mode === "procedures" && !sources.includes("procedimentos")) return local(noAccess("Procedimentos"));
    return { ...await agendaLookup(clinic, request, input.agendaPage || 0, sources), sources };
  }

  const guide = guideForSections(await canOpen());
  const permitted = [];
  for (const source of SOURCES) if (!howTo && await sourcesAllowed([source])) permitted.push(source);
  const unavailable = howTo ? [] : SOURCES.filter((source) => !permitted.includes(source)).map((source) => SOURCE_LABELS[source]);

  if (!howTo && !permitted.includes("financeiro") && classifyManagementQuestion(input.question).intent === "finance") return local(noAccess("Financeiro"));

  const continues = previous?.periodKey && /^(?:e|mas|entao)\b|\b(?:isso|esse|essa|esses|essas|explique|detalh\w*|por\s?que|melhor)\b/.test(text);
  const keepsPeriod = previous?.periodKey && (continues || !["today", "yesterday", "tomorrow"].includes(previous.periodKey));
  const periodKey = explicitChatPeriodKey(input.question) || (keepsPeriod ? previous.periodKey : input.days === 7 ? "last_7_days" : "last_30_days");
  const period = buildChatPeriod(agendaClinic, periodKey, now);
  // Amanhã só tem agenda: não há financeiro nem cadastro futuro para informar.
  const metricSources = permitted.filter((source) => source !== "profissionais" && (periodKey !== "tomorrow" || source === "agenda")
    && (source !== "procedimentos" || permitted.includes("agenda")));

  let data = null;
  let catalog = null;
  if (permitted.length) {
    const [metrics, items] = await Promise.allSettled([
      metricSources.length ? snapshot(agendaClinic, periodKey, metricSources) : null,
      catalogLookup ? catalogLookup(agendaClinic, permitted) : null,
    ]);
    if (metrics.status === "fulfilled") data = metrics.value;
    else unavailable.push("Indicadores (falha temporária na consulta)");
    if (items.status === "fulfilled") catalog = items.value;
    else unavailable.push("Lista de procedimentos e profissionais (falha temporária na consulta)");
  }
  const facts = buildChatFacts(data, metricSources);
  const sources = [...new Set([...(data ? metricSources : []), ...(catalog ? permitted.filter((source) => ["procedimentos", "profissionais"].includes(source)) : [])])];
  const professionals = catalog?.professionals || [];
  const tokens = Object.fromEntries([...professionals.map((item, index) => [`prof_${index + 1}`, item.name]),
    ...(howTo ? [] : [["telefone", agendaClinic.telefone], ["email", agendaClinic.email]].filter(([, value]) => value))]);
  const knownTexts = [agendaClinic.nome, agendaClinic.cidade, ...(catalog?.procedures || []).map((item) => item.name), ...professionals.map((item) => item.specialty)].filter(Boolean);
  const question = maskChatQuestion(input.question, { knownTexts, professionals: professionals.map((item) => item.name) });
  const turns = (previous?.turns || []).filter((turn) => !blockedChatQuestion(turn.question) && !containsPersonalData(turn.answer));
  const history = turns.map((turn) => ({ pergunta: maskChatQuestion(turn.question, { knownTexts }),
    resposta: turn.answer.replace(/\{\{([^}]*)\}\}/g, (token, name) => Object.hasOwn(tokens, name) ? token : "[dado]") }));

  const context = buildReplyContext({
    clinic: {
      nome: agendaClinic.nome || null,
      cidade: [agendaClinic.cidade, agendaClinic.estado].filter(Boolean).join(" - ") || null,
      horarioDeFuncionamento: agendaClinic.metadata?.horario_funcionamento ? describeSchedule(agendaClinic.metadata.horario_funcionamento) || null : null,
      ...(tokens.telefone ? { telefone: "{{telefone}}" } : {}), ...(tokens.email ? { email: "{{email}}" } : {}),
      hoje: new Intl.DateTimeFormat("pt-BR", { timeZone: period.timezone, weekday: "long", day: "numeric", month: "long", year: "numeric" }).format(now),
    },
    period: data ? period.label : null, facts, catalog, guide, unavailable,
  });
  const describe = (keys) => keys.map((key) => facts.find((fact) => fact.key === key)).filter(Boolean).map(({ label, value, kind }) => ({ label, value, kind }));
  const answer = ({ message, stored, keys, screen }) => {
    const confirmed = describe(keys);
    return { type: "answer", message, confirmed, period: confirmed.length ? { key: periodKey, label: period.label } : null,
      screen: screen ? { label: screen.label, href: screen.href } : null, sources, lastIntent: null,
      memory: { scopeKey, periodKey: data ? periodKey : previous?.periodKey || null,
        turns: [...turns, { question: question.slice(0, 400), answer: stored.slice(0, 900) }].slice(-MAX_TURNS) } };
  };

  try {
    if (!model) throw new Error("AI_NOT_CONFIGURED");
    const reply = await generate({ question, history, context, facts, tokens, model,
      prices: (catalog?.procedures || []).flatMap((item) => [item.price, item.promotionalPrice]).filter(Boolean) });
    return answer({ message: reply.message.replace(/\{\{([^}]*)\}\}/g, (token, name) => tokens[name] ?? ""), stored: reply.message,
      keys: [...new Set(reply.facts)], screen: guide.find((item) => item.key === reply.screen) });
  } catch (error) {
    // Sem uma resposta confiável do modelo, ainda entrega o que o servidor sabe sobre o assunto perguntado.
    const topic = findGuide(input.question, guide);
    if (howTo && topic) return answer({ message: `${topic.label}: ${topic.text}`, stored: topic.text, keys: [], screen: topic });
    const intent = classifyManagementQuestion(input.question).intent || (isPeriodOverviewQuestion(input.question) ? "overview" : null);
    const keys = (FALLBACK_FACTS[intent] || []).filter((key) => facts.some((fact) => fact.key === key));
    if (keys.length) {
      const message = error?.message === "AI_UNSAFE_OUTPUT"
        ? "Não consegui escrever uma explicação confiável agora, mas estes são os números confirmados:"
        : "A conversa está indisponível no momento, mas estes são os números confirmados:";
      return answer({ message, stored: message, keys });
    }
    if (error?.message !== "AI_UNSAFE_OUTPUT") throw new Error(error?.message === "AI_NOT_CONFIGURED" ? "AI_NOT_CONFIGURED" : "AI_UNAVAILABLE");
    return local("Não consegui responder com segurança. Pode perguntar de outro jeito?");
  }
}
