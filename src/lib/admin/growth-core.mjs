// Regras do painel administrativo da NexaWi: etapas do lead, temperatura, períodos, metas e mensagens.
export const LEAD_STAGES = Object.freeze([
  { id: "novo", label: "Novo", hint: "Chamar o quanto antes" },
  { id: "contatado", label: "Contatado", hint: "Esperando resposta" },
  { id: "qualificado", label: "Interessado", hint: "Mostrar o sistema" },
  { id: "teste", label: "Em teste", hint: "Ajudar a usar" },
  { id: "convertido", label: "Cliente", hint: "Pagando" },
  { id: "perdido", label: "Perdido", hint: "Retomar depois" },
].map(Object.freeze));
export const LEAD_STAGE_IDS = Object.freeze(LEAD_STAGES.map((stage) => stage.id));
export const LOSS_REASONS = Object.freeze(["Sem resposta", "Achou caro", "Já usa outro sistema", "Falta uma função", "Não é da área", "Sem interesse agora", "Contato errado", "Outro"]);
export const DEFAULT_MONTHLY_GOAL = 20000;
export const GROWTH_CONFIG_KEY = "admin_metas";
const DAY = 86_400_000;
const BAHIA_OFFSET = "-03:00"; // A Bahia não tem horário de verão.

export function stageLabel(id) {
  return LEAD_STAGES.find((stage) => stage.id === id)?.label || "Novo";
}

const isOpen = (status) => !["convertido", "perdido"].includes(status);

export function leadScore(lead = {}, now = Date.now()) {
  let score = 20;
  const team = Number(lead.profissionais_qtd || 1);
  score += team >= 5 ? 25 : team >= 3 ? 20 : team === 2 ? 10 : 0;
  score += { premium: 20, growth: 15, starter: 8 }[lead.plano_interesse] || 0;
  if (lead.clinica_nome) score += 5;
  if (lead.email) score += 5;
  if (lead.registered_clinica_id) score += 25;
  if (["qualificado", "teste"].includes(lead.status)) score += 15;
  const age = (now - Date.parse(lead.created_at)) / DAY;
  if (Number.isFinite(age)) score += age <= 2 ? 10 : age > 21 ? -15 : 0;
  return Math.max(0, Math.min(100, score));
}

export function leadTemperature(lead, now = Date.now()) {
  const score = leadScore(lead, now);
  return score >= 60 ? "quente" : score >= 38 ? "morno" : "frio";
}

export function bahiaDateKey(value = Date.now()) {
  return new Date(new Date(value).getTime() - 3 * 3_600_000).toISOString().slice(0, 10);
}

export function startOfBahiaDay(key) {
  return new Date(`${key}T00:00:00${BAHIA_OFFSET}`);
}

export function parseBahiaDateTime(value) {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(String(value || ""))) return null;
  const date = new Date(`${value}:00${BAHIA_OFFSET}`);
  return Number.isFinite(date.getTime()) ? date.toISOString() : null;
}

export const PERIODS = Object.freeze([
  { id: "hoje", label: "Hoje", days: 1 },
  { id: "7", label: "7 dias", days: 7 },
  { id: "30", label: "30 dias", days: 30 },
  { id: "90", label: "90 dias", days: 90 },
].map(Object.freeze));

export function resolvePeriod(value, now = Date.now()) {
  const period = PERIODS.find((item) => item.id === value) || PERIODS[2];
  const from = new Date(startOfBahiaDay(bahiaDateKey(now)).getTime() - (period.days - 1) * DAY);
  const shift = period.days * DAY;
  return {
    ...period,
    from: from.toISOString(),
    to: new Date(now).toISOString(),
    previousFrom: new Date(from.getTime() - shift).toISOString(),
    previousTo: new Date(now - shift).toISOString(),
  };
}

export function ratio(value, total) {
  return Number(total) > 0 ? Number(value || 0) / Number(total) : null;
}

export function change(current, previous) {
  const before = Number(previous || 0);
  return before > 0 ? (Number(current || 0) - before) / before : null;
}

export function goalPlan({ mrr = 0, goal = DEFAULT_MONTHLY_GOAL, paying = 0, plans = [] } = {}) {
  const missing = Math.max(0, goal - mrr);
  const recommended = plans.find((plan) => plan.slug === "growth") || plans.find((plan) => Number(plan.preco_mensal) > 0);
  const ticket = paying > 0 && mrr > 0 ? mrr / paying : Number(recommended?.preco_mensal || 0);
  return { missing, ticket, clinicsNeeded: ticket > 0 ? Math.ceil(missing / ticket) : null, progress: goal > 0 ? Math.min(1, mrr / goal) : 0 };
}

const channelAliases = { ig: "instagram", insta: "instagram", fb: "facebook", an: "facebook", msg: "facebook", adwords: "google" };
export function normalizeChannel(value) {
  const key = String(value || "").trim().toLowerCase();
  return channelAliases[key] || key || "direto";
}

