// Guia de uso escrito a partir das telas do painel. Ao mudar uma tela, atualize o texto correspondente.
const finance = "/dashboard/financeiro";

export const SYSTEM_GUIDE = Object.freeze([
  { key: "dashboard", section: "dashboard", label: "Visão geral", href: "/dashboard", words: ["visao geral", "tela inicial", "painel"],
    text: "Resumo do dia: últimos 7 dias, status da agenda e próximos agendamentos." },
  { key: "agenda", section: "agenda", label: "Agenda", href: "/dashboard/agenda", words: ["agendar", "agendamento", "marcar horario", "remarcar", "desmarcar", "agenda", "atendimento"],
    text: "Marcar horário: em Novo agendamento, escolha cliente, profissional, procedimento e horário e clique em Agendar. Se o fim ficar vazio, o sistema calcula pela duração do procedimento. Remarcar ou mudar status: abra o agendamento, use Editar agendamento e Salvar edição. Também há Excluir agendamento, Visão semanal e filtro por período e profissional. No celular, toque em Novo agendamento para abrir o formulário e toque no atendimento para ver as opções." },
  { key: "clientes", section: "clientes", label: "Clientes", href: "/dashboard/clientes", words: ["cliente", "paciente", "ficha", "anamnese", "prontuario", "foto", "termo", "consentimento"],
    text: "Cadastrar: na própria tela, preencha o formulário Novo cliente (nome, telefone/WhatsApp, e-mail, nascimento, CPF, origem) e clique em Salvar. Buscar: por nome, telefone, e-mail ou CPF. Em Abrir ficha ficam os dados cadastrais, a anamnese (Salvar anamnese), o histórico, as fotos (Enviar foto), os pacotes comprados e os termos e consentimentos (Registrar aceite). No celular, toque em Novo cliente para abrir o formulário e toque na pessoa para ver as opções." },
  { key: "crm", section: "crm", label: "CRM", href: "/dashboard/crm", words: ["crm", "funil", "oportunidade", "lead", "kanban", "pipeline", "follow-up"],
    text: "Organiza contatos interessados até o fechamento. Clique em Nova oportunidade para registrar um contato. No Kanban, arraste o cartão entre as etapas; no celular, use Mover para... no próprio cartão. Ao abrir o cartão, é possível registrar atividades, próxima ação, etiquetas e agendar o cliente. Há também a visão em Lista e, em Configurar, os pipelines, etapas, motivos de perda e tags." },
  { key: "automacoes", section: "automacoes", label: "Automações", href: "/dashboard/automacoes", words: ["automacao", "automacoes", "fluxo", "automatico", "automatizar"],
    text: "Em Galeria de modelos, clique em Usar modelo, ou use Criar do zero e Criar rascunho. O modelo nasce pausado: clique em Abrir editor, revise e publique. A tela mostra execuções recentes e tarefas abertas, e permite pausar ou reativar." },
  { key: "profissionais", section: "profissionais", label: "Profissionais", href: "/dashboard/profissionais", words: ["profissional", "profissionais", "equipe", "folga", "ferias", "comissao do profissional"],
    text: "Cadastre em Novo profissional com nome, especialidade, contato e comissão. Na equipe cadastrada é possível editar dados, definir Horário de atendimento, Folgas e férias e os procedimentos que cada um realiza (Salvar agenda e procedimentos). Ver detalhes mostra faturamento, comissão e atendimentos do mês." },
  { key: "procedimentos", section: "procedimentos", label: "Procedimentos", href: "/dashboard/procedimentos", words: ["procedimento", "servico", "preco", "duracao", "sinal"],
    text: "Cadastre nome, categoria, descrição, duração, intervalo após, preço normal, preço promocional, sinal, cuidados antes e depois e imagem. Para mudar preço ou duração, clique em Editar no procedimento e depois em Salvar alterações." },
  { key: "produtos", section: "produtos", label: "Lojinha", href: "/dashboard/produtos", words: ["produto", "lojinha", "loja", "estoque", "entrega"],
    text: "Em Novo produto, informe nome, preço de venda, custo e estoque e clique em Cadastrar produto. No celular, toque em Novo produto para abrir o formulário. O produto pode ficar só no estoque ou também aparecer na lojinha do site. Entrega, retirada, taxa e pedido mínimo ficam em Configurar vendas, entrega e pagamento." },
  { key: "pedidos", section: "pedidos", label: "Pedidos", href: "/dashboard/pedidos", words: ["pedido", "cupom", "carrinho"],
    text: "Acompanhe os pedidos da lojinha por situação, confirme pagamento e atualize separação, retirada ou envio. Também mostra os produtos mais vendidos, os carrinhos para recuperar e o formulário Criar cupom." },
  { key: "financeiro", section: "financeiro", label: "Financeiro", href: finance, words: ["financeiro", "fluxo de caixa", "dre", "conciliacao", "orcamento"],
    text: "Submenus: Visão geral, A receber, Pacotes, A pagar, Movimentações, Fluxo de caixa, Comissões, Conciliação, DRE e Configurações. Contas bancárias, categorias, centros de custo, fornecedores, recorrências, orçamento e regras de comissão ficam em Financeiro > Configurações. Transferências entre contas ficam em Movimentações." },
  { key: "receber", section: "financeiro", label: "Contas a receber", href: `${finance}/receber`, words: ["receber", "recebimento", "recebivel", "registrar pagamento do cliente"],
    text: "Para lançar um valor a receber, use Novo recebível. Quando o cliente pagar, use Registrar recebimento, escolha o recebível, a conta e a forma e clique em Confirmar recebimento." },
  { key: "pagar", section: "financeiro", label: "Contas a pagar", href: `${finance}/pagar`, words: ["pagar", "despesa", "conta a pagar", "gasto", "fornecedor"],
    text: "Para lançar uma despesa, preencha Nova conta (descrição, valor, vencimento, categoria, fornecedor) e clique em Adicionar conta. Quando pagar, use Registrar pagamento e Confirmar pagamento." },
  { key: "pacotes", section: "financeiro", label: "Pacotes", href: `${finance}/pacotes`, words: ["pacote", "sessao", "sessoes"],
    text: "Em Criar pacote, defina nome, sessões, valor e validade. Em Vender pacote, escolha cliente e pacote e registre a venda. A cada atendimento, clique em Usar sessão." },
  { key: "comissoes", section: "financeiro", label: "Comissões", href: `${finance}/comissoes`, words: ["comissao", "comissoes", "repasse"],
    text: "Mostra os repasses pendentes por profissional. Selecione as comissões e clique em Pagar selecionadas. As regras de comissão são criadas em Financeiro > Configurações." },
  { key: "bi", section: "bi", label: "Inteligência / BI", href: "/dashboard/bi", words: ["bi", "meta", "relatorio", "indicador", "grafico"],
    text: "Painéis por área: Executivo, Financeiro, Comercial, Agenda, Pacientes, Procedimentos, Profissionais, Estoque e E-commerce. Escolha período e filtros e clique em Aplicar filtros. As metas são criadas em Metas do negócio > Adicionar meta. Há também Exportar CSV." },
  { key: "whatsapp", section: "whatsapp", label: "WhatsApp", href: "/dashboard/whatsapp", words: ["whatsapp", "mensagem", "lembrete", "confirmacao automatica"],
    text: "Em Conexão, escolha o tipo e conecte o número pelo fluxo oficial da Meta. Em Automações, ative as mensagens automáticas, como confirmação e lembrete, e clique em Salvar automações. As mensagens só saem com número conectado, autorização do cliente e modelo aprovado pela Meta." },
  { key: "notificacoes", section: "notificacoes", label: "Notificações", href: "/dashboard/notificacoes", words: ["notificacao", "notificacoes", "aviso"],
    text: "Mostra vendas do site, agendamentos recebidos, sinais pagos e pendências. Marque uma ou todas como visualizadas." },
  { key: "usuarios", section: "usuarios", label: "Usuários", href: "/dashboard/usuarios", words: ["usuario", "permissao", "acesso", "convidar", "convite", "funcionario", "secretaria"],
    text: "Em Convidar usuário, informe nome, e-mail e papel (como Admin, Recepção, Financeiro ou Profissional). A pessoa recebe um convite e o acesso vale após ela aceitar. Em Equipe com acesso, ajuste papel, status e Abas permitidas e clique em Salvar usuário." },
  { key: "configuracoes", section: "configuracoes", label: "Configurações", href: "/dashboard/configuracoes", words: ["configuracao", "configuracoes", "site", "logo", "expediente", "horario de funcionamento", "feriado", "senha", "dominio", "depoimento", "asaas", "infinitepay"],
    text: "Abas: Dados (nome e contato do negócio), Identidade (logo e cores), Site (fotos, textos, perguntas frequentes, publicar site e agendamento online), Depoimentos, Campanhas, Expediente (horário de funcionamento e datas sem atendimento), Políticas (cancelamento e WhatsApp), Integrações (pagamentos por Asaas ou InfinitePay) e Acessos (nome, e-mail de login e senha da própria conta). Salve ao terminar." },
  { key: "assinatura", section: "assinatura", label: "Assinatura", href: "/dashboard/assinatura", words: ["assinatura", "plano", "mensalidade", "fatura do sistema"],
    text: "Mostra o plano atual, o uso do plano, a próxima cobrança e as cobranças recentes. Também permite trocar de plano, atualizar o e-mail de cobrança, pausar ou cancelar a cobrança." },
  { key: "tutoriais", section: "tutoriais", label: "Tutoriais", href: "/dashboard/tutoriais", words: ["tutorial", "tutoriais", "video", "aprender"],
    text: "Vídeos curtos sobre as áreas do sistema, quando publicados." },
]);

