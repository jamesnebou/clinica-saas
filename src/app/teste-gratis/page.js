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
import { resolveAudience } from "@/lib/marketing/trial-audiences.mjs";
import { AudienceHeadline, AudiencePicker, AudienceProvider } from "./audience";
import { LiveClinic, MissedCalculator } from "./live-clinic";
import { SalesVideo } from "./sales-video";
import styles from "./trial.module.css";
import { StickyTrialButton, TrackedDetails, TrialForm } from "./trial-form";

const title = "Teste grátis por 14 dias | Sistema para salão, estética e beleza";
const description = "Agenda, ficha da cliente, financeiro e site de agendamento para salão, unhas, maquiagem, cílios e estética. Teste por 14 dias, sem cartão.";
export const metadata = {
  title, description,
  alternates: { canonical: "/teste-gratis" },
  openGraph: { title, description, url: "/teste-gratis", type: "website", images: [{ url: "/marketing/estetica/hero.jpg", width: 1672, height: 941, alt: "Profissional de beleza atendendo uma cliente" }] },
};

const benefits = [
  { image: "agenda", width: 900, height: 806, alt: "Lista de atendimentos do dia com situação de cada horário e botão de WhatsApp", title: "O dia inteiro em uma tela", text: "Veja quem confirmou, quem ainda não pagou e chame a cliente no WhatsApp com um toque. O sistema não deixa marcar duas pessoas no mesmo horário com a mesma profissional." },
  { image: "site", width: 640, height: 1205, alt: "Escolha de procedimentos no site de agendamento, com preço e duração", title: "A cliente marca sozinha, até de madrugada", text: "Você ganha um site com seus serviços, preços e horários livres. Você pode pedir um sinal na hora de marcar para reduzir faltas.", tall: true },
  { image: "financeiro", width: 1000, height: 293, alt: "Valor recebido no período e saldo de caixa", title: "Saiba quanto entrou e quanto falta receber", text: "Cada atendimento já alimenta o financeiro. No fim do mês, você não precisa somar caderno, maquininha e Pix." },
  { image: "ficha", width: 800, height: 1074, alt: "Histórico de procedimentos de uma cliente com data, profissional e valor", title: "O histórico de cada cliente à mão", text: "Tudo o que ela já fez, quando fez e com quem, além das fotos de antes e depois. Se o seu trabalho pede, a ficha também guarda anamnese e termos.", tall: true },
];
// Trocar aqui quando a VSL gravada pelo James ficar pronta.
const salesVideo = { src: "/marketing/teste-gratis/video.mp4", poster: "/marketing/teste-gratis/video.webp", duration: "2 minutos" };
// Coluna, linha e atraso de cada horário que acende no fundo.
const slots = [[1, 1, 0], [9, 0, 1.6], [5, 7, 2.4], [12, 3, 3.1], [0, 5, 4.2], [7, 2, 5], [14, 6, 5.8], [3, 9, 6.6], [11, 8, 7.4], [6, 5, 8.3], [15, 1, 9.1], [2, 3, 9.8]];
const PRICING_VIEW = { location: "teste_gratis", segment: "beleza" };
const planExtras = {
  starter: ["Agenda, clientes e fichas", "Site com agendamento", "Financeiro do negócio"],
  growth: ["Tudo do Starter", "Funil de vendas e automações", "Comissões e permissões da equipe"],
  premium: ["Tudo do Growth", "Lojinha e controle de estoque", "Resultado gerencial (DRE)"],
};
const segmentLinks = [["odontologia", "odontologia"], ["fisioterapia", "fisioterapia"], ["medicina", "medicina"], ["psicologia", "psicologia"]];

