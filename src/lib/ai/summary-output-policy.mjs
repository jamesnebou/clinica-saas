const UNSAFE_OUTPUT = "AI_UNSAFE_OUTPUT";
const EMAIL = /\b[\w.+-]+@[\w.-]+\.[a-z]{2,}\b/i;
const CPF = /\b(?:cpf\s*[:#-]?\s*)?(?:\d{3}[.\s-]?){3}\d{2}\b/i;
const PHONE = /\b(?:\+?55[\s.-]?)?\(?\d{2}\)?[\s.-]?\d{4,5}[\s.-]?\d{4}\b/;
const PATIENT_NAME = /\b(?:[Pp]aciente|[Cc]liente)\s+(?!(?:Novo|Novos|Nova|Novas|Ativo|Ativos|Ativa|Ativas|Recorrente|Recorrentes|Potencial|Potenciais|Inativo|Inativos|Inativa|Inativas)\b)[A-ZÀ-Ý][a-zà-ÿ]+(?:\s+[A-ZÀ-Ý][a-zà-ÿ]+)?(?![a-zà-ÿ])/u;
const PATIENT_FULL_NAME = /\b(?:[Pp]aciente|[Cc]liente)\s+[A-ZÀ-Ý][a-zà-ÿ]+\s+[A-ZÀ-Ý][a-zà-ÿ]+(?![a-zà-ÿ])/u;

function normalize(text) {
  return text.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
}

// Dados pessoais e orientação clínica invalidam a resposta inteira, não só o trecho.
function hasSensitiveContent(text) {
  return EMAIL.test(text) || CPF.test(text) || PHONE.test(text) || PATIENT_NAME.test(text) || PATIENT_FULL_NAME.test(text) || hasClinicalAdvice(text);
}

function hasClinicalAdvice(text) {
  const value = normalize(text);
  return /\b(?:diagnostic\w*|prescrev\w*|prescri\w*|posologia|dosagem|medicamento\w*|remedio\w*)\b/.test(value)
    || /\b(?:paciente|cliente)\b.{0,80}\b(?:diabetes|hipertensao|cancer|lesao|infeccao|doenca|patologia|tratamento individual)\b/.test(value)
    || /\b(?:tem|apresenta|sofre de|portador de)\b.{0,45}\b(?:diabetes|hipertensao|cancer|lesao|infeccao|doenca|patologia)\b/.test(value)
    || /\b(?:aplique|aplicar|tome|tomar|indique|usar|administre|administrar|ingerir)\b.{0,60}\b(?:botox|injecao|antibiotico|dose|terapia|dipirona|paracetamol|\d+(?:[.,]\d+)?\s*(?:mg|ml))\b/.test(value);
}

function parseMoney(value) {
  if (value.includes(",")) return Number(value.replace(/\./g, "").replace(",", "."));
  if (/\.\d{2}$/.test(value)) return Number(value);
  return Number(value.replace(/\./g, ""));
}

function contradictsKnownMetric(text, payload) {
  const value = normalize(text);
  const moneyClaims = /\b(receita realizada|entradas realizadas|recebimentos realizados|despesas realizadas|saidas realizadas)\s+(?:de|foi|foram|totalizaram|somaram|atingiu)\s+r\$\s*([\d.,]+)/g;
  for (const match of value.matchAll(moneyClaims)) {
    const expected = /receita|entradas|recebimentos/.test(match[1]) ? payload.finance.realizedEntries : payload.finance.realizedExits;
    if (Math.abs(parseMoney(match[2]) - expected) > 0.005) return true;
  }
  const reverseMoneyClaims = /r\$\s*([\d.,]+)\s+(?:de|em)\s+(receita realizada|entradas realizadas|recebimentos realizados|despesas realizadas|saidas realizadas)\b/g;
  for (const match of value.matchAll(reverseMoneyClaims)) {
    const expected = /receita|entradas|recebimentos/.test(match[2]) ? payload.finance.realizedEntries : payload.finance.realizedExits;
    if (Math.abs(parseMoney(match[1]) - expected) > 0.005) return true;
  }
  const countClaims = /\b(?:houve|ha|foram|registrados?|total de)\s+(\d+)\s+(agendamentos?|faltas?|cancelamentos?)\b/g;
  for (const match of value.matchAll(countClaims)) {
    const expected = match[2].startsWith("agendamento") ? payload.agenda.total
      : match[2].startsWith("falta") ? payload.agenda.noShows : payload.agenda.canceled;
    if (Number(match[1]) !== expected) return true;
  }
  const labeledCounts = /\b(agendamentos|faltas|cancelamentos)\s*[:=]\s*(\d+)\b/g;
  for (const match of value.matchAll(labeledCounts)) {
    const expected = match[1] === "agendamentos" ? payload.agenda.total
      : match[1] === "faltas" ? payload.agenda.noShows : payload.agenda.canceled;
    if (Number(match[2]) !== expected) return true;
  }
  const noShowRate = /\btaxa de faltas\s*(?:foi|e|de|:)?\s*(\d+(?:[.,]\d+)?)\s*%/g;
  for (const match of value.matchAll(noShowRate)) {
    if (payload.trends.noShowRatePercent === null || Math.abs(Number(match[1].replace(",", ".")) - payload.trends.noShowRatePercent) > 0.05) return true;
  }
  return false;
}

function summaryTexts(output) {
  return [output.title, output.executiveSummary,
    ...output.highlights.flatMap(({ title, detail }) => [title, detail]),
    ...output.alerts.flatMap(({ title, detail }) => [title, detail]),
    ...output.opportunities.flatMap(({ title, detail }) => [title, detail]),
    ...output.recommendedActions.flatMap(({ action, rationale }) => [action, rationale])];
}

export function assertClinicSummaryOutputSafe(output, payload) {
  assertTextsSafe(summaryTexts(output), payload);
}

function assertTextsSafe(texts, payload) {
  for (const text of texts) {
    for (const sentence of normalize(text).split(/[.!?;\n]+/)) {
      if (/\b(?:lucrativ\w*|lucros?|prejuizos?|rentabilidade|contrate|demita|invista)\b/.test(sentence)) throw new Error(UNSAFE_OUTPUT);
      const up = /\b(?:cresceu|subiu|aumentou|crescimento|aumento|em alta)\b/.test(sentence);
      const down = /\b(?:caiu|diminuiu|recuou|queda|reducao|em baixa)\b/.test(sentence);
      if (!up && !down) continue;
      // Accept only an unambiguous statement about a measured series.
      const claim = /^(?:a |o |as |os )?(receita|faturamento|volume de agendamentos) (cresceu|subiu|aumentou|caiu|diminuiu|recuou)(?: no periodo)?$/.exec(sentence.trim());
      const trend = claim?.[1] === "volume de agendamentos" ? payload?.trends?.appointmentsPercent : payload?.trends?.receivedPercent;
      if (!claim || !Number.isFinite(trend) || (up ? trend <= 0 : trend >= 0)) throw new Error(UNSAFE_OUTPUT);
    }
    if (/\d|%|R\$/i.test(text) || /\b(?:dobrou|triplicou|metade|percentual|porcentagem)\b/i.test(text)
      || /\b(?:zero|um|uma|dois|duas|tres|quatro|cinco|seis|sete|oito|nove|dez|vinte|trinta|quarenta|cinquenta|cem|mil)\s+(?:agendamentos?|clientes?|faltas?|cancelamentos?|reais|por\s+cento)\b/i.test(normalize(text))
      || hasSensitiveContent(text) || contradictsKnownMetric(text, payload)) throw new Error(UNSAFE_OUTPUT);
  }
}

// Remove só as frases e itens com números ou afirmações não confirmadas e mantém o restante da análise.
export function keepSafeClinicSummary(output, payload) {
  if (summaryTexts(output).some(hasSensitiveContent)) throw new Error(UNSAFE_OUTPUT);
  let discarded = 0;
  const safe = (...texts) => {
    try { assertTextsSafe(texts, payload); return true; } catch { discarded += 1; return false; }
  };
  const summary = {
    title: safe(output.title) ? output.title : "Resumo de gestão",
    executiveSummary: output.executiveSummary.split(/(?<=[.!?;])\s+|\n+/).filter((sentence) => sentence.trim() && safe(sentence)).join(" "),
    highlights: output.highlights.filter(({ title, detail }) => safe(title, detail)),
    alerts: output.alerts.filter(({ title, detail }) => safe(title, detail)),
    opportunities: output.opportunities.filter(({ title, detail }) => safe(title, detail)),
    recommendedActions: output.recommendedActions.filter(({ action, rationale }) => safe(action, rationale)),
  };
  if (!summary.executiveSummary) throw new Error(UNSAFE_OUTPUT);
  assertClinicSummaryOutputSafe(summary, payload);
  return { summary, discarded };
}
