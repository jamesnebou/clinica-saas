import Image from "next/image";
import Link from "next/link";
import { CalendarX, Check, CircleCheck, Clock, FileCheck, MessageCircle, Minus, NotebookPen, Wallet, X } from "lucide-react";
import { MarketingTracking } from "@/components/marketing/marketing-tracking";
import { MarketingSectionView, PlanCta } from "@/components/marketing/plan-cta";
import { TrackedAnchor, TrackedLink } from "@/components/marketing/tracked-link";
import { COMPANY } from "@/lib/company.mjs";
import { marketingWhatsAppHref } from "@/lib/marketing/commercial-links.mjs";
import { toMarketingPlans } from "@/lib/marketing/plans";
import { resolveAudience } from "@/lib/marketing/trial-audiences.mjs";
import { minimumPlanFor } from "@/lib/saas/plan-entitlements.mjs";
import { getSystemPlans } from "@/lib/saas/plans";
import { AudienceProvider } from "../teste-gratis/audience";
import { SalesVideo } from "../teste-gratis/sales-video";
import { TrackedDetails, TrialForm } from "../teste-gratis/trial-form";
import { CinemaMotion, CinemaSticky, DemoButton, SystemVideo } from "./motion";
import "./cinema.css";

const title = "A cliente marca sozinha | Teste a NexaWi Clínicas por 14 dias";
const description = "Agenda, ficha da cliente, financeiro e site de agendamento para quem atende com hora marcada. Teste 14 dias grátis, sem cartão.";
// Página para anúncios. Fica fora do Google para não disputar com /teste-gratis.
export const metadata = {
  title, description,
  alternates: { canonical: "/teste-gratis2" },
  robots: { index: false, follow: true },
  openGraph: { title, description, url: "/teste-gratis2", type: "website", images: [{ url: "/marketing/estetica/hero.jpg", width: 1672, height: 941, alt: "Profissional de beleza atendendo uma cliente" }] },
};

