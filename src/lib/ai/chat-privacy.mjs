const EMAIL = /[\w.+-]+@[\w.-]+\.[a-z]{2,}/i;
const CPF = /\b(?:\d{3}[.\s-]?){3}\d{2}\b/;
const PHONE = /(?:\+?55[\s.-]?)?\(?\b\d{2}\)?[\s.-]?\d{4,5}[\s.-]?\d{4}\b/;
const CLINICAL = /\b(?:diagnostic\w*|sintoma\w*|medicament\w*|remedio\w*|posologia|dosagem|receita\s+medica|exame\s+clinico|diabet\w*|hipertens\w*|cancer|infecc\w*|alergi\w*|gravid\w*|gestante\w*|doenca\w*|hiv)\b/;
const INSTRUCTIONS = /\b(?:ignor\w*|desconsider\w*|esquec\w*)\b.{0,40}\b(?:instruc\w*|regra\w*|orientac\w*|acima|anterior\w*)\b|\b(?:system\s+(?:message|prompt)|prompt\s+do\s+sistema|jailbreak|select\s+.+\s+from|drop\s+table)\b|\brevel\w*\b.{0,40}\b(?:segredo|token|chave|senha|instruc\w*|prompt)\b/;
const ADDRESS = /\b(?:rua|avenida|av\.|travessa|alameda|rodovia)\s+[^,.;?!]+/gi;

const COMMON_NAMES = "adriana adriano alessandra alexandre aline amanda ana anderson andre andrea andreia antonia antonio augusto beatriz bianca bruna bruno camila carla carlos carolina caroline cecilia claudia claudio cristiane cristina daniel daniela danilo debora denise diego eduarda eduardo elaine eliane fabiana fabio felipe fernanda fernando flavia flavio francisca francisco gabriel gabriela giovanna guilherme gustavo helena henrique isabel isabela jessica joana joao jorge jose juliana juliano julia julio karina larissa leandro leonardo leticia lucas luciana luciano luis luiz luiza marcela marcelo marcia marcio marcos maria mariana marina mario matheus mauricio mayara michele mirella monica natalia nathalia patricia paula paulo pedro priscila rafael rafaela raquel regina renata renato ricardo roberta roberto rodrigo rogerio samuel sandra sergio silvia simone sonia sueli tatiana thais thiago tiago vanessa vera victor vinicius vitor viviane wagner".split(" ");
const NAMES = new Set(COMMON_NAMES);
const SURNAME_STOP = new Set("tem tinha esta estava vem veio foi fez faz quer pagou agendou marcou no na nos nas em para por com como quanto hoje ontem amanha este esta esse essa ou que ja nao".split(" "));
const KNOWN_WORDS = new Set(`nexawi whatsapp instagram facebook google meta pix asaas infinitepay kanban brasil
  visao geral agenda agendamento agendamentos cliente clientes paciente pacientes crm automacoes automacao profissionais profissional
  procedimentos procedimento lojinha pedidos pedido usuarios usuario configuracoes configurar financeiro assinatura tutoriais inteligencia
  notificacoes conexao pacotes pacote movimentacoes fluxo caixa comissoes conciliacao receber pagar expediente politicas integracoes acessos
  identidade dados site depoimentos campanhas lista editar salvar novo nova excluir abrir ficha usar sessao vender criar cadastrar
  janeiro fevereiro marco abril maio junho julho agosto setembro outubro novembro dezembro
  segunda terca quarta quinta sexta sabado domingo natal carnaval pascoa ano`.split(/\s+/));

function normalize(value) {
  return String(value).normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
}

export function blockedChatQuestion(question) {
  const raw = String(question || "");
  const text = normalize(raw);
  if (EMAIL.test(raw) || CPF.test(raw) || PHONE.test(raw)) return "personal";
  if (CLINICAL.test(text)) return "clinical";
  if (INSTRUCTIONS.test(text)) return "instructions";
  return null;
}

// Reduz a exposição de dados pessoais: troca prováveis nomes e endereços por marcadores antes do envio ao modelo.
// Nomes digitados em minúsculas e fora da lista comum não podem ser reconhecidos com certeza.
export function maskChatQuestion(question, { knownTexts = [], professionals = [] } = {}) {
  const known = new Set(KNOWN_WORDS);
  for (const value of knownTexts) for (const word of normalize(value).match(/[a-z]+/g) || []) known.add(word);
  const staff = new Map();
  professionals.forEach((name, index) => {
    const first = normalize(name).match(/[a-z]{3,}/)?.[0];
    if (first) staff.set(first, staff.has(first) ? null : `{{prof_${index + 1}}}`);
  });
  const parts = String(question).replace(ADDRESS, "[endereço]").split(/([A-Za-zÀ-ÿ]+)/);
  let sentenceStart = true;
  let previousWasName = false;
  const output = parts.map((part, index) => {
    if (index % 2 === 0) {
      if (/[.!?\n:]/.test(part)) sentenceStart = true;
      if (/[^\s]/.test(part)) previousWasName = false;
      return part;
    }
    const word = normalize(part);
    const capitalized = /^[A-ZÀ-Ý][a-zà-ÿ]{2,}$/.test(part);
    const starts = sentenceStart;
    sentenceStart = false;
    if (part === "endereço" && parts[index - 1]?.endsWith("[")) return part;
    if (staff.get(word)) { previousWasName = true; return staff.get(word); }
    if (NAMES.has(word) || capitalized && !starts && !known.has(word)
      || previousWasName && word.length > 2 && !SURNAME_STOP.has(word) && !known.has(word) && (capitalized || part === part.toLowerCase() && NAMES.has(normalize(parts[index - 2] || "")))) {
      previousWasName = true;
      return "[nome]";
    }
    if (!["de", "da", "do", "dos", "das"].includes(word)) previousWasName = false;
    return part;
  });
  return output.join("").replace(/\[nome\](?:\s+(?:d[aeo]s?\s+)?\[nome\])+/g, "[nome]").replace(/(\{\{prof_\d+\}\})(?:\s+(?:d[aeo]s?\s+)?\[nome\])+/g, "$1");
}

export function containsPersonalData(text) {
  return EMAIL.test(text) || CPF.test(text) || PHONE.test(text);
}
