import { z } from "zod";
import { chatPeriodKeys, explicitChatPeriodKey } from "./chat-periods.mjs";

export const chatIntentSchema = z.enum(["overview", "agenda", "agenda_details", "finance", "absences", "customers", "trends"]);
export const chatMemorySchema = z.strictObject({
  scopeKey: z.string().regex(/^[a-f0-9]{64}$/),
  periodKey: z.enum(chatPeriodKeys).nullable(),
  turns: z.array(z.strictObject({ question: z.string().min(1).max(400), answer: z.string().min(1).max(900) })).max(3),
});
export const chatRequestSchema = z.strictObject({
  question: z.string().trim().min(2).max(400),
  days: z.union([z.literal(7), z.literal(30)]),
  lastIntent: chatIntentSchema.nullable().optional(),
  memory: chatMemorySchema.nullable().optional(),
  agendaContext: z.strictObject({
    startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    endDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    status: z.enum(["agendado", "confirmado"]).nullable(),
    mode: z.enum(["list", "count", "first", "procedures"]),
  }).nullable().optional(),
  agendaPage: z.number().int().min(0).max(1000).optional(),
});

const AVAILABLE = "Posso ajudar com visão geral, agenda, entradas e saídas financeiras, faltas e cancelamentos, clientes e tendências dos últimos 7 ou 30 dias.";
const SENSITIVE = "Para proteger dados pessoais e clínicos, pergunte somente sobre indicadores agregados da clínica.";

function normalize(value) {
  return value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
}

function ambiguousPhysicalMovement(question) {
  const text = normalize(question);
  return /\b(?:entrou|entraram|saiu|sairam)\b/.test(text)
    && /\b(?:clientes?|pessoas?|profissiona\w*|produtos?|agenda|agend\w*|clinica|negocio|salao)\b/.test(text)
    && !/\b(?:dinheiro|valor|receita\w*|despesa\w*|financeir\w*)\b/.test(text);
}

function explicitFinancialMovement(question) {
  const text = normalize(question);
  const amountQuestion = /\bquanto\s+(?:entrou|saiu|recebi|gastei)\b/.test(text);
  const nonFinancialSubject = ambiguousPhysicalMovement(question);
  if (!amountQuestion || nonFinancialSubject) return { entries: false, exits: false };
  return {
    entries: /\b(?:entrou|recebi)\b/.test(text),
    exits: /\b(?:saiu|gastei)\b/.test(text),
  };
}

export function classifyManagementQuestion(question, lastIntent = null) {
  const text = normalize(question);
  const movement = explicitFinancialMovement(question);
  if (/\b[\w.+-]+@[\w.-]+\.[a-z]{2,}\b/i.test(question)
    || /\b(?:\d{3}[.\s-]?){3}\d{2}\b/.test(question)
    || /\b(?:\+?55[\s.-]?)?\(?\d{2}\)?[\s.-]?\d{4,5}[\s.-]?\d{4}\b/.test(question)
    || /\b(?:paciente|prontuario|diagnostic\w*|sintoma\w*|medicamento\w*|tratamento\s+individual|exame\s+clinico)\b/.test(text)) {
    return { intent: null, followUp: false, message: SENSITIVE };
  }
  if (ambiguousPhysicalMovement(question)) {
    return { intent: null, followUp: false, message: "Esclareça se a pergunta é sobre valores financeiros ou agendamentos." };
  }

  const followUpRequested = /\b(?:explique|detalhe|aprofund\w*|mais\s+sobre|essa\s+tendencia|esse\s+resultado|por\s+que|porque|comparad\w*|periodo\s+anterior|melhorar|recomendacao)\b/.test(text);
  const temporal = /\b(?:hoje|amanha|dia\s+seguinte|\d{4}-\d{2}-\d{2}|\d{2}\/\d{2}\/\d{4})\b/.test(text);
  const asksForRecords = /\b(?:quais|quem|mostr\w*|liste|listar|cada|primeir\w*|quantos|quantas)\b/.test(text);
  const bookingWords = /\b(?:agenda|agend\w*|atendimento\w*|horario\w*|procedimento\w*)\b/.test(text);
  if (temporal && /\bclientes?\b/.test(text) && !bookingWords && !/\b(?:quais|quem|mostr\w*|liste|listar)\b/.test(text)) {
    return { intent: null, followUp: false, message: "Ainda não consigo analisar clientes por dia. Posso consultar a agenda dessa data ou analisar clientes nos últimos 7 ou 30 dias." };
  }
  const agendaSubject = bookingWords || /\bclientes?\b/.test(text) && temporal;
  const contextualAgenda = /\b(?:quais\s+sao\s+(?:eles|elas|esses|essas)(?:\s+dois)?|quem\s+sao|(?:mostr\w*|liste|listar)\s+(?:apenas\s+|somente\s+)?(?:esses|essas|os\s+confirmados)|desses|dessas|deles|delas|algum|primeir\w*|amanha|hoje|dia\s+seguinte|confirmad\w*|procedimento\w*)\b/.test(text);
  const agendaFollowUp = lastIntent === "agenda_details" && contextualAgenda;
  if ((agendaSubject && (temporal || asksForRecords && /\b(?:agend\w*|atendimento\w*|horario\w*|procedimento\w*)\b/.test(text))) || agendaFollowUp) {
    return { intent: "agenda_details", followUp: agendaFollowUp, message: null };
  }
  if (/\b(?:quais\s+sao\s+(?:eles|elas|esses|essas)|quem\s+sao|desses|dessas|deles|delas|dia\s+seguinte)\b/.test(text) && !lastIntent) {
    return { intent: null, followUp: false, message: "A quais agendamentos você se refere? Informe a data ou o período para consultar a agenda." };
  }
  const rules = [
    ["absences", /\b(?:falta\w*|cancel\w*|nao\s+comparec\w*|no[ -]?show)\b/],
    ["finance", /\b(?:financ\w*|receita\w*|despesa\w*|entrada\w*|saida\w*|receb\w*|pagamento\w*|fatur\w*|dinheiro|lucro)\b/],
    ["agenda", /\b(?:agenda|agend\w*|atendimento\w*|horario\w*)\b/],
    ["customers", /\b(?:cliente\w*|crescimento\s+de\s+cliente\w*|novos\s+clientes)\b/],
    ["trends", /\b(?:tendencia\w*|compar\w*|evolu\w*|crescimento|queda\w*)\b/],
    ["overview", /\b(?:geral|desempenho|resultado\w*|resumo|visao|clinica|negocio|salao)\b/],
  ];
  const intent = movement.entries || movement.exits ? "finance" : rules.find(([, pattern]) => pattern.test(text))?.[0] || null;
  if (followUpRequested && !intent && !lastIntent) return { intent: null, followUp: false, message: "Escolha primeiro um assunto de gestão. " + AVAILABLE };
  const selected = followUpRequested && lastIntent && (!intent || intent === "trends"
    || intent === "overview" && /\b(?:esse|essa|deste|dessa)\s+resultado\b/.test(text)) ? lastIntent : intent;
  return selected ? { intent: selected, followUp: followUpRequested && Boolean(lastIntent) && selected === lastIntent, message: null }
    : { intent: null, followUp: false, message: AVAILABLE };
}