const PRICING_VIEW = { location: "teste_gratis2", segment: "beleza" };
const scene = [["s0", "site"], ["f2", "servico"], ["f6", "dados"], ["f7", "revisa"], ["ag1", "pronto"]];
const steps = [
  { mark: "Ela escolhe", title: "Serviço, profissional e horário, pelo celular", text: "O site mostra só o que está livre. Você pode pedir um sinal para reservar.", image: "f6", alt: "Tela de agendamento no site" },
  { mark: "Você vê", title: "O horário entra na agenda do dia", text: "Nome, procedimento, profissional e valor, sem copiar nada da conversa.", image: "ag1", alt: "Agenda do dia" },
  { mark: "Você atende", title: "A ficha lembra o que já foi feito", text: "Histórico, anamnese e fotos da cliente ficam no mesmo lugar.", image: "fi_h", alt: "Histórico da cliente" },
  { mark: "Você recebe", title: "O financeiro mostra o que entrou e o que falta", text: "O dia fecha com o valor recebido e o que ainda está em aberto.", image: "fn0", alt: "Financeiro do negócio" },
];
// Desenho de um dia de trabalho: tamanho de cada horário e se está ocupado.
const businesses = [
  { name: "Salão", text: "Cada profissional com a sua agenda.", day: [[2], [1, 1], [3], [1, 1], [2, 1]] },
  { name: "Unhas", text: "Horários curtos, um atrás do outro, sem se atropelar.", day: [[1, 1], [1, 1], [1], [1, 1], [1, 1], [1], [1, 1]] },
  { name: "Cílios e sobrancelhas", text: "O que foi feito da última vez, sempre à mão.", day: [[2, 1], [1], [2, 1], [2, 1]] },
  { name: "Maquiagem", text: "Datas reservadas com sinal quando você quiser.", day: [[1], [5, 1], [1]] },
  { name: "Estética", text: "Anamnese, fotos e histórico na ficha da cliente.", day: [[2, 1], [3, 1], [1], [2, 1]] },
];
// Tudo o que o sistema faz hoje. O plano ao lado de cada item vem do catálogo, pelo recurso no fim da linha.
const features = [
  { name: "Marcar", items: [
    ["Agenda por profissional", "O sistema não aceita duas clientes no mesmo horário com a mesma pessoa.", "agenda"],
    ["Site com agendamento", "Seus serviços, preços e horários livres, abertos dia e noite.", "site"],
    ["Sinal na reserva", "Você escolhe em quais serviços pedir.", "pagamentos"],
    ["Endereço próprio", "O site do seu negócio com o seu domínio.", "dominio_personalizado"],
  ] },
  { name: "Atender", items: [
    ["Ficha da cliente", "O que ela já fez, quando fez e com quem.", "clientes"],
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
    ["Funil de vendas", "Acompanhe cada interessada até o horário marcado.", "crm"],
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
// Compara com tipos de ferramenta, não com marcas. "sim" ajuda, "meio" depende, "nao" não resolve.
const compare = (price) => [
  { name: "Como a cliente marca", us: "Sozinha, pelo seu site", others: [["nao", "Caderno e WhatsApp", "Espera você responder"], ["nao", "Planilha", "Espera você responder"], ["meio", "App só de agenda", "Depende do aplicativo"]] },
  { name: "Duas clientes no mesmo horário", us: "O sistema não deixa", others: [["nao", "Caderno e WhatsApp", "Você descobre quando elas chegam"], ["nao", "Planilha", "Só se alguém conferir"], ["sim", "App só de agenda", "Em geral, evita"]] },
  { name: "O que ela já fez com você", us: "Na ficha, com fotos e termos", others: [["nao", "Caderno e WhatsApp", "Perdido entre páginas e conversas"], ["meio", "Planilha", "Se alguém lembrou de anotar"], ["meio", "App só de agenda", "Depende do aplicativo"]] },
  { name: "Quanto entrou hoje", us: "Já está no financeiro", others: [["nao", "Caderno e WhatsApp", "Você soma no fim do dia"], ["meio", "Planilha", "Você digita e confere"], ["meio", "App só de agenda", "Às vezes fica em outro sistema"]] },
  { name: "Quanto custa", us: `A partir de ${price} por mês`, others: [["meio", "Caderno e WhatsApp", "Grátis, mas toma a sua noite"], ["meio", "Planilha", "Grátis, mas alguém preenche"], ["meio", "App só de agenda", "Varia. Veja o que vem junto"]] },
];
const MARKS = { sim: [Check, "Resolve"], meio: [Minus, "Depende"], nao: [X, "Não resolve"] };
const takeaways = [
  ["A agenda e o site de agendamento.", "A cliente escolhe o horário livre e você vê na hora."],
  ["A ficha de cada cliente.", "Histórico, anamnese, termos e fotos no mesmo lugar."],
  ["O financeiro do seu negócio.", "O que entrou, o que falta receber e o sinal das reservas."],
  ["As aulas em vídeo.", "Curtas, dentro do sistema, para você e a equipe."],
  ["Ajuda para começar.", "Travou em alguma parte? Chame a NexaWi no WhatsApp."],
  ["14 dias para usar de verdade.", "Sem cartão. O que você registrar continua guardado."],
];
const places = [["pc", "No computador", "Na recepção, com a agenda do dia aberta."], ["note", "No notebook", "Em casa, para fechar o caixa sem planilha."], ["tablet", "No iPad ou tablet", "Na sala, com a ficha da cliente à mão."], ["cel", "No celular", "Em qualquer lugar, entre um atendimento e outro."]];
const PLAN_NAMES = { growth: "A partir do Growth", premium: "No Premium" };
const ribbon = ["14 dias grátis", "sem cartão", "da agenda ao caixa", "14 dias grátis", "sem cartão", "da agenda ao caixa"];

const Screen = ({ name, alt = "", ...props }) => <Image src={`/marketing/teste-gratis2/${name}.webp`} width={620} height={1294} alt={alt} unoptimized {...props} />;
const Grid = () => <div className="malha" aria-hidden="true"><b /><b /><i /><i /></div>;
const Mark = ({ kind }) => { const [Icon, label] = MARKS[kind]; return <span className={`marca marca--${kind}`} role="img" aria-label={label}><Icon size={16} strokeWidth={3} /></span>; };
const Device = ({ kind, width, height }) => <div className={`tela tela--${kind}`} data-lugar={kind}><div><Image src={`/marketing/teste-gratis2/uso-${kind}.webp`} width={width} height={height} alt="" unoptimized loading="eager" fetchPriority="low" /></div></div>;
const Cta = ({ place }) => <div className="chama"><TrackedAnchor href="#comecar" eventName="cta_click" eventData={{ location: `teste_gratis2_${place}` }} className="botao">Testar 14 dias grátis</TrackedAnchor><span>Sem cartão.</span></div>;
const Words = ({ children }) => children.split(" ").map((word, index) => <span key={index}><span className="pal">{word}</span>{" "}</span>);

export default async function CinemaTrialPage({ searchParams }) {
  const audience = resolveAudience((await searchParams)?.para);
  const plans = toMarketingPlans(await getSystemPlans());
  return (
    <AudienceProvider initial={audience.id}>
    <div className="cine" suppressHydrationWarning>
      <script dangerouslySetInnerHTML={{ __html: "document.currentScript.parentElement.classList.add('js')" }} />
      <MarketingTracking segment={audience.id} pageType="trial_landing" contentName="Teste grátis NexaWi Clínicas (cinema)" />
      <header className="topo"><div className="miolo">
        <Image src="/nexawi-clinicas.png" alt="NexaWi Clínicas" width={188} height={94} priority />
        <Link href="/login-cliente">Entrar</Link>
      </div></header>
      <main>
        <section id="abertura" className="abre">
          <canvas data-campo="#celular" data-onda="pronto" aria-hidden="true" />
          <div className="miolo">
            <div>
              <h1>A cliente marca sozinha. <span className="luz acende">Você só atende.</span></h1>
              <p className="apoio">Seu site mostra os horários livres, ela escolhe e o atendimento já aparece na sua agenda.</p>
              <div className="acoes"><TrackedAnchor href="#comecar" eventName="cta_click" eventData={{ location: "teste_gratis2_abertura" }} className="botao">Testar 14 dias grátis</TrackedAnchor><DemoButton place="abertura" /></div>
              <p className="nota">Não pedimos cartão. A demonstração abre sem cadastro.</p>
            </div>
            <div id="celular" className="aparelho" data-cena="site:1700,servico:1700,dados:1700,revisa:1900,pronto:3000" data-final="pronto" role="img" aria-label="A cliente escolhe o serviço e o horário no site, e o atendimento aparece na agenda">
              <div className="vidro">{scene.map(([name, stage]) => <Screen key={name} name={name} data-em={stage} loading="eager" />)}</div>
              <p className="aviso" data-em="pronto">Novo horário na agenda<small>Juliana, sexta às 14:00</small></p>
            </div>
          </div>
        </section>

        <section className="frase"><div className="frase__palco miolo"><p className="frase__texto"><Words>São nove da noite. O último atendimento acabou. E ainda falta</Words><span className="luz pal">responder todo mundo.</span></p></div></section>

        <section className="secao"><div className="miolo filme">
          <div><h2>Veja como fica <span className="luz acende">com a NexaWi.</span></h2><p className="apoio">Agenda, ficha da cliente, financeiro e site de agendamento no mesmo lugar. Em 2 minutos você entende.</p><Cta place="video" /></div>
          <div className="filme__tela"><SalesVideo src="/marketing/teste-gratis/video.mp4" poster="/marketing/teste-gratis/video.webp" duration="2 minutos" /></div>
        </div></section>

        <section className="secao meio"><Grid /><div className="miolo">
          <div className="cabeca centro"><h2>Este é o sistema. <span className="luz acende">Funcionando.</span></h2><p className="apoio">Marcar um horário, ver o dinheiro do mês e abrir os gráficos. Tudo sem sair do lugar.</p></div>
          <div className="note" data-avanca=""><div className="note__corpo">
            <div className="note__tampa"><SystemVideo src="/marketing/teste-gratis2/sistema.mp4" poster="/marketing/teste-gratis2/sistema.webp" /></div>
            <div className="note__base" aria-hidden="true"><div className="note__teclas">{Array.from({ length: 65 }, (_, index) => <i key={index} />)}</div><span /></div>
            <div className="note__borda" aria-hidden="true" />
          </div></div>
          <p className="nota centro">Gravação do sistema real, com dados de demonstração.</p>
          <div className="experimenta"><h3>Agora mexa você.</h3><p className="apoio">Marque um horário, abra uma ficha, veja o financeiro. É tudo de mentira, então não tem como estragar nada.</p><DemoButton place="notebook" /></div>
        </div></section>

        <section className="secao"><div className="miolo">
          <div className="cabeca"><h2 className="titulo">Um atendimento, do pedido ao caixa.</h2><p className="apoio">Acompanhe a Juliana. Cada passo dela já deixa o próximo pronto para você.</p></div>
          <div className="passos">
            <div className="passos__lista">
              {steps.map((step) => <article key={step.mark} className="passo"><span className="passo__n">{step.mark}</span><h3>{step.title}</h3><p className="apoio">{step.text}</p><div className="aparelho"><div className="vidro"><Screen name={step.image} alt={step.alt} loading="eager" /></div></div></article>)}
            </div>
            <div className="passos__palco" />
          </div>
          <div className="fecho"><p className="nota">Telas do sistema, com dados de demonstração.</p><Cta place="passos" /></div>
        </div></section>

        <section className="folha secao"><div className="miolo">
          <div className="cabeca"><h2 className="titulo">Menos uma coisa <span className="luz acende">para conferir.</span></h2></div>
          <div className="duplas">
            <article className="cartao" data-entra=""><div className="mesa" data-cena="livre:1100,clara:1500,cheio:1200,outra:2600" data-final="outra" aria-hidden="true"><div className="horas"><i>13:00</i><i>13:30</i><i className="alvo">14:00<b data-em="clara">14:00</b><b className="cheio" data-em="cheio outra">14:00</b></i><i>14:30</i><i>15:00</i><i>15:30</i></div><p className="recado boa" data-em="clara">Juliana reservou 14:00</p><p className="recado" data-em="outra">Para a próxima cliente, 14:00 já não aparece</p></div><h3>Horário ocupado sai da lista</h3><p className="apoio">Quem entra depois só vê o que continua livre.</p></article>
            <article className="cartao" data-entra=""><div className="mesa" data-cena="valor:1300,sinal:1500,pago:2600" data-final="pago" aria-hidden="true"><p className="linha"><span>Microderme corporal</span><b>R$ 699,00</b></p><p className="linha" data-em="sinal pago"><span>Sinal para reservar</span><b>R$ 209,70</b></p><p className="recado boa" data-em="pago">Sinal pago, horário reservado</p></div><h3>O compromisso começa antes do dia</h3><p className="apoio">Você decide em quais serviços quer pedir sinal.</p></article>
          </div>
        </div></section>

        <section className="trilho secao"><div className="trilho__palco"><div className="miolo"><h2 className="titulo">Feito para quem atende com hora marcada.</h2></div>
          <div className="trilho__fila" tabIndex={0} role="region" aria-label="Tipos de negócio">
            {businesses.map((item) => <article key={item.name} className="cartao quem"><div className="dia" aria-hidden="true">{item.day.map(([size, busy], index) => <i key={index} style={{ "--t": size }} className={busy ? "on" : undefined} />)}</div><h3>{item.name}</h3><p>{item.text}</p></article>)}
          </div></div></section>

        <section className="folha secao"><div className="miolo">
          <div className="cabeca centro"><h2>Compare com o que <span className="luz acende">você usa hoje.</span></h2></div>
          <div className="compara">{compare(plans[0]?.price || "R$ 69").map((row) => <article key={row.name}>
            <h3>{row.name}</h3>
            <div className="compara__linha">
              <p className="compara__nos"><Mark kind="sim" /><span><small>NexaWi Clínicas</small><b>{row.us}</b></span></p>
              {row.others.map(([kind, name, text]) => <p key={name}><Mark kind={kind} /><span><small>{name}</small>{text}</span></p>)}
            </div>
          </article>)}</div>
          <p className="nota centro">Comparação por tipo de ferramenta. Cada aplicativo tem recursos e preços próprios.</p>
          <div className="centro"><Cta place="comparativo" /></div>
        </div></section>

        <section className="secao meio leva"><Grid /><div className="miolo">
          <div className="cabeca centro"><h2>Abre onde <span className="luz acende">você estiver.</span></h2><p className="apoio">Sem instalar nada. O mesmo acesso e os mesmos dados em todos os aparelhos.</p></div>
          <div className="lugares" data-cena="pc:2600,note:2600,tablet:2600,cel:2600" data-final="pc">
            <div className="lugares__palco" aria-hidden="true"><Device kind="pc" width={1440} height={810} /><Device kind="note" width={1200} height={750} /><Device kind="tablet" width={768} height={1024} /><Device kind="cel" width={620} height={1294} /></div>
            <ul>{places.map(([id, name, text]) => <li key={id} data-lugar={id}><b>{name}</b><span>{text}</span></li>)}</ul>
          </div>
          <div className="recibo"><h3>O que você leva</h3><ul>{takeaways.map(([name, text]) => <li key={name}><Check size={20} strokeWidth={3} aria-hidden="true" /><p><b>{name}</b> {text}</p></li>)}</ul><Cta place="leva" /></div>
        </div></section>

        <section className="secao"><div className="miolo">
          <div className="cabeca"><h2 className="titulo">Recurso por recurso.</h2><p className="apoio">O que não tem etiqueta já vem em todos os planos.</p></div>
          {features.map((group) => <div key={group.name} className="grupo"><h3>{group.name}</h3><ul>{group.items.map(([name, text, capability]) => { const plan = PLAN_NAMES[minimumPlanFor(capability)]; return <li key={name}><h4>{name}{plan ? <span>{plan}</span> : null}</h4><p>{text}</p></li>; })}</ul></div>)}
          <Cta place="recursos" />
        </div></section>

        <div className="fita" aria-hidden="true"><div className="fita__faixa">{[0, 1].map((copy) => <div key={copy}>{ribbon.map((text, index) => <span key={index}>{text}</span>)}</div>)}</div></div>

        <section id="planos" className="folha secao"><div className="miolo">
          <MarketingSectionView targetId="planos" eventName="pricing_view" metadata={PRICING_VIEW} />
          <div className="cabeca"><h2 className="titulo">Quanto custa <span className="luz acende">depois do teste.</span></h2><p className="apoio">Preço por negócio, por mês. Você testa o plano que escolher.</p></div>
          <div className="planos">{plans.map((plan) => <article key={plan.slug} className={`plano ${plan.highlight ? "plano--forte" : ""}`}>
            <h3>{plan.name}{plan.highlight ? <span>Recomendado</span> : null}</h3>
            <p className="plano__preco"><b>{plan.price}</b> por mês</p>
            <ul>{[...plan.highlights, ...plan.limits].map((item) => <li key={item}><Check size={19} aria-hidden="true" />{item}</li>)}</ul>
            <PlanCta plan={plan.slug} segment={audience.id} label="Testar este plano" className="plano__botao" />
          </article>)}</div>
        </div></section>

        <section className="secao meio"><Grid /><div className="miolo">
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
              <p className="apoio">A cliente marca pelo site, a agenda se organiza e o dinheiro aparece no financeiro.</p>
              <Cta place="caminhos" />
            </article>
          </div>
        </div></section>

        <section className="secao meio"><Grid /><div className="miolo">
          <div className="viva oferta"><span className="viva__fundo" />
            <div>
              <h2>Use por 14 dias <span className="luz acende">no seu negócio.</span></h2>
              <p className="apoio">Deixe seu contato, crie uma senha e confirme o e-mail. Depois, cadastre um profissional e um serviço, e a agenda já abre.</p>
              <p className="apoio">Só paga se decidir assinar.</p>
              <div className="duvida"><p className="apoio">Quer olhar antes de criar a conta?</p><DemoButton place="oferta" /></div>
            </div>
            <div id="comecar" className="ficha"><TrialForm /></div>
          </div>
        </div></section>

        <section className="folha secao"><div className="miolo perguntas"><h2>Antes de testar</h2><div>
          <TrackedDetails question="Preciso colocar cartão?">Não. Você cria o acesso e usa por 14 dias. Só paga se decidir assinar depois.</TrackedDetails>
          <TrackedDetails question="O que acontece quando o teste acaba?">O sistema pausa os novos cadastros e agendamentos. O que você já registrou continua guardado, e basta assinar para seguir de onde parou.</TrackedDetails>
          <TrackedDetails question="A cliente precisa baixar aplicativo?">Não. Ela marca pelo seu site, direto no navegador. Você também usa pelo navegador, no celular ou no computador. Se preferir, coloque o ícone da NexaWi na tela e abra como aplicativo.</TrackedDetails>
          <TrackedDetails question="Trabalho sozinha. Serve para mim?">Serve. O plano Starter foi feito para começar, e a cliente marca pelo site enquanto você atende. Como o sistema se chama NexaWi Clínicas, você vai ver a palavra “clínica” em algumas telas.</TrackedDetails>
          <TrackedDetails question="Não entendo de tecnologia. Consigo usar?">Sim. O sistema tem tutoriais em vídeo e a NexaWi ajuda você a começar pelo WhatsApp.</TrackedDetails>
          <TrackedDetails question="A recepção consegue ver o financeiro?">Só se você permitir. No Growth e no Premium, você escolhe o que cada pessoa da equipe pode acessar.</TrackedDetails>
          <TrackedDetails question="Trabalho na área da saúde. Vocês atendem?">Sim. A NexaWi também atende {[["odontologia", ", "], ["fisioterapia", ", "], ["medicina", " e "], ["psicologia", ""]].map(([slug, after]) => <span key={slug}><Link href={`/${slug}`} className="font-bold underline">{slug}</Link>{after}</span>)}.</TrackedDetails>
          <TrackedDetails question="Posso cancelar?">Pode. O cancelamento é feito por você, na área de assinatura do sistema.</TrackedDetails>
          <TrackedDetails question="Com quem eu falo se travar?">Com a NexaWi, <TrackedAnchor href={marketingWhatsAppHref("teste")} target="_blank" rel="noopener noreferrer" eventName="whatsapp_click" eventData={{ location: "teste_gratis2_duvidas" }} className="font-bold underline">pelo WhatsApp</TrackedAnchor>.</TrackedDetails>
        </div></div></section>
      </main>
      <footer className="rodape"><div className="miolo">
        <p>{COMPANY.productName}<br />CNPJ {COMPANY.document}<br />{COMPANY.contactEmail}<br />WhatsApp {COMPANY.whatsapp}</p>
        <nav aria-label="Rodapé">{[["/demo", "Ver demonstração"], ["/privacidade", "Privacidade"], ["/termos", "Termos"]].map(([href, label]) => <TrackedLink key={href} href={href} prefetch={false} eventName={href === "/demo" ? "demo_click" : "cta_click"} eventData={{ location: "teste_gratis2_rodape" }}>{label}</TrackedLink>)}</nav>
      </div></footer>
      <CinemaSticky />
      <CinemaMotion />
    </div>
    </AudienceProvider>
  );
}
