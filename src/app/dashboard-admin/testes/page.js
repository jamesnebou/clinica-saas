import Link from "next/link";
import { connection } from "next/server";
import { MessageCircle } from "lucide-react";
import { ActionButton } from "@/components/app-shell/form-buttons";
import { ACTIVATION_STEPS, activation, daysLeft, trialMessage, waitingLabel, whatsappHref } from "@/lib/admin/growth-core.mjs";
import { loadClinicPage } from "@/lib/admin/growth-service";
import { extendTrialAction } from "../growth-actions";
import { AdminHeader, Banner, Empty, Pagination, Pill, ghostButton, number, safely } from "../growth-ui";

export const metadata = { title: "Testes grátis | NexaWi Clínicas" };
const PATH = "/dashboard-admin/testes";
const PAGE_SIZE = 25;

export default async function TrialsPage({ searchParams }) {
  await connection();
  const query = await searchParams;
  const ended = query?.ver === "terminados";
  const page = Math.max(1, Number.parseInt(query?.pagina, 10) || 1);
  const result = await safely(loadClinicPage({ situacao: ended ? "vencido" : "teste", page, pageSize: PAGE_SIZE }), "trials");
  const now = new Date().getTime();
  return (
    <div className="min-w-0 space-y-5">
      <AdminHeader title="Testes grátis" description="Quem marca o primeiro horário na agenda durante o teste entende o valor do sistema. Ajude cada clínica a chegar lá.">
        <nav aria-label="Situação do teste" className="flex rounded-xl border border-neutral-200 bg-white p-1">
          {[["", "Em andamento"], ["terminados", "Terminados"]].map(([value, label]) => <Link key={label} href={value ? `${PATH}?ver=${value}` : PATH} aria-current={(value === "terminados") === ended ? "true" : undefined} className={`inline-flex min-h-10 items-center rounded-lg px-4 text-sm font-bold ${(value === "terminados") === ended ? "bg-[#1c1c1c] text-white" : "text-neutral-600"}`}>{label}</Link>)}
        </nav>
      </AdminHeader>
      {result.error ? <Banner tone="danger">Não foi possível carregar os testes agora.</Banner> : null}
      {result.data?.rows.length ? (
        <ul className="grid gap-3 lg:grid-cols-2">
          {result.data.rows.map((clinic) => {
            const left = daysLeft(clinic.trial_ends_at, now);
            const progress = activation(clinic.health);
            const href = whatsappHref(clinic.telefone, trialMessage(clinic, clinic.health, now));
            return (
              <li key={clinic.id} className="min-w-0 rounded-2xl border border-neutral-200 bg-white p-4 shadow-sm">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0"><h2 className="break-words font-black">{clinic.nome}</h2><p className="mt-0.5 text-xs text-neutral-600">Plano {clinic.plano}{clinic.cidade ? ` · ${clinic.cidade}` : ""}</p></div>
                  <Pill tone={ended || left <= 3 ? "danger" : left <= 7 ? "warn" : "neutral"}>{ended ? "Terminou" : `${left} ${left === 1 ? "dia" : "dias"}`}</Pill>
                </div>
                <ol className="mt-4 grid grid-cols-4 gap-1.5">
                  {ACTIVATION_STEPS.map((step) => { const done = progress.done.includes(step.id); return <li key={step.id} className="min-w-0"><span className={`block h-1.5 rounded-full ${done ? "bg-emerald-600" : "bg-neutral-200"}`} /><span className={`mt-1.5 block text-[11px] leading-4 sm:text-xs ${done ? "font-bold text-emerald-800" : "text-neutral-500"}`}>{step.label}<span className="sr-only">{done ? ": feito" : ": falta"}</span></span></li>; })}
                </ol>
                <p className="mt-3 text-sm text-neutral-700">{progress.next ? `Falta ${progress.next.ask}.` : `${number(clinic.health.agendamentos)} agendamentos criados.`} {clinic.health.ultimo_acesso ? `Último acesso há ${waitingLabel(clinic.health.ultimo_acesso, now)}.` : "Ainda não entrou."}</p>
                <div className="mt-4 flex flex-wrap gap-2">
                  {href ? <a href={href} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 w-full items-center sm:w-auto sm:flex-1 justify-center gap-2 rounded-xl bg-emerald-700 px-4 text-sm font-bold text-white"><MessageCircle size={16} />WhatsApp</a> : <span className="flex min-h-11 flex-1 items-center text-sm text-neutral-500">Sem telefone</span>}
                  <form action={extendTrialAction} className="flex-1 sm:flex-none"><input type="hidden" name="clinica_id" value={clinic.id} /><ActionButton className={`${ghostButton} w-full`}>Dar mais 7 dias</ActionButton></form>
                  <Link href={`/dashboard-admin/clinicas?q=${encodeURIComponent(clinic.slug)}`} className={ghostButton}>Abrir</Link>
                </div>
              </li>
            );
          })}
        </ul>
      ) : result.data ? <Empty>{ended ? "Nenhum teste terminado sem assinatura." : "Nenhuma clínica em teste agora."}</Empty> : null}
      {result.data ? <Pagination page={page} pageSize={PAGE_SIZE} total={result.data.count} path={PATH} params={{ ver: ended ? "terminados" : "" }} /> : null}
    </div>
  );
}