// "Como foi meu mês?", "E a semana passada?", "Como estou indo?": perguntas inteiras sobre o período, sem citar um assunto.
export function isPeriodOverviewQuestion(question) {
  const text = normalize(question).trim();
  return /^(?:e\s+|entao\s+)?(?:como\s+(?:foi|esta|vai|anda|ficou)\s+)?(?:(?:o|a|no|na|meu|minha|est[ea]|ess[ea]|nest[ea]|ness[ea])\s+)*(?:mes|semana|hoje|ontem)(?:\s+(?:passad[oa]|atual|ate\s+agora|ate\s+hoje))?\W*$/.test(text)
    || /^como\s+(?:estou|estamos|vou|vamos)\s+indo\W*$/.test(text);
}

// Lista ou contagem de horários de dias específicos: respondida pelo servidor, sem enviar nomes ao modelo.
export function wantsAgendaDetails(question, lastIntent = null, agendaContext = null) {
  const text = normalize(question);
  if (/\b(?:quanto\s+(?:fatur\w*|entrou|saiu|recebi|gastei)|financeir\w*|fatur\w*|receita\w*|despesa\w*|funcionamento|expediente|abre|fecha|preco\w*)\b/.test(text)
    || /\b(?:concluid\w*|cancel\w*|falt\w*|compar\w*|por\s?que|analis\w*|nov[oa]s?|cadastrad\w*|mais\s+clientes|atra\w*|consegu\w*|aument\w*|melhor\w*)\b/.test(text)) return false;
  const period = explicitChatPeriodKey(question);
  if (["this_month", "last_month", "last_week", "last_7_days", "last_30_days"].includes(period)) return false;
  const records = /\b(?:quais|quem|mostr\w*|list\w*|primeir\w*)\b/.test(text);
  const dated = /\b(?:hoje|amanha|ontem|dia\s+seguinte|\d{4}-\d{2}-\d{2}|\d{2}\/\d{2}\/\d{4})\b/.test(text);
  const week = period === "this_week" || /\b(?:semana\s+que\s+vem|proxima\s+semana)\b/.test(text);
  const subject = /\b(?:agenda|agendad\w*|agendament\w*|atendiment\w*|horarios?)\b/.test(text);
  if (agendaContext && lastIntent === "agenda_details") {
    if (/^e\s+(?:hoje|amanha|ontem|depois\s+de\s+amanha|(?:n?esta|essa)\s+semana|(?:a\s+|na\s+)?(?:proxima\s+semana|semana\s+que\s+vem))\W*$/.test(text)
      || /\b(?:quais\s+sao\s+(?:eles|elas|esses|essas)|quem\s+sao|desses|dessas|deles|delas|dia\s+seguinte|os\s+confirmados)\b/.test(text)) return true;
  }
  if (dated) return subject || /\b(?:clientes?|quem|alguem|marcad\w*)\b/.test(text) || records && /\bprocedimentos?\b/.test(text);
  if (week) return records && (subject || /\b(?:clientes?|quem)\b/.test(text));
  return records && /\b(?:agendamentos|atendimentos|proximos?\s+(?:horarios?|clientes?)|agendad\w*|primeir\w*\s+(?:horario|cliente))\b/.test(text);
}
