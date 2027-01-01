import Image from "next/image";
import { CalendarX, Check, CircleCheck, Clock, FileCheck, MessageCircle, Minus, NotebookPen, Wallet, X } from "lucide-react";
import { minimumPlanFor } from "@/lib/saas/plan-entitlements.mjs";

// Mesmas seções de /teste-gratis2, com textos que servem para qualquer profissão com hora marcada.

// Desenho de um dia de trabalho: tamanho de cada horário e se está ocupado.
const routines = [
  { name: "Saúde", who: "Dentista, fisioterapeuta, podólogo", text: "Anamnese, termos e evolução na ficha de cada pessoa.", day: [[2, 1], [1, 1], [1], [2, 1], [1, 1]] },
  { name: "Consulta", who: "Psicólogo, nutricionista", text: "Sessões e retornos na agenda, com o histórico à mão.", day: [[2, 1], [2, 1], [1], [2, 1]] },
  { name: "Beleza", who: "Manicure, cabeleireiro, maquiador", text: "Horários curtos e longos no mesmo dia, sem se atropelar.", day: [[1, 1], [1, 1], [3, 1], [1], [1, 1]] },
  { name: "Estética e bem-estar", who: "Esteticista, massoterapeuta, spa", text: "O que foi feito da última vez e o que vem depois.", day: [[2, 1], [1], [3, 1], [1, 1]] },
  { name: "Barbearia e tatuagem", who: "Barbeiro, tatuador", text: "Cada profissional com a sua agenda e sinal quando você quiser.", day: [[1, 1], [1, 1], [1], [4, 1]] },
  { name: "Movimento", who: "Instrutor de pilates, personal trainer", text: "As aulas do dia e quem ainda falta pagar.", day: [[1, 1], [1, 1], [1, 1], [1], [1, 1], [1, 1]] },
];
// O plano ao lado de cada item vem do catálogo, pelo recurso no fim da linha.
const features = [
  { name: "Marcar", items: [
    ["Agenda por profissional", "O sistema não aceita dois clientes no mesmo horário com a mesma pessoa.", "agenda"],
    ["Site com agendamento", "Seus serviços, preços e horários livres, abertos dia e noite.", "site"],
    ["Sinal na reserva", "Você escolhe em quais serviços pedir.", "pagamentos"],
    ["Endereço próprio", "O site do seu negócio com o seu domínio.", "dominio_personalizado"],
  ] },
  { name: "Atender", items: [
    ["Ficha do cliente", "O que foi feito, quando e com quem.", "clientes"],
    ["Anamnese e termos", "Guardados na ficha, junto da evolução.", "prontuario"],
    ["Fotos de antes e depois", "No histórico de cada cliente.", "prontuario"],
    ["Serviços e profissionais", "Preço, duração e quem faz cada um.", "procedimentos"],
  ] },
  { name: "Receber", items: [
    ["Entradas do dia", "Cada atendimento já alimenta o financeiro.", "financeiro"],
    ["Contas a pagar, pacotes e parcelas", "Com fluxo de caixa para ver o que vem pela frente.", "financeiro_avancado"],
    ["Comissões", "O valor de cada profissional calculado.", "comissoes"],
    ["Conciliação", "Confira se o que entrou bate com o que foi vendido.", "conciliacao"],
    ["Resultado do mês", "O que entrou, o que saiu e o que sobrou.", "dre"],
  ] },
  { name: "Crescer", items: [
    ["Funil de vendas", "Acompanhe cada pessoa interessada até o horário marcado.", "crm"],
    ["Central de WhatsApp", "Funciona depois de conectar o número do seu negócio.", "whatsapp"],
    ["Automações", "Tarefas de rotina organizadas por regras que você define.", "automacoes"],
    ["Relatórios", "Gráficos do que está crescendo e do que pede atenção.", "bi"],
    ["Lojinha, pedidos e estoque", "Venda produtos no seu site.", "ecommerce"],
  ] },
  { name: "Cuidar da equipe", items: [
    ["Permissões por pessoa", "Você decide quem vê o financeiro e cada área do sistema.", "team_permissions"],
    ["Tutoriais em vídeo", "Aulas curtas dentro do sistema para você e a equipe.", "agenda"],
  ] },
];
const PLAN_NAMES = { growth: "A partir do Growth", premium: "No Premium" };
// Compara com tipos de ferramenta, não com marcas. "sim" ajuda, "meio" depende, "nao" não resolve.
const compare = (price) => [
  { name: "Como o cliente marca", us: "Sozinho, pelo seu site", others: [["nao", "Espera você responder"], ["nao", "Espera você responder"], ["meio", "Depende do aplicativo"]] },
  { name: "Dois clientes no mesmo horário", us: "O sistema não deixa", others: [["nao", "Você descobre quando eles chegam"], ["nao", "Só se alguém conferir"], ["sim", "Em geral, evita"]] },
  { name: "O que já foi feito", us: "Na ficha, com fotos e termos", others: [["nao", "Perdido entre páginas e conversas"], ["meio", "Se alguém lembrou de anotar"], ["meio", "Depende do aplicativo"]] },
  { name: "Quanto entrou hoje", us: "Já está no financeiro", others: [["nao", "Você soma no fim do dia"], ["meio", "Você digita e confere"], ["meio", "Às vezes fica em outro sistema"]] },
  { name: "Quanto custa", us: `A partir de ${price} por mês`, others: [["meio", "Grátis, mas toma a sua noite"], ["meio", "Grátis, mas alguém preenche"], ["meio", "Varia. Veja o que vem junto"]] },
];
const TOOLS = ["Caderno e WhatsApp", "Planilha", "App só de agenda"];
const MARKS = { sim: [Check, "Resolve"], meio: [Minus, "Depende"], nao: [X, "Não resolve"] };
const devices = [
  ["pc", "No computador", "Na recepção, com a agenda do dia aberta.", "teste-gratis2/uso-pc", 1440, 810],
  ["note", "No notebook", "Em casa, para fechar o caixa sem planilha.", "teste-gratis2/uso-note", 1200, 750],
  ["tablet", "No iPad ou tablet", "Na sala, com a ficha do cliente à mão.", "profissoes/uso-tablet", 768, 1024],
  ["cel", "No celular", "Em qualquer lugar, entre um atendimento e outro.", "profissoes/tela-agenda", 620, 1294],
];
const Mark = ({ kind }) => { const [Icon, label] = MARKS[kind]; return <span className={`marca marca--${kind}`} role="img" aria-label={label}><Icon size={16} strokeWidth={3} /></span>; };

