// "rule" é só o nome da regra, para o registro técnico; o texto recusado nunca é guardado.
export function unsafeReply(rule) {
  return Object.assign(new Error("AI_UNSAFE_OUTPUT"), { rule });
}

const money = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });
const decimal = new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 1 });
const round = (value) => Math.round(value * 100) / 100;

export function formatFact({ value, kind }) {
  return kind === "currency" ? money.format(value).replace(/\s/g, " ") : kind === "percent" ? `${decimal.format(value)}%` : String(value);
}

export function buildChatFacts(snapshot, sources) {
  if (!snapshot) return [];
  const allowed = new Set(sources);
  const facts = [];
  const add = (key, label, value, kind = "count") => { if (Number.isFinite(value)) facts.push({ key, label, value, kind }); };
  const { agenda, finance, customers, trends, previous } = snapshot;
  if (allowed.has("agenda")) {
    add("agendamentos", "Agendamentos", agenda.total);
    add("concluidos", "Concluídos", agenda.completed);
    add("confirmados", "Confirmados aguardando atendimento", agenda.confirmed);
    add("clientes_atendidos", "Clientes diferentes atendidos no período", snapshot.clientsAttended);
    add("cancelamentos", "Cancelamentos", agenda.canceled);
    add("faltas", "Faltas", agenda.noShows);
    add("proximos", "Próximos 7 dias (agendados ou confirmados)", agenda.upcoming);
    add("taxa_faltas", "Taxa de faltas", trends.noShowRatePercent, "percent");
    add("agendamentos_anterior", "Agendamentos no período anterior", previous?.appointments);
    add("variacao_agendamentos", "Variação de agendamentos", trends.appointmentsPercent, "percent");
  }
  if (allowed.has("financeiro")) {
    add("entradas", "Entradas realizadas", finance.realizedEntries, "currency");
    add("saidas", "Saídas realizadas", finance.realizedExits, "currency");
    add("saldo", "Entradas menos saídas", round(finance.realizedEntries - finance.realizedExits), "currency");
    add("entradas_anterior", "Entradas no período anterior", previous?.entries, "currency");
    add("saidas_anterior", "Saídas no período anterior", previous?.exits, "currency");
    add("variacao_entradas", "Variação de entradas", trends.receivedPercent, "percent");
  }
  if (allowed.has("clientes")) {
    add("clientes", "Total de clientes cadastrados (todos os tempos)", customers.total);
    add("clientes_novos", "Clientes novos cadastrados no período", customers.newInPeriod);
  }
  if (allowed.has("procedimentos")) (snapshot.procedures || []).forEach((item, index) =>
    add(`mais_realizado_${index + 1}`, `${item.name} (concluídos)`, item.appointments));
  return facts;
}

function normalize(text) {
  return text.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
}

function parseNumber(value) {
  return Number(value.includes(",") ? value.replace(/\./g, "").replace(",", ".") : /\.\d{3}(?:\.|$)/.test(value) ? value.replace(/\./g, "") : value);
}

const WORDS = { nenhum: 0, nenhuma: 0, zero: 0, dois: 2, duas: 2, tres: 3, quatro: 4, cinco: 5, seis: 6, sete: 7, oito: 8, nove: 9, dez: 10, onze: 11, doze: 12 };
const COUNT_CLAIM = new RegExp(`\\b(\\d[\\d.]*|${Object.keys(WORDS).join("|")})\\s+(?:nov[oa]s?\\s+)?(agendamento|atendimento|falta|cancelamento|cliente)s?\\b`, "g");