export default async function TrialLandingPage({ searchParams }) {
  const audience = resolveAudience((await searchParams)?.para);
  const plans = toMarketingPlans(await getSystemPlans());
  return (
    <AudienceProvider initial={audience.id}>
    <main className="min-h-screen overflow-x-hidden bg-white text-neutral-950">
      <MarketingTracking segment={audience.id} pageType="trial_landing" contentName="Teste grátis NexaWi Clínicas" />
      <section className={styles.hero}>
        <div className={styles.slots} aria-hidden="true">{slots.map(([x, y, delay]) => <i key={`${x}-${y}`} style={{ "--x": x, "--y": y, "--d": `${delay}s` }} />)}</div>
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-5 sm:px-8">
          <Image src="/nexawi-clinicas.png" alt="NexaWi Clínicas" width={188} height={94} priority className="h-10 w-auto" />
          <Link href="/login-cliente" className="inline-flex min-h-11 items-center px-2 text-sm font-semibold text-white/80">Entrar</Link>
        </div>
        <div className="mx-auto grid max-w-6xl gap-8 px-5 pb-12 pt-3 sm:px-8 lg:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)] lg:items-center lg:gap-14 lg:pb-16 lg:pt-6">
          <div>
            <AudienceHeadline className="text-[2rem] font-black leading-[1.08] tracking-tight sm:text-5xl" />
            <p className="mb-5 mt-3 max-w-xl text-base leading-7 text-white/80 lg:text-lg">A cliente marca, a agenda se organiza e o dinheiro aparece no financeiro. Teste 14 dias grátis, sem cartão.</p>
            <AudiencePicker />
            <LiveClinic />
          </div>
          <div id="comecar" className="order-3 scroll-mt-6 rounded-2xl bg-white p-5 text-neutral-950 sm:p-7 lg:order-2"><TrialForm /></div>
          <div className="order-2 grid gap-7 lg:order-3 lg:col-span-2 lg:mt-10 lg:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)] lg:items-center lg:gap-14">
            <div>
              <h2 className="text-3xl font-black leading-tight tracking-tight sm:text-4xl">Nunca ouviu falar da NexaWi? Veja como funciona.</h2>
              <p className="mt-3 max-w-xl text-base leading-7 text-white/80 lg:text-lg lg:leading-8">É um sistema que junta agenda, ficha da cliente, financeiro e site de agendamento. Você deixa o caderno, a planilha e as conversas soltas de lado.</p>
            </div>
            <SalesVideo {...salesVideo} />
          </div>
        </div>
      </section>

      <section className="bg-[#b34c05] text-white">
        <div className="mx-auto max-w-6xl px-5 py-14 sm:px-8 lg:py-20">
          <h2 className="max-w-2xl text-3xl font-black leading-tight tracking-tight sm:text-4xl">Quanto as faltas custam para você?</h2>
          <p className="mb-8 mt-3 max-w-xl text-base leading-7 sm:text-lg">Mexa nos valores e veja a sua conta. Com a NexaWi, você pode pedir um sinal na hora de marcar para reduzir faltas.</p>
          <MissedCalculator />
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-5 py-14 sm:px-8 lg:py-24">
        <h2 className="max-w-2xl text-3xl font-black leading-tight tracking-tight sm:text-4xl">O que muda na sua rotina</h2>
        <div className="mt-10 space-y-14 lg:mt-14 lg:space-y-24">
          {benefits.map((item, index) => (
            <article key={item.title} className="grid gap-6 lg:grid-cols-2 lg:items-center lg:gap-16">
              <div className={index % 2 ? "lg:order-2" : ""}><h3 className="text-2xl font-black leading-tight sm:text-3xl">{item.title}</h3><p className="mt-3 max-w-xl text-base leading-7 text-neutral-700 sm:text-lg sm:leading-8">{item.text}</p></div>
              <div className={`${styles.screen} flex justify-center overflow-hidden rounded-2xl bg-[#171514] p-4 sm:p-8`}><Image src={`/marketing/teste-gratis/${item.image}.webp`} alt={item.alt} width={item.width} height={item.height} sizes="(max-width: 1024px) 90vw, 460px" className={`h-auto rounded-xl ${item.tall ? "w-full max-w-[270px]" : "w-full"}`} /></div>
            </article>
          ))}
        </div>
        <p className="mt-8 text-sm text-neutral-600">Telas reais do sistema, com dados de demonstração.</p>
      </section>

      <section className="bg-[#f1f0ee]">
        <div className="mx-auto max-w-6xl px-5 py-14 sm:px-8 lg:py-20">
          <h2 className="text-3xl font-black tracking-tight sm:text-4xl">Como começar</h2>
          <ol className={`${styles.track} mt-8 grid gap-9 lg:grid-cols-3 lg:gap-10`}>
            {[["Crie seu acesso", "Nome, e-mail, WhatsApp e senha. Não pedimos cartão."], ["Cadastre o básico", "Um profissional e um serviço já bastam para abrir a agenda."], ["Marque o primeiro horário", "Use com clientes de verdade durante os 14 dias. Depois você decide se assina."]].map(([name, text], index) => <li key={name} className="relative z-10 flex gap-4 lg:flex-col"><span className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-[#171514] text-xl font-black text-white">{index + 1}</span><div><h3 className="text-xl font-black">{name}</h3><p className="mt-1.5 text-base leading-7 text-neutral-700">{text}</p></div></li>)}
          </ol>
          <TrackedAnchor href="#comecar" eventName="cta_click" eventData={{ location: "teste_gratis_passos" }} className="mt-9 inline-flex min-h-13 w-full items-center justify-center rounded-lg bg-[#c4570a] px-7 text-base font-bold text-white hover:bg-[#a94a07] sm:w-auto">Testar 14 dias grátis</TrackedAnchor>
        </div>
      </section>

      <section id="planos" className="mx-auto max-w-6xl px-5 py-14 sm:px-8 lg:py-24">
        <MarketingSectionView targetId="planos" eventName="pricing_view" metadata={PRICING_VIEW} />
        <h2 className="text-3xl font-black tracking-tight sm:text-4xl">Quanto custa depois do teste</h2>
        <p className="mt-3 max-w-2xl text-base leading-7 text-neutral-700 sm:text-lg">Preço fechado por negócio, por mês. Você testa o plano que escolher.</p>
        <div className="mt-9 grid gap-4 lg:grid-cols-3">
          {plans.map((plan) => (
            <article key={plan.slug} className={`${styles.plan} flex flex-col rounded-2xl bg-white p-6 ${plan.highlight ? "border-2 border-[#c4570a]" : "border border-neutral-300"}`}>
              <h3 className="text-xl font-black">{plan.name}{plan.highlight ? <span className="ml-2 align-middle text-sm font-bold text-[#a94a07]">Recomendado</span> : null}</h3>
              <p className="mt-3"><strong className="text-4xl font-black tracking-tight">{plan.price}</strong> <span className="text-neutral-600">por mês</span></p>
              <ul className="mt-5 flex-1 space-y-2.5 text-base">{[...(planExtras[plan.slug] || []), ...plan.limits].map((item) => <li key={item} className="flex gap-2.5"><Check size={19} className="mt-0.5 shrink-0 text-[#c4570a]" aria-hidden="true" />{item}</li>)}</ul>
              <PlanCta plan={plan.slug} segment={audience.id} label="Testar este plano" className={`mt-6 flex min-h-12 items-center justify-center gap-2 rounded-lg px-5 text-base font-bold ${plan.highlight ? "bg-[#c4570a] text-white hover:bg-[#a94a07]" : "border border-neutral-400 text-neutral-950 hover:border-neutral-950"}`} />
            </article>
          ))}
        </div>
      </section>

      <section className="border-t border-neutral-300">
        <div className="mx-auto max-w-3xl px-5 py-14 sm:px-8 lg:py-20">
          <h2 className="mb-6 text-3xl font-black tracking-tight sm:text-4xl">Dúvidas comuns</h2>
          <TrackedDetails question="Preciso colocar cartão para testar?">Não. Você cria o acesso e usa por 14 dias. Só paga se decidir assinar depois.</TrackedDetails>
          <TrackedDetails question="O que acontece quando o teste acaba?">O sistema pausa os novos cadastros e agendamentos. O que você já registrou continua guardado, e basta assinar para seguir de onde parou.</TrackedDetails>
          <TrackedDetails question="Não entendo de tecnologia. Consigo usar?">Sim. O sistema tem tutoriais em vídeo e a NexaWi ajuda você a começar pelo WhatsApp.</TrackedDetails>
          <TrackedDetails question="Preciso instalar alguma coisa?">Não. Ele abre no navegador do celular, do tablet ou do computador.</TrackedDetails>
          <TrackedDetails question="A recepção consegue ver o financeiro?">Só se você permitir. No Growth e no Premium, você escolhe o que cada pessoa da equipe pode acessar.</TrackedDetails>
          <TrackedDetails question="Posso cancelar?">Pode. O cancelamento é feito por você, na área de assinatura do sistema.</TrackedDetails>
          <TrackedDetails question="Não tenho clínica. Serve para mim?">Serve. Salão, manicure, maquiadora, designer de cílios e sobrancelhas usam a mesma agenda, os mesmos cadastros e o mesmo financeiro. O sistema se chama NexaWi Clínicas, então você vai ver a palavra “clínica” em algumas telas.</TrackedDetails>
          <TrackedDetails question="Trabalho sozinha. Vale a pena?">Sim. O plano Starter foi feito para começar, e a cliente marca pelo site enquanto você atende.</TrackedDetails>
          <TrackedDetails question="Trabalho na área da saúde. Vocês atendem?">Sim. A NexaWi também atende {segmentLinks.map(([slug, name], index) => <span key={slug}>{index ? index === segmentLinks.length - 1 ? " e " : ", " : ""}<Link href={`/${slug}`} className="font-bold underline">{name}</Link></span>)}.</TrackedDetails>
          <div className="mt-10 flex flex-col gap-3 sm:flex-row">
            <TrackedAnchor href="#comecar" eventName="cta_click" eventData={{ location: "teste_gratis_final" }} className="inline-flex min-h-13 items-center justify-center rounded-lg bg-[#c4570a] px-7 text-base font-bold text-white hover:bg-[#a94a07]">Testar 14 dias grátis</TrackedAnchor>
            <TrackedAnchor href={marketingWhatsAppHref("teste")} target="_blank" rel="noopener noreferrer" eventName="whatsapp_click" eventData={{ location: "teste_gratis_final" }} className="inline-flex min-h-13 items-center justify-center rounded-lg border border-neutral-400 px-7 text-base font-bold">Tirar dúvida no WhatsApp</TrackedAnchor>
          </div>
        </div>
      </section>

      <footer className="bg-[#141414] px-5 pb-28 pt-10 lg:pb-6 text-sm text-white/75 sm:px-8">
        <div className="mx-auto flex max-w-6xl flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
          <p className="leading-6">{COMPANY.productName}<br />CNPJ {COMPANY.document}<br />{COMPANY.contactEmail}<br />WhatsApp {COMPANY.whatsapp}</p>
          <nav aria-label="Rodapé" className="flex flex-wrap gap-x-5 gap-y-1">{[["/demo", "Ver demonstração"], ["/privacidade", "Privacidade"], ["/termos", "Termos"]].map(([href, label]) => <TrackedLink key={href} href={href} prefetch={false} eventName={href === "/demo" ? "demo_click" : "cta_click"} eventData={{ location: "teste_gratis_rodape" }} className="inline-flex min-h-11 items-center underline">{label}</TrackedLink>)}</nav>
        </div>
      </footer>
      <StickyTrialButton />
    </main>
    </AudienceProvider>
  );
}