// Junta o que o site mediu com o que foi investido, por canal e campanha.
const PAGE_LABELS = { "/": "Página inicial", "/teste-gratis": "Teste grátis", "/teste-gratis2": "Teste grátis 2 (cinema)", "/profissoes": "Todas as profissões (story)", "/cadastro": "Criar conta", "/demo": "Demonstração", "/estetica": "Estética", "/odontologia": "Odontologia", "/medicina": "Medicina", "/psicologia": "Psicologia", "/nutricao": "Nutrição", "/fisioterapia": "Fisioterapia", "/pilates": "Pilates", "/multidisciplinar": "Multidisciplinar" };
export const pageLabel = (path) => Object.hasOwn(PAGE_LABELS, path) ? PAGE_LABELS[path] : "Outra página";

export function mergeCampaigns(rows = [], spends = []) {
  const map = new Map();
  const entry = (channel, campaign) => {
    const canal = normalizeChannel(channel);
    const nome = String(campaign || "").trim();
    const key = `${canal}|${nome.toLowerCase()}`;
    if (!map.has(key)) map.set(key, { key, canal, campanha: nome, visitantes: 0, leads: 0, clinicas: 0, pagantes: 0, receita: 0, investimento: 0, cliques: 0, anuncios: [] });
    return map.get(key);
  };
  for (const row of rows) {
    const item = entry(row.canal, row.campanha);
    for (const field of ["visitantes", "leads", "clinicas", "pagantes", "receita"]) item[field] += Number(row[field] || 0);
    if (row.anuncio) item.anuncios.push({ ...row, leads: Number(row.leads || 0), visitantes: Number(row.visitantes || 0), clinicas: Number(row.clinicas || 0) });
  }
  for (const spend of spends) {
    const item = entry(spend.canal, spend.campanha);
    item.investimento += Number(spend.valor || 0);
    item.cliques += Number(spend.cliques || 0);
  }
  return [...map.values()].map((item) => ({
    ...item,
    cpl: ratio(item.investimento, item.investimento ? item.leads : 0),
    custoTeste: ratio(item.investimento, item.investimento ? item.clinicas : 0),
    cac: ratio(item.investimento, item.investimento ? item.pagantes : 0),
  })).sort((a, b) => b.investimento - a.investimento || b.leads - a.leads || b.visitantes - a.visitantes);
}

// Leitura simples para quem não é da área: só opina quando já há volume suficiente.
export function campaignAdvice(item) {
  if (!item.investimento) return item.leads ? { tone: "neutral", text: "Sem gasto lançado" } : null;
  if (item.pagantes && item.receita >= item.investimento) return { tone: "ok", text: "Já se pagou" };
  if (item.investimento >= 60 && !item.leads) return { tone: "danger", text: "Gastou e não trouxe contato" };
  if (item.leads < 10) return { tone: "neutral", text: "Poucos dados ainda" };
  if (item.leads >= 20 && !item.clinicas) return { tone: "warn", text: "Traz contato, mas ninguém testa" };
  return { tone: "neutral", text: "Em andamento" };
}

export const ACTIVATION_STEPS = Object.freeze([
  { id: "profissionais", label: "Profissional", ask: "cadastrar o primeiro profissional" },
  { id: "procedimentos", label: "Procedimento", ask: "cadastrar o primeiro procedimento" },
  { id: "clientes", label: "Cliente", ask: "cadastrar a primeira cliente" },
  { id: "agendamentos", label: "Agenda", ask: "marcar o primeiro horário na agenda" },
].map(Object.freeze));

export function activation(health = {}) {
  const done = ACTIVATION_STEPS.filter((step) => Number(health[step.id] || 0) > 0).map((step) => step.id);
  return { done, count: done.length, total: ACTIVATION_STEPS.length, next: ACTIVATION_STEPS.find((step) => !done.includes(step.id)) || null };
}

export function daysLeft(value, now = Date.now()) {
  const time = Date.parse(value);
  return Number.isFinite(time) ? Math.ceil((time - now) / DAY) : null;
}

const firstName = (name) => String(name || "").trim().split(/\s+/)[0] || "tudo bem";