// Todo número da resposta precisa existir no contexto enviado; valores com unidade precisam bater com o indicador certo.
export function assertChatNumbersGrounded(message, { facts, prices = [], reference }) {
  const fail = (rule) => { throw unsafeReply(rule); };
  const text = normalize(message).replace(/\u00a0/g, " ");
  const values = (pattern) => facts.filter((fact) => pattern.test(fact.key)).map((fact) => fact.value);
  const near = (list, value, tolerance) => list.some((item) => Math.abs(Math.abs(item) - Math.abs(value)) <= tolerance);
  const amounts = [...facts.filter((fact) => fact.kind === "currency").map((fact) => fact.value), ...prices];
  const percents = facts.filter((fact) => fact.kind === "percent").map((fact) => fact.value);

  for (const sentence of text.split(/[!?;\n]+|\.(?=\s|$)/)) {
    const found = [...sentence.matchAll(/r\$\s*(-?\d[\d.]*(?:,\d+)?)/g)].map((match) => parseNumber(match[1].replace(/\.$/, "")));
    if (found.some((value) => !near(amounts, value, 0.005))) fail("valor_desconhecido");
    // O sistema não apura lucro no chat: um valor só pode aparecer junto da ressalva.
    if (found.length && /\b(?:lucro|lucrou|lucrativ\w*)\b/.test(sentence) && !/\bnao\b/.test(sentence)) fail("lucro");
    if (found.length === 1 && !/\b(?:anterior|passad[oa]|antes|saldo|menos|diferenca|preco|custa)\b/.test(sentence)) {
      const entry = /\b(?:entradas?|entrou|receb\w+|receita|fatur\w+)\b/.test(sentence);
      const exit = /\b(?:saidas?|saiu|gast\w+|despesas?)\b/.test(sentence);
      if (entry && !exit && !near([...values(/^entradas/), ...prices], found[0], 0.005)) fail("entrada_trocada");
      if (exit && !entry && !near([...values(/^saidas/), ...prices], found[0], 0.005)) fail("saida_trocada");
    }
    // Só avalia afirmações sobre o passado; sugestões e hipóteses ficam livres.
    if (!/^\s*(?:se|caso)\b/.test(sentence)) {
      const up = /\b(?:cresceu|cresceram|subiu|subiram|aumentou|aumentaram)\b/.test(sentence);
      const down = /\b(?:caiu|cairam|diminuiu|diminuiram|recuou|recuaram)\b/.test(sentence);
      const money = /\b(?:entradas|receita|faturamento)\b/.test(sentence);
      const schedule = /\b(?:agendamentos|atendimentos)\b/.test(sentence);
      if (up !== down && money !== schedule) {
        const trend = values(money ? /^variacao_entradas$/ : /^variacao_agendamentos$/)[0];
        if (!Number.isFinite(trend) || (up ? trend <= 0 : trend >= 0)) fail("tendencia");
      }
    }
  }
  for (const match of text.matchAll(/(-?\d+(?:[.,]\d+)?)\s*(?:%|por cento)/g)) {
    if (!near(percents, parseNumber(match[1]), 0.05)) fail("percentual");
  }
  const nouns = { agendamento: /^(?:agendamentos|concluidos|confirmados|cancelamentos|faltas|proximos|mais_realizado)/, falta: /^faltas$/,
    cancelamento: /^cancelamentos$/, cliente: /^clientes/ };
  for (const match of text.matchAll(COUNT_CLAIM)) {
    const value = match[1] in WORDS ? WORDS[match[1]] : parseNumber(match[1]);
    const expected = values(nouns[match[2] === "atendimento" ? "agendamento" : match[2]]);
    if (!expected.includes(value)) fail("contagem");
  }
  const known = new Set(normalize(reference).replace(/\u00a0/g, " ").match(/\d+(?:[.,:]\d+)*/g) || []);
  for (const fact of facts) if (fact.kind === "count") known.add(String(fact.value));
  const rest = text.replace(/r\$\s*-?\d[\d.]*(?:,\d+)?/g, " ").replace(/-?\d+(?:[.,]\d+)?\s*(?:%|por cento)/g, " ")
    .replace(/(^|\n)\s*\d{1,2}[.)]\s/g, " ").replace(/\{\{[a-z_\d]+\}\}/g, " ");
  for (const [value] of rest.matchAll(/\d+(?:[.,:]\d+)*/g)) {
    if (!known.has(value) && !known.has(value.replace(/\./g, "")) && !known.has(value.replace(/^0/, "")) && !known.has(`0${value}`)) fail("numero_desconhecido");
  }
}