export function LessToCheck() {
  return (
    <section className="folha secao"><div className="miolo">
      <div className="cabeca"><h2 className="titulo">Menos uma coisa <span className="luz acende">para conferir.</span></h2></div>
      <div className="duplas">
        <article className="cartao" data-entra=""><div className="mesa" data-cena="livre:1100,clara:1500,cheio:1200,outra:2600" data-final="outra" aria-hidden="true"><div className="horas"><i>13:00</i><i>13:30</i><i className="alvo">14:00<b data-em="clara">14:00</b><b className="cheio" data-em="cheio outra">14:00</b></i><i>14:30</i><i>15:00</i><i>15:30</i></div><p className="recado boa" data-em="clara">Carlos reservou 14:00</p><p className="recado" data-em="outra">Para a próxima pessoa, 14:00 já não aparece</p></div><h3>Horário ocupado sai da lista</h3><p className="apoio">Quem entra depois só vê o que continua livre.</p></article>
        <article className="cartao" data-entra=""><div className="mesa" data-cena="valor:1300,sinal:1500,pago:2600" data-final="pago" aria-hidden="true"><p className="linha"><span>Primeira consulta</span><b>R$ 180,00</b></p><p className="linha" data-em="sinal pago"><span>Sinal para reservar</span><b>R$ 36,00</b></p><p className="recado boa" data-em="pago">Sinal pago, horário reservado</p></div><h3>O compromisso começa antes do dia</h3><p className="apoio">Você decide em quais serviços quer pedir sinal.</p></article>
      </div>
    </div></section>
  );
}

export function MadeFor() {
  return (
    <section className="trilho secao"><div className="trilho__palco"><div className="miolo"><h2 className="titulo">Feito para quem atende com hora marcada.</h2></div>
      <div className="trilho__fila" tabIndex={0} role="region" aria-label="Tipos de atendimento">
        {routines.map((item) => <article key={item.name} className="cartao quem"><div className="dia" aria-hidden="true">{item.day.map(([size, busy], index) => <i key={index} style={{ "--t": size }} className={busy ? "on" : undefined} />)}</div><h3>{item.name}</h3><p><b>{item.who}.</b> {item.text}</p></article>)}
      </div></div></section>
  );
}

