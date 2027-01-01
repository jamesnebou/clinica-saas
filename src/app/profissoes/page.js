import Image from "next/image";
import Link from "next/link";
import { Check } from "lucide-react";
import { MarketingTracking } from "@/components/marketing/marketing-tracking";
import { MarketingSectionView, PlanCta } from "@/components/marketing/plan-cta";
import { TrackedAnchor, TrackedLink } from "@/components/marketing/tracked-link";
import { COMPANY } from "@/lib/company.mjs";
import { marketingWhatsAppHref } from "@/lib/marketing/commercial-links.mjs";
import { toMarketingPlans } from "@/lib/marketing/plans";
import { getSystemPlans } from "@/lib/saas/plans";
import { AudienceProvider } from "../teste-gratis/audience";
import { TrackedDetails, TrialForm } from "../teste-gratis/trial-form";
import { CinemaMotion, CinemaSticky, DemoButton, SystemVideo } from "../teste-gratis2/motion";
import { ProfessionPicker } from "./picker";
import { PROFESSIONS } from "./professions.mjs";
import { Anywhere, Compare, FeatureList, LessToCheck, MadeFor, TwoPaths } from "./sections";
import "../teste-gratis2/cinema.css";
import "./profissoes.css";

const title = "O que todas essas profissões têm em comum? | NexaWi Clínicas";
const description = "Agenda, ficha, financeiro e site de agendamento para quem atende com hora marcada. Teste 14 dias grátis, sem cartão.";
// Responde à pergunta do story das profissões. Fica fora do Google, como as outras páginas de anúncio.
export const metadata = {
  title, description,
  alternates: { canonical: "/profissoes" },
  robots: { index: false, follow: true },
  openGraph: { title, description, url: "/profissoes", type: "website" },
};

const PAGE = "profissoes";
// Abertura: a cada etapa uma profissão acende e um horário dela entra na agenda.
const wheel = [
  ["odontologia", "Avaliação", "Dentista, sexta às 14:00", "left:0;top:5%", -7], ["manicure", "Pé e mão", "Manicure, sexta às 15:30", "right:0;top:9%", 6],
  ["psicologia", "Sessão individual", "Psicólogo, segunda às 9:00", "left:-2%;top:38%", 4], ["barbearia", "Corte e barba", "Barbeiro, quinta às 18:00", "right:-2%;top:42%", -5],
  ["fisioterapia", "Sessão", "Fisioterapeuta, terça às 8:00", "left:2%;top:70%", -4], ["nutricao", "Retorno", "Nutricionista, quarta às 11:00", "right:1%;top:73%", 7],
];
const steps = [
  { mark: "O cliente escolhe", title: "Serviço, profissional e horário, pelo celular", text: "O site mostra só o que está livre. Você pode pedir um sinal para reservar.", image: "tela-servico", alt: "Escolha do serviço no site de agendamento" },
  { mark: "Você vê", title: "O horário entra na agenda do dia", text: "Nome, serviço, profissional e valor, sem copiar nada da conversa.", image: "tela-agenda", alt: "Agenda do dia" },
  { mark: "Você atende", title: "A ficha lembra o que já foi feito", text: "Histórico, anamnese e termos de cada cliente no mesmo lugar.", image: "tela-ficha", alt: "Histórico do cliente" },
  { mark: "Você recebe", title: "O financeiro mostra o que entrou e o que falta", text: "O dia fecha com o valor recebido e o que ainda está em aberto.", image: "fn0", alt: "Financeiro do negócio" },
];
const takeaways = [
  ["A agenda e o site de agendamento.", "O cliente escolhe o horário livre e você vê na hora."],
  ["A ficha de cada cliente.", "Histórico, anamnese, termos e fotos no mesmo lugar."],
  ["O financeiro do seu negócio.", "O que entrou, o que falta receber e o sinal das reservas."],
  ["Os seus serviços, do seu jeito.", "Nome, preço, duração e quem faz cada um."],
  ["Ajuda para começar.", "Aulas curtas dentro do sistema e a NexaWi no WhatsApp."],
  ["14 dias para usar de verdade.", "Sem cartão. O que você registrar continua guardado."],
];
const ribbon = PROFESSIONS.filter((item) => item.id !== "outra").map((item) => item.label);