export function leadMessages(lead = {}) {
  const name = firstName(lead.nome);
  const clinic = lead.clinica_nome ? ` da ${lead.clinica_nome}` : "";
  const all = {
    primeiro: { label: "Primeiro contato", text: `Oi, ${name}! Aqui é o James, da NexaWi Clínicas. Vi que você quer conhecer o sistema. Hoje, como você organiza a agenda e as clientes${clinic}: caderno, WhatsApp ou planilha?` },
    teste: { label: "Convidar para o teste", text: `${name}, dá para testar a NexaWi por 14 dias grátis, sem cartão. Se quiser, eu te ajudo a cadastrar os primeiros procedimentos. O link é este: https://clinicas.nexawi.com.br/cadastro?plan=growth` },
    semResposta: { label: "Sem resposta", text: `Oi, ${name}, tudo bem? Passando para saber se ainda faz sentido organizar a agenda e o financeiro em um só lugar. Posso te mostrar em 10 minutos. Qual o melhor horário?` },
    ajuda: { label: "Ajudar no teste", text: `Oi, ${name}! Como está sendo o seu teste da NexaWi? Se travou em alguma parte, me conta que eu te ajudo por aqui.` },
    fechar: { label: "Fechar assinatura", text: `${name}, o que falta para você continuar com a NexaWi depois do teste? Se quiser, te ajudo a escolher o plano certo para o tamanho da sua equipe.` },
    retomar: { label: "Retomar conversa", text: `Oi, ${name}! Conversamos há um tempo sobre a NexaWi Clínicas. O sistema melhorou bastante desde então. Quer dar uma olhada de novo, sem compromisso?` },
  };
  const order = {
    novo: ["primeiro", "teste"],
    contatado: ["semResposta", "teste"],
    qualificado: ["teste", "semResposta"],
    teste: ["ajuda", "fechar"],
    convertido: ["ajuda"],
    perdido: ["retomar"],
  }[lead.status] || ["primeiro"];
  return order.map((id) => ({ id, ...all[id] }));
}

export function trialMessage(clinic = {}, health = {}, now = Date.now()) {
  const step = activation(health).next;
  const left = daysLeft(clinic.trial_ends_at, now);
  const greeting = `Oi! Aqui é o James, da NexaWi Clínicas.`;
  if (left !== null && left <= 0) return `${greeting} O teste da ${clinic.nome} terminou. Os seus dados continuam guardados. Quer que eu te ajude a escolher um plano para continuar usando?`;
  if (left !== null && left <= 3) return `${greeting} O teste da ${clinic.nome} termina em ${left} ${left === 1 ? "dia" : "dias"}. Ficou alguma dúvida? Posso te ajudar a escolher o plano para não parar.`;
  if (step) return `${greeting} Vi que a ${clinic.nome} já começou o teste. O próximo passo é ${step.ask}. Quer que eu te ajude agora? Leva poucos minutos.`;
  return `${greeting} Vi que a ${clinic.nome} já está usando a agenda. O que achou até aqui? Tem algo que você queria e não encontrou?`;
}

export function whatsappHref(phone, message = "") {
  let digits = String(phone || "").replace(/\D/g, "");
  if (digits.length === 10 || digits.length === 11) digits = `55${digits}`;
  if (digits.length < 12 || digits.length > 15) return null;
  return `https://wa.me/${digits}${message ? `?text=${encodeURIComponent(message)}` : ""}`;
}

export function formatPhone(phone) {
  const digits = String(phone || "").replace(/\D/g, "").replace(/^55(?=\d{10,11}$)/, "");
  const match = /^(\d{2})(\d{4,5})(\d{4})$/.exec(digits);
  return match ? `(${match[1]}) ${match[2]}-${match[3]}` : String(phone || "Sem telefone");
}

export function waitingLabel(value, now = Date.now()) {
  const minutes = Math.max(0, Math.floor((now - new Date(value).getTime()) / 60_000));
  if (!Number.isFinite(minutes)) return "";
  if (minutes < 60) return `${minutes} min`;
  if (minutes < 48 * 60) return `${Math.floor(minutes / 60)} h`;
  return `${Math.floor(minutes / 1440)} dias`;
}

export function leadAlert(lead = {}, now = Date.now()) {
  if (lead.status === "novo" && !lead.primeiro_contato_em) return { tone: "danger", text: `Esperando há ${waitingLabel(lead.created_at, now)}` };
  if (isOpen(lead.status) && lead.proxima_acao_em && Date.parse(lead.proxima_acao_em) <= now) return { tone: "warn", text: "Retorno atrasado" };
  return null;
}

// Texto livre em filtro do PostgREST: sem caracteres que mudem a consulta.
export function safeSearch(value) {
  return String(value || "").replace(/[^\p{L}\p{N}@.\-_ ]/gu, " ").replace(/\s+/g, " ").trim().slice(0, 80);
}

// Planilhas executam células que começam com = + - @; o apóstrofo impede isso.
export function csvCell(value) {
  let content = String(value ?? "");
  if (/^[=+\-@\t\r]/.test(content)) content = `'${content}`;
  return /[;"\r\n]/.test(content) ? `"${content.replaceAll('"', '""')}"` : content;
}

const slugPart = (value) => String(value || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "").slice(0, 80);
export function buildCampaignUrl({ base = "https://clinicas.nexawi.com.br/teste-gratis", channel = "instagram", campaign = "", ad = "" } = {}) {
  const url = new URL(base);
  url.searchParams.set("utm_source", slugPart(channel) || "instagram");
  url.searchParams.set("utm_medium", "pago");
  if (slugPart(campaign)) url.searchParams.set("utm_campaign", slugPart(campaign));
  if (slugPart(ad)) url.searchParams.set("utm_content", slugPart(ad));
  return url.toString();
}