export function Compare({ price, children }) {
  return (
    <section className="folha secao"><div className="miolo">
      <div className="cabeca centro"><h2>Compare com o que <span className="luz acende">você usa hoje.</span></h2></div>
      <div className="compara">{compare(price).map((row) => <article key={row.name}>
        <h3>{row.name}</h3>
        <div className="compara__linha">
          <p className="compara__nos"><Mark kind="sim" /><span><small>NexaWi Clínicas</small><b>{row.us}</b></span></p>
          {row.others.map(([kind, text], index) => <p key={TOOLS[index]}><Mark kind={kind} /><span><small>{TOOLS[index]}</small>{text}</span></p>)}
        </div>
      </article>)}</div>
      <p className="nota centro">Comparação por tipo de ferramenta. Cada aplicativo tem recursos e preços próprios.</p>
      <div className="centro">{children}</div>
    </div></section>
  );
}

export function Anywhere() {
  return (
    <>
      <div className="cabeca centro"><h2>Abre onde <span className="luz acende">você estiver.</span></h2><p className="apoio">Sem instalar nada. O mesmo acesso e os mesmos dados em todos os aparelhos.</p></div>
      <div className="lugares" data-cena="pc:2600,note:2600,tablet:2600,cel:2600" data-final="pc">
        <div className="lugares__palco" aria-hidden="true">{devices.map(([kind, , , image, width, height]) => <div key={kind} className={`tela tela--${kind}`} data-lugar={kind}><div><Image src={`/marketing/${image}.webp`} width={width} height={height} alt="" unoptimized loading="eager" fetchPriority="low" /></div></div>)}</div>
        <ul>{devices.map(([id, name, text]) => <li key={id} data-lugar={id}><b>{name}</b><span>{text}</span></li>)}</ul>
      </div>
    </>
  );
}

export function FeatureList({ children }) {
  return (
    <section className="secao"><div className="miolo">
      <div className="cabeca"><h2 className="titulo">Recurso por recurso.</h2><p className="apoio">O que não tem etiqueta já vem em todos os planos.</p></div>
      {features.map((group) => <div key={group.name} className="grupo"><h3>{group.name}</h3><ul>{group.items.map(([name, text, capability]) => { const plan = PLAN_NAMES[minimumPlanFor(capability)]; return <li key={name}><h4>{name}{plan ? <span>{plan}</span> : null}</h4><p>{text}</p></li>; })}</ul></div>)}
      {children}
    </div></section>
  );
}

export function TwoPaths({ children }) {
  return (
    <>
      <div className="cabeca centro"><h2>Agora você tem <span className="luz acende">dois caminhos.</span></h2></div>
      <div className="caminhos">
        <article className="caminho">
          <div className="papeis" aria-hidden="true"><p><MessageCircle size={20} />Cliente esperando resposta</p><p><CalendarX size={20} />Dois nomes às 14:00</p><p><NotebookPen size={20} />Caixa para somar depois</p></div>
          <span className="marca marca--fim" aria-hidden="true"><X size={20} strokeWidth={3} /></span>
          <h3>Continuar como está</h3>
          <p className="apoio">Responder à noite, conferir o caderno e descobrir o caixa só no fim do mês.</p>
        </article>
        <article className="caminho caminho--luz viva"><span className="viva__fundo" />
          <div className="pilha" data-cena="a:900,b:900,c:3600" data-final="c" aria-hidden="true"><p data-em="a b c"><Clock size={20} />Horário marcado<CircleCheck size={20} /></p><p data-em="b c"><FileCheck size={20} />Ficha atualizada<CircleCheck size={20} /></p><p data-em="c"><Wallet size={20} />Pagamento no financeiro<CircleCheck size={20} /></p></div>
          <span className="marca marca--luz" aria-hidden="true"><Check size={20} strokeWidth={3} /></span>
          <h3>Testar a NexaWi</h3>
          <p className="apoio">O cliente marca pelo site, a agenda se organiza e o dinheiro aparece no financeiro.</p>
          {children}
        </article>
      </div>
    </>
  );
}