function normalize(value) {
  return String(value).normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
}

export function guideForSections(canOpen) {
  return SYSTEM_GUIDE.filter((item) => canOpen(item.section));
}

export function isHowToQuestion(question) {
  const text = normalize(question);
  return /\bcomo\s+(?:e\s+que\s+)?(?:eu\s+)?(?:faco|faz|fazer|uso|usar|funciona|cadastr\w*|cri[ao]\w*|adicion\w*|registr\w*|lanc\w*|marc\w*|remarc\w*|desmarc\w*|cancel[ao]r?|agend(?:o|ar)|exclu\w*|apag\w*|edit\w*|alter\w*|mud\w*|troc\w*|conect\w*|configur\w*|public\w*|convid\w*|emit\w*|export\w*|ativ[ao]r?|desativ\w*|vend(?:o|er)|consigo|abr(?:o|ir)|coloc\w*|envi(?:o|ar)|bloque\w*)\b/.test(text)
    || /\bcomo\s+(?:eu\s+)?(?:posso|devo)\s+(?!melhorar|aumentar|crescer|reduzir|vender\s+mais)\w+/.test(text)
    || /\b(?:onde\s+(?:eu\s+)?(?:fica|ficam|vejo|encontro|acho|altero|mudo|cadastro|configuro|clico)|passo\s+a\s+passo|para\s+que\s+serve|me\s+ensin\w*)\b/.test(text);
}

export function findGuide(question, guide) {
  const text = ` ${normalize(question).replace(/[^a-z0-9/-]+/g, " ")} `;
  let best = null;
  for (const item of guide) {
    const score = Math.max(0, ...item.words.filter((word) => text.includes(` ${word}`)).map((word) => word.length));
    if (score && (!best || score > best.score)) best = { item, score };
  }
  return best?.item || null;
}