const css = (text) => Object.fromEntries(text.split(";").map((part) => part.split(":")));
// As telas dos passos carregam junto com a página: deixadas para depois, ficam na fila atrás do vídeo em internet lenta.
const Screen = ({ name, alt = "", ...props }) => <Image src={`/marketing/${name.startsWith("tela") ? "profissoes" : "teste-gratis2"}/${name}.webp`} width={620} height={1294} alt={alt} unoptimized {...props} />;
const Grid = () => <div className="malha" aria-hidden="true"><b /><b /><i /><i /></div>;
const Cta = ({ place }) => <div className="chama"><TrackedAnchor href="#comecar" eventName="cta_click" eventData={{ location: `${PAGE}_${place}` }} className="botao">Testar 14 dias grátis</TrackedAnchor><span>Sem cartão.</span></div>;
const Words = ({ children }) => children.split(" ").map((word, index) => <span key={index}><span className="pal">{word}</span>{" "}</span>);

export default async function ProfessionsPage({ searchParams }) {
  const wanted = (await searchParams)?.para;
  const first = PROFESSIONS.find((item) => item.id === wanted) || PROFESSIONS[0];
  const plans = toMarketingPlans(await getSystemPlans());
  return (
    <AudienceProvider initial={first.id} options={PROFESSIONS}>
    <div className="cine" suppressHydrationWarning>
      <script dangerouslySetInnerHTML={{ __html: "document.currentScript.parentElement.classList.add('js')" }} />
      <MarketingTracking segment={PAGE} pageType="trial_landing" contentName="Todas as profissões NexaWi Clínicas" />
      <header className="topo"><div className="miolo">
        <span className="assina" role="img" aria-label="NexaWi Clínicas"><Image src="/marketing/profissoes/logo.webp" alt="" width={400} height={124} unoptimized priority /><b aria-hidden="true">CLÍNICAS</b></span>
        <Link href="/login-cliente">Entrar</Link>
      </div></header>
      <main>
        <section id="abertura" className="abre">
          <canvas data-campo="#roda" data-onda={wheel.map(([id]) => id).join(" ")} aria-hidden="true" />
          <div className="miolo">
            <div>
              <div className="leque" aria-hidden="true">{wheel.map(([id], index) => <Image key={id} src={`/marketing/profissoes/${id}.webp`} width={480} height={640} alt="" unoptimized loading="eager" style={{ "--n": index }} />)}</div>
              <h1 className="resposta">O que elas têm em comum? <span className="luz acende">Hora marcada.</span></h1>
              <p className="apoio">Muda a profissão, mas todas precisam de agenda, ficha, site e financeiro andando juntos. É isso que a NexaWi Clínicas faz.</p>
              <div className="acoes"><TrackedAnchor href="#comecar" eventName="cta_click" eventData={{ location: `${PAGE}_abertura` }} className="botao">Testar 14 dias grátis</TrackedAnchor><DemoButton place="abertura" page={PAGE} /></div>
              <p className="nota">Não pedimos cartão. A demonstração abre sem cadastro.</p>
            </div>
            <div id="roda" className="roda" data-cena={wheel.map(([id]) => `${id}:2000`).join(",")} data-final="odontologia" role="img" aria-label="Seis profissões diferentes, cada uma com um horário entrando na mesma agenda">
              {wheel.map(([id, , , place, turn]) => <div key={id} className="foto" data-em={id} style={{ ...css(place), "--r": `${turn}deg` }}><Image src={`/marketing/profissoes/${id}.webp`} width={480} height={640} alt="" unoptimized loading="eager" /></div>)}
              <div className="aparelho"><div className="vidro"><Screen name="tela-agenda" loading="eager" /></div></div>
              {wheel.map(([id, service, when]) => <p key={id} className="aviso" data-em={id}>{service}<small>{when}</small></p>)}
            </div>
          </div>
        </section>

        <section className="folha secao"><div className="miolo">
          <div className="cabeca"><h2 className="titulo">Toque na <span className="luz acende">sua profissão.</span></h2><p className="apoio">Veja como fica um dia parecido com o seu.</p></div>
          <ProfessionPicker />
          <div className="centro"><Cta place="escolha" /></div>
        </div></section>

        <section className="frase"><div className="frase__palco miolo"><p className="frase__texto"><Words>Muda a profissão. Muda o atendimento. Mas a correria para organizar tudo é</Words><span className="luz pal">a mesma.</span></p></div></section>

        <section className="secao meio"><Grid /><div className="miolo">
          <div className="cabeca centro"><h2>Este é o sistema. <span className="luz acende">Funcionando.</span></h2><p className="apoio">Marcar um horário, ver o dinheiro do mês e abrir os gráficos. Tudo sem sair do lugar.</p></div>
          <div className="note" data-avanca=""><div className="note__corpo">
            <div className="note__tampa"><SystemVideo src="/marketing/teste-gratis2/sistema.mp4" poster="/marketing/teste-gratis2/sistema.webp" /></div>
            <div className="note__base" aria-hidden="true"><div className="note__teclas">{Array.from({ length: 65 }, (_, index) => <i key={index} />)}</div><span /></div>
            <div className="note__borda" aria-hidden="true" />
          </div></div>
          <p className="nota centro">Gravação do sistema real, com dados de demonstração.</p>
          <div className="experimenta"><h3>Agora mexa você.</h3><p className="apoio">A demonstração usa um negócio de estética inventado. No seu, entram os seus serviços, preços e horários.</p><DemoButton place="notebook" page={PAGE} /></div>
        </div></section>

        <section className="secao"><div className="miolo">
          <div className="cabeca"><h2 className="titulo">Um atendimento, do pedido ao caixa.</h2><p className="apoio">O caminho é o mesmo em qualquer profissão. Cada passo já deixa o próximo pronto.</p></div>
          <div className="passos">
            <div className="passos__lista">
              {steps.map((step) => <article key={step.mark} className="passo"><span className="passo__n">{step.mark}</span><h3>{step.title}</h3><p className="apoio">{step.text}</p><div className="aparelho"><div className="vidro"><Screen name={step.image} alt={step.alt} loading="eager" /></div></div></article>)}
            </div>
            <div className="passos__palco" />
          </div>
          <div className="fecho"><p className="nota">Telas do sistema, com serviços e nomes de exemplo.</p><Cta place="passos" /></div>
        </div></section>

        <LessToCheck />

        <MadeFor />

        <Compare price={plans[0]?.price || "R$ 69"}><Cta place="comparativo" /></Compare>

        <section className="secao meio leva"><Grid /><div className="miolo">
          <Anywhere />
          <div className="recibo"><h3>O que você leva</h3><ul>{takeaways.map(([name, text]) => <li key={name}><Check size={20} strokeWidth={3} aria-hidden="true" /><p><b>{name}</b> {text}</p></li>)}</ul><Cta place="leva" /></div>
        </div></section>

        <FeatureList><Cta place="recursos" /></FeatureList>

        <div className="fita" aria-hidden="true"><div className="fita__faixa">{[0, 1].map((copy) => <div key={copy}>{ribbon.map((text) => <span key={text}>{text}</span>)}</div>)}</div></div>

        <section id="planos" className="folha secao"><div className="miolo">
          <MarketingSectionView targetId="planos" eventName="pricing_view" metadata={{ location: PAGE, segment: PAGE }} />
          <div className="cabeca"><h2 className="titulo">Quanto custa <span className="luz acende">depois do teste.</span></h2><p className="apoio">Preço por negócio, por mês. Você testa o plano que escolher.</p></div>
          <div className="planos">{plans.map((plan) => <article key={plan.slug} className={`plano ${plan.highlight ? "plano--forte" : ""}`}>
            <h3>{plan.name}{plan.highlight ? <span>Recomendado</span> : null}</h3>
            <p className="plano__preco"><b>{plan.price}</b> por mês</p>
            <ul>{[...plan.highlights, ...plan.limits].map((item) => <li key={item}><Check size={19} aria-hidden="true" />{item}</li>)}</ul>
            <PlanCta plan={plan.slug} segment={PAGE} label="Testar este plano" className="plano__botao" />
          </article>)}</div>
        </div></section>

        <section className="secao meio"><Grid /><div className="miolo"><TwoPaths><Cta place="caminhos" /></TwoPaths></div></section>

        <section className="secao meio"><Grid /><div className="miolo">
          <div className="viva oferta"><span className="viva__fundo" />
            <div>
              <h2>Use por 14 dias <span className="luz acende">na sua profissão.</span></h2>
              <p className="apoio">Deixe seu contato, crie uma senha e confirme o e-mail. Depois, cadastre um profissional e um serviço, e a agenda já abre.</p>
              <p className="apoio">Só paga se decidir assinar.</p>
              <div className="duvida"><p className="apoio">Quer olhar antes de criar a conta?</p><DemoButton place="oferta" page={PAGE} /></div>
            </div>
            <div id="comecar" className="ficha"><TrialForm /></div>
          </div>
        </div></section>

        <section className="folha secao"><div className="miolo perguntas"><h2>Antes de testar</h2><div>
          <TrackedDetails question="Minha profissão não está na lista. Serve?">Se você atende com hora marcada, vale testar: você cadastra os seus serviços, preços e horários. Na dúvida, <TrackedAnchor href={marketingWhatsAppHref("teste")} target="_blank" rel="noopener noreferrer" eventName="whatsapp_click" eventData={{ location: `${PAGE}_duvidas` }} className="font-bold underline">pergunte no WhatsApp</TrackedAnchor>.</TrackedDetails>
          <TrackedDetails question="Por que se chama NexaWi Clínicas?">É o nome do sistema. Você vai ver as palavras “clínica” e “paciente” em algumas telas, mas ele funciona para qualquer negócio com hora marcada.</TrackedDetails>
          <TrackedDetails question="Sou dentista. Tem odontograma?">Ainda não. Hoje você usa a agenda, a ficha com anamnese, termos, fotos e evolução, o site e o financeiro.</TrackedDetails>
          <TrackedDetails question="Preciso colocar cartão?">Não. Você cria o acesso e usa por 14 dias. Só paga se decidir assinar depois.</TrackedDetails>
          <TrackedDetails question="O que acontece quando o teste acaba?">O sistema pausa os novos cadastros e agendamentos. O que você já registrou continua guardado, e basta assinar para seguir de onde parou.</TrackedDetails>
          <TrackedDetails question="O cliente precisa baixar aplicativo?">Não. O agendamento é pelo seu site, direto no navegador. Você também usa pelo navegador, no celular ou no computador.</TrackedDetails>
          <TrackedDetails question="Trabalho sozinho ou sozinha. Serve para mim?">Serve. O plano Starter foi feito para começar, e o cliente marca pelo site enquanto você atende.</TrackedDetails>
          <TrackedDetails question="Posso cancelar?">Pode. O cancelamento é feito por você, na área de assinatura do sistema.</TrackedDetails>
        </div></div></section>
      </main>
      <footer className="rodape"><div className="miolo">
        <p>{COMPANY.productName}<br />CNPJ {COMPANY.document}<br />{COMPANY.contactEmail}<br />WhatsApp {COMPANY.whatsapp}</p>
        <nav aria-label="Rodapé">{[["/demo", "Ver demonstração"], ["/privacidade", "Privacidade"], ["/termos", "Termos"]].map(([href, label]) => <TrackedLink key={href} href={href} prefetch={false} eventName={href === "/demo" ? "demo_click" : "cta_click"} eventData={{ location: `${PAGE}_rodape` }}>{label}</TrackedLink>)}</nav>
      </div></footer>
      <CinemaSticky page={PAGE} />
      <CinemaMotion />
    </div>
    </AudienceProvider>
  );
}
