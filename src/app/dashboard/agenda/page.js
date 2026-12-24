import { MobileCard, MobileCardSummary, MobileReveal } from "@/components/app-shell/mobile-collapse";
import { ActionButton, ConfirmActionForm } from "@/components/app-shell/form-buttons";
import Link from "next/link";
import { AlertTriangle, CalendarRange, CheckCircle2, Clock, MessageCircle, XCircle } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { requireClinicSection } from "@/lib/auth/session";
import { canAccessSection, getCurrentMembership } from "@/lib/auth/permissions";
import {
  clinicDateTimeValue,
  clinicTimeZone,
  dateKeyInTimeZone,
  utcRangeForClinicDate,
  validDateKey,
  weekdayFromDateKey,
} from "@/lib/clinic/schedule";
import { EmptyClinicState, EmptyState, Field, PageHeader, SubmitButton, TextArea } from "@/components/app-shell/ui";
import { createAgendamentoAction, deleteAgendamentoAction, updateAgendamentoAction, updateAgendamentoStatusAction } from "../actions";
import { getPrimaryClinicSegment } from "@/lib/segments/service";
import { professionalConfig } from "@/lib/clinic/booking-rules";
import { AgendaScheduleFields } from "./schedule-fields";

export const metadata = { title: "Agenda | Clínica SaaS" };

const statusConfig = {
  agendado: { label: "Agendado", className: "border-blue-200 bg-blue-50 text-blue-700", icon: Clock },
  confirmado: { label: "Confirmado", className: "border-[color-mix(in_srgb,var(--clinic-primary)_24%,#e5e5e5)] bg-[color-mix(in_srgb,var(--clinic-accent)_10%,white)] text-[var(--clinic-primary)]", icon: CheckCircle2 },
  em_atendimento: { label: "Em atendimento", className: "border-violet-200 bg-violet-50 text-violet-700", icon: Clock },
  concluido: { label: "Concluído", className: "border-neutral-200 bg-neutral-100 text-neutral-700", icon: CheckCircle2 },
  faltou: { label: "Faltou", className: "border-amber-200 bg-amber-50 text-amber-800", icon: AlertTriangle },
  cancelado: { label: "Cancelado", className: "border-red-200 bg-red-50 text-red-700", icon: XCircle },
};

function formatMoney(value) {
  return Number(value || 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
}

function onlyDigits(value = "") {
  return String(value || "").replace(/\D/g, "");
}

function whatsappUrl(phone, message) {
  const digits = onlyDigits(phone);
  if (!digits) return "";
  const number = digits.startsWith("55") ? digits : `55${digits}`;
  return `https://wa.me/${number}?text=${encodeURIComponent(message)}`;
}

function toDatetimeLocal(value, timeZone) {
  if (!value) return "";
  return clinicDateTimeValue(new Date(value), timeZone);
}

function addDays(dateString, days) {
  const date = new Date(`${dateString}T12:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

const MAX_PERIOD_DAYS = 31;

function daysBetween(first, last) {
  return Math.round((new Date(`${last}T12:00:00Z`) - new Date(`${first}T12:00:00Z`)) / 86400000);
}

function formatDateKey(value) {
  return String(value).split("-").reverse().join("/");
}

function dayRange(dateString, timeZone) {
  const range = utcRangeForClinicDate(dateString, timeZone);
  return { start: range.start.toISOString(), end: range.end.toISOString() };
}

function weekRange(dateString, timeZone) {
  const day = Number(weekdayFromDateKey(dateString));
  const diff = day === 0 ? -6 : 1 - day;
  const firstDay = addDays(dateString, diff);
  const days = Array.from({ length: 7 }, (_, index) => addDays(firstDay, index));
  const startRange = utcRangeForClinicDate(days[0], timeZone);
  const endRange = utcRangeForClinicDate(days[6], timeZone);
  return { days, weekStart: startRange.start.toISOString(), weekEnd: endRange.end.toISOString() };
}

function formatClinicDateTime(value, timeZone, options = {}) {
  if (!value) return "-";
  return new Date(value).toLocaleString("pt-BR", { timeZone, ...options });
}

function fillWhatsAppTemplate(template, { cliente, data, procedimento }) {
  return String(template || "Olá, {cliente}. Passando para confirmar seu horário na clínica em {data}.")
    .replaceAll("{cliente}", cliente || "tudo bem")
    .replaceAll("{data}", data || "")
    .replaceAll("{procedimento}", procedimento || "procedimento");
}

function StatusBadge({ status }) {
  const config = statusConfig[status] || statusConfig.agendado;
  const Icon = config.icon;

  return (
    <span className={`inline-flex items-center gap-1 rounded-full border px-3 py-1 text-xs font-bold ${config.className}`}>
      <Icon size={13} />
      {config.label}
    </span>
  );
}

function PaymentBadge({ pagamentoStatus, valorPago }) {
  const status = String(pagamentoStatus || "").toLowerCase();
  const paid = Number(valorPago || 0) > 0 || status === "pago";

  if (paid) {
    return (
      <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-xs font-bold text-emerald-700">
        <CheckCircle2 size={13} />
        Sinal pago
      </span>
    );
  }

  if (["parcial", "pendente", ""].includes(status)) {
    return (
      <span className="inline-flex items-center gap-1 rounded-full border border-amber-200 bg-amber-50 px-3 py-1 text-xs font-bold text-amber-800">
        <AlertTriangle size={13} />
        Pagamento pendente
      </span>
    );
  }

  return (
    <span className="inline-flex items-center gap-1 rounded-full border border-neutral-200 bg-neutral-50 px-3 py-1 text-xs font-bold text-neutral-600">
      {status || "sem pagamento"}
    </span>
  );
}

function SelectField({ label, name, defaultValue = "", required = false, children }) {
  return (
    <label className="block">
      <span className="text-sm font-medium text-neutral-700">{label}</span>
      <select name={name} defaultValue={defaultValue || ""} required={required} className="mt-2 h-11 w-full rounded-lg border border-neutral-200 bg-white px-3 text-sm outline-none transition focus:border-[var(--clinic-primary)] focus:ring-2 focus:ring-[color-mix(in_srgb,var(--clinic-primary)_18%,transparent)]">
        {children}
      </select>
    </label>
  );
}

export default async function AgendaPage({ searchParams }) {
  const params = await searchParams;
  const selectedProfessional = String(params?.profissional || "");
  const errorMessage = params?.error ? String(params.error) : "";
  const successMessage = params?.ok ? String(params.ok) : "";
  const requestedClient = String(params?.cliente_id || "");
  const requestedOpportunity = String(params?.crm_oportunidade_id || "");
  const { activeClinic, memberships } = await requireClinicSection("agenda");
  const membership = getCurrentMembership(memberships, activeClinic?.id);
  const canSeeFinance = canAccessSection(membership?.papel, "financeiro", membership);

  if (!activeClinic) {
    return <main className="px-5 py-8 sm:px-8 lg:px-10"><EmptyClinicState /></main>;
  }

  const timeZone = clinicTimeZone(activeClinic);
  const requestedDate = String(params?.date || "");
  const selectedDate = validDateKey(requestedDate) || dateKeyInTimeZone(new Date(), timeZone);
  const requestedEnd = String(params?.ate || "");
  const periodEnd = validDateKey(requestedEnd) && requestedEnd > selectedDate
    ? [requestedEnd, addDays(selectedDate, MAX_PERIOD_DAYS - 1)].sort()[0]
    : "";
  const periodDays = periodEnd ? daysBetween(selectedDate, periodEnd) + 1 : 1;
  const { start } = dayRange(selectedDate, timeZone);
  const { end } = dayRange(periodEnd || selectedDate, timeZone);
  const { days: weekDays, weekStart, weekEnd } = weekRange(selectedDate, timeZone);

  const supabase = await createClient();
  const segment = await getPrimaryClinicSegment(activeClinic.id, supabase);
  const terminology = segment.labels;
  let agendaQuery = supabase
    .from("agendamentos")
    .select("id, cliente_id, profissional_id, procedimento_id, inicio, fim, status, valor, valor_pago, pagamento_status, observacoes, clientes(nome, telefone), profissionais(nome), procedimentos(nome)")
    .eq("clinica_id", activeClinic.id)
    .gte("inicio", start)
    .lt("inicio", end)
    .order("inicio", { ascending: true });

  let weekQuery = supabase
    .from("agendamentos")
    .select("id, inicio, status, valor")
    .eq("clinica_id", activeClinic.id)
    .gte("inicio", weekStart)
    .lt("inicio", weekEnd);

  if (selectedProfessional) {
    agendaQuery = agendaQuery.eq("profissional_id", selectedProfessional);
    weekQuery = weekQuery.eq("profissional_id", selectedProfessional);
  }

  const [clientesResult, profissionaisResult, procedimentosResult, agendamentosResult, weekResult] = await Promise.all([
    supabase.from("clientes").select("id, nome, telefone").eq("clinica_id", activeClinic.id).order("nome"),
    supabase.from("profissionais").select("id, nome, especialidade").eq("clinica_id", activeClinic.id).eq("ativo", true).order("nome"),
    supabase.from("procedimentos").select("id, nome, preco, preco_promocional, duracao_minutos").eq("clinica_id", activeClinic.id).eq("ativo", true).order("nome"),
    agendaQuery,
    weekQuery,
  ]);

  const clientes = clientesResult.data || [];
  const selectedClient = clientes.some((item) => item.id === requestedClient) ? requestedClient : "";
  const selectedOpportunity = selectedClient ? requestedOpportunity : "";
  const crmQuery = selectedClient ? `&${new URLSearchParams({ cliente_id: selectedClient, ...(selectedOpportunity ? { crm_oportunidade_id: selectedOpportunity, procedimento_id: String(params?.procedimento_id || "") } : {}) })}` : "";
  const profissionais = profissionaisResult.data || [];
  const procedimentos = procedimentosResult.data || [];
  const agendamentos = agendamentosResult.data || [];
  const agendamentosSemana = weekResult.data || [];
  const appointmentIds = agendamentos.map((item) => item.id);
  const publicBookingResults = await Promise.all(
    Array.from({ length: Math.ceil(appointmentIds.length / 100) }, (_, index) => supabase
      .from("site_agendamentos_publicos")
      .select("agendamento_id, payload")
      .eq("clinica_id", activeClinic.id)
      .in("agendamento_id", appointmentIds.slice(index * 100, (index + 1) * 100))),
  );
  const publicBookingRows = publicBookingResults.flatMap((result) => result.data || []);
  const procedureNamesByAppointment = new Map(publicBookingRows.map((item) => [
    item.agendamento_id,
    Array.isArray(item.payload?.procedimentos)
      ? item.payload.procedimentos.map((procedure) => procedure?.nome).filter(Boolean)
      : [],
  ]));
  const faturamentoPrevisto = agendamentos
    .filter((item) => !["cancelado", "faltou"].includes(item.status))
    .reduce((acc, item) => acc + Number(item.valor || 0), 0);
  const faltas = agendamentos.filter((item) => item.status === "faltou").length;
  const agendaHref = (date, withPeriod = true) => `/dashboard/agenda?date=${date}${withPeriod && periodEnd ? `&ate=${addDays(date, periodDays - 1)}` : ""}${selectedProfessional ? `&profissional=${selectedProfessional}` : ""}${crmQuery}`;
  const concluidos = agendamentos.filter((item) => item.status === "concluido").length;

  return (
    <main className="min-w-0 w-full px-4 py-8 sm:px-6 lg:px-8">
  <section className="w-full min-w-0 max-w-[1480px] mx-auto">
        <PageHeader eyebrow={segment.name} title={periodEnd ? "Agenda do período" : "Agenda diária"} description={`Visão por dia, ${terminology.profissional.toLocaleLowerCase("pt-BR")}, status, WhatsApp e edição de horários.`} />

        {successMessage ? <div className="mt-5 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-semibold text-emerald-800">{successMessage}</div> : null}

        <div className={`mt-6 grid grid-cols-2 gap-3 ${canSeeFinance ? "sm:grid-cols-2 xl:grid-cols-4" : "sm:grid-cols-3"}`}>
          <div className="min-w-0 rounded-lg border border-neutral-200 bg-white p-3 shadow-sm sm:p-4"><p className="text-xs text-neutral-500 sm:text-sm">Atendimentos</p><strong className="mt-1 block text-xl sm:mt-2 sm:text-2xl">{agendamentos.length}</strong></div>
          {canSeeFinance ? <div className="min-w-0 rounded-lg border border-neutral-200 bg-white p-3 shadow-sm sm:p-4"><p className="text-xs text-neutral-500 sm:text-sm">Faturamento previsto</p><strong className="mt-1 block text-xl sm:mt-2 sm:text-2xl">{formatMoney(faturamentoPrevisto)}</strong></div> : null}
          <div className="min-w-0 rounded-lg border border-neutral-200 bg-white p-3 shadow-sm sm:p-4"><p className="text-xs text-neutral-500 sm:text-sm">Concluídos</p><strong className="mt-1 block text-xl sm:mt-2 sm:text-2xl">{concluidos}</strong></div>
          <div className="min-w-0 rounded-lg border border-neutral-200 bg-white p-3 shadow-sm sm:p-4"><p className="text-xs text-neutral-500 sm:text-sm">Faltas</p><strong className="mt-1 block text-xl sm:mt-2 sm:text-2xl">{faltas}</strong></div>
        </div>

        <form className="mt-6 flex flex-col gap-3 rounded-lg border border-neutral-200 bg-white p-4 shadow-sm md:flex-row md:flex-wrap md:items-end" action="/dashboard/agenda">
          {selectedOpportunity && params?.procedimento_id ? <input type="hidden" name="procedimento_id" value={params.procedimento_id} /> : null}
          {selectedClient ? <input type="hidden" name="cliente_id" value={selectedClient} /> : null}
          {selectedOpportunity ? <input type="hidden" name="crm_oportunidade_id" value={selectedOpportunity} /> : null}
          <label className="block md:w-44">
            <span className="text-sm font-medium text-neutral-700">Dia ou início</span>
            <input key={selectedDate} name="date" type="date" defaultValue={selectedDate} className="mt-2 h-11 w-full rounded-lg border border-neutral-200 px-3 text-sm" />
          </label>
          <label className="block md:w-44">
            <span className="text-sm font-medium text-neutral-700">Até (opcional)</span>
            <input key={periodEnd} name="ate" type="date" defaultValue={periodEnd} title={`Período de até ${MAX_PERIOD_DAYS} dias`} className="mt-2 h-11 w-full rounded-lg border border-neutral-200 px-3 text-sm" />
          </label>
          <label className="block md:w-60">
            <span className="text-sm font-medium text-neutral-700">{terminology.profissional}</span>
            <select name="profissional" defaultValue={selectedProfessional} className="mt-2 h-11 w-full rounded-lg border border-neutral-200 bg-white px-3 text-sm">
              <option value="">Todos os profissionais</option>
              {profissionais.map((item) => <option key={item.id} value={item.id}>{item.nome}</option>)}
            </select>
          </label>
          <button className="h-11 rounded-lg bg-neutral-950 px-5 text-sm font-semibold text-white" type="submit">Filtrar</button>
          <div className="flex gap-2 md:ml-auto">
            <Link className="inline-flex h-11 items-center rounded-lg border border-neutral-200 px-4 text-sm font-semibold" href={agendaHref(addDays(selectedDate, -periodDays))}>Anterior</Link>
            <Link className="inline-flex h-11 items-center rounded-lg border border-neutral-200 px-4 text-sm font-semibold" href={agendaHref(addDays(selectedDate, periodDays))}>Próximo</Link>
          </div>
        </form>

        {periodEnd && requestedEnd > periodEnd ? <p className="mt-3 text-sm text-amber-800">O período foi limitado a {MAX_PERIOD_DAYS} dias.</p> : null}

        {errorMessage ? (
          <div className="mt-4 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm font-semibold text-red-700">{errorMessage}</div>
        ) : null}

        <section className="mt-6 rounded-lg border border-neutral-200 bg-white p-4 shadow-sm">
          <div className="flex items-center gap-2"><CalendarRange size={18} className="text-[var(--clinic-primary)]" /><h2 className="text-sm font-bold uppercase tracking-[0.16em] text-neutral-700">Visão semanal</h2></div>
          <div className="mt-4 grid grid-cols-3 gap-2 sm:gap-3 lg:grid-cols-4 xl:grid-cols-7">
            {weekDays.map((day) => {
              const items = agendamentosSemana.filter((item) => dateKeyInTimeZone(new Date(item.inicio), timeZone) === day);
              const total = items.filter((item) => !["cancelado", "faltou"].includes(item.status)).reduce((acc, item) => acc + Number(item.valor || 0), 0);
              return (
                <Link key={day} href={agendaHref(day, false)} className={`min-w-0 rounded-lg border p-2 text-sm transition last:col-span-3 sm:p-3 lg:last:col-span-1 hover:border-[color-mix(in_srgb,var(--clinic-primary)_38%,#d4d4d4)] hover:bg-[color-mix(in_srgb,var(--clinic-accent)_10%,white)] ${day === selectedDate ? "border-[color-mix(in_srgb,var(--clinic-primary)_38%,#d4d4d4)] bg-[color-mix(in_srgb,var(--clinic-accent)_10%,white)]" : "border-neutral-200 bg-white"}`}>
                  <p className="font-semibold text-neutral-900">{new Date(`${day}T12:00:00`).toLocaleDateString("pt-BR", { weekday: "short", day: "2-digit" })}</p>
                  <p className="mt-1 text-xs text-neutral-500 sm:mt-2">{items.length} atend.</p>
                  {canSeeFinance ? <p className="mt-1 text-xs font-semibold text-neutral-700">{formatMoney(total)}</p> : null}
                </Link>
              );
            })}
          </div>
        </section>

        <div className="mt-8 grid grid-cols-1 gap-6 xl:grid-cols-[420px_minmax(0,1fr)]">
          <MobileReveal key={`${selectedClient}:${selectedOpportunity}:${params?.procedimento_id || ""}:${agendamentos.length}`} label="Novo agendamento" defaultOpen={Boolean(selectedClient || selectedOpportunity || params?.procedimento_id)}>
          <form action={createAgendamentoAction} className="rounded-lg border border-neutral-200 bg-white p-5 shadow-sm">
            {selectedOpportunity ? <input type="hidden" name="crm_oportunidade_id" value={selectedOpportunity} /> : null}
            <input type="hidden" name="agenda_date" value={selectedDate} />
            <input type="hidden" name="agenda_ate" value={periodEnd} />
            <input type="hidden" name="profissional_filtro" value={selectedProfessional} />
            <h2 className="text-lg font-semibold">Novo agendamento</h2>
            <div className="mt-4 space-y-4">
              <SelectField label={terminology.cliente} name="cliente_id" defaultValue={selectedClient} required><option value="">Selecione</option>{clientes.map((item) => <option key={item.id} value={item.id}>{item.nome}</option>)}</SelectField>
              <AgendaScheduleFields
                key={`${selectedDate}|${selectedProfessional}|${agendamentos.map((item) => `${item.id}${item.inicio}${item.status}`).join(",")}`}
                professionals={profissionais.map((item) => ({ id: item.id, nome: item.nome, procedimentos: professionalConfig(activeClinic.metadata, item.id).procedimentos }))}
                procedures={procedimentos.map((item) => {
                  const preco = Number(item.preco_promocional ?? item.preco ?? 0);
                  return { id: item.id, preco, label: `${item.nome} - ${formatMoney(preco)} - ${item.duracao_minutos} min` };
                })}
                labels={{ professional: terminology.profissional, procedure: terminology.procedimento }}
                defaultProfessional={selectedProfessional}
                defaultProcedure={procedimentos.find((item) => item.id === params?.procedimento_id)?.id || ""}
                defaultStart={`${selectedDate}T09:00`}
              />
              <TextArea label="Observações" name="observacoes" />
              <SubmitButton>Agendar</SubmitButton>
            </div>
          </form>
          </MobileReveal>

          <section className="rounded-lg border border-neutral-200 bg-white p-5 shadow-sm">
            <h2 className="text-lg font-semibold">{periodEnd ? `Atendimentos de ${formatDateKey(selectedDate)} a ${formatDateKey(periodEnd)}` : "Atendimentos do dia"}</h2>
            <div className="mt-4 space-y-3">
              {agendamentos.length === 0 ? (
                <EmptyState title={periodEnd ? "Agenda livre neste período" : "Agenda livre neste dia"} description="Crie um atendimento para demonstrar confirmação, status visual, WhatsApp rápido e faturamento previsto." />
              ) : agendamentos.map((item) => {
                const publicProcedureNames = procedureNamesByAppointment.get(item.id) || [];
                const procedureText = publicProcedureNames.length
                  ? publicProcedureNames.join(", ")
                  : item.procedimentos?.nome || terminology.procedimento;
                const whatsMessage = fillWhatsAppTemplate(activeClinic.metadata?.whatsapp_mensagem_padrao, {
                  cliente: item.clientes?.nome,
                  data: formatClinicDateTime(item.inicio, timeZone, { dateStyle: "short", timeStyle: "short" }),
                  procedimento: procedureText,
                });
                const whats = whatsappUrl(item.clientes?.telefone, whatsMessage);
                return (
                  <MobileCard key={item.id} className="rounded-lg border border-neutral-200 p-4">
                    <div className="flex flex-col gap-3 xl:flex-row xl:items-start xl:justify-between">
                      <MobileCardSummary label={`atendimento de ${item.clientes?.nome || terminology.cliente}`}>
                        <div className="flex flex-wrap items-center gap-2"><h3 className="font-semibold">{item.clientes?.nome || `${terminology.cliente} não informado`}</h3><StatusBadge status={item.status} /><span className="mobile-more"><PaymentBadge pagamentoStatus={item.pagamento_status} valorPago={item.valor_pago} /></span></div>
                        <p className="mt-1 text-sm text-neutral-600">{procedureText} com {item.profissionais?.nome || terminology.profissional.toLocaleLowerCase("pt-BR")}</p>
                        {publicProcedureNames.length > 1 ? <span className="mt-2 inline-flex rounded-full bg-[color-mix(in_srgb,var(--clinic-accent)_18%,white)] px-2.5 py-1 text-xs font-semibold text-[var(--clinic-primary)]">{publicProcedureNames.length} {terminology.procedimentos.toLocaleLowerCase("pt-BR")}</span> : null}
                        <p className="mt-1 text-xs text-neutral-500">{periodEnd ? <strong className="text-neutral-800">{formatClinicDateTime(item.inicio, timeZone, { weekday: "short", day: "2-digit", month: "2-digit" })} · </strong> : null}{formatClinicDateTime(item.inicio, timeZone, { hour: "2-digit", minute: "2-digit" })} - {formatClinicDateTime(item.fim, timeZone, { hour: "2-digit", minute: "2-digit" })} · {formatMoney(item.valor)}<span className="mobile-more"> · recebido {formatMoney(item.valor_pago)}</span></p>
                      </MobileCardSummary>
                      <div className="mobile-more flex flex-wrap gap-2">
                        {whats ? <a className="inline-flex h-9 items-center gap-2 rounded-lg border border-[color-mix(in_srgb,var(--clinic-primary)_24%,#e5e5e5)] px-3 text-sm font-semibold text-[var(--clinic-primary)]" href={whats} target="_blank" rel="noreferrer"><MessageCircle size={15} /> WhatsApp</a> : null}
                        <form action={updateAgendamentoStatusAction} className="flex max-w-full flex-wrap gap-2">
                          <input type="hidden" name="id" value={item.id} />
                          <input type="hidden" name="agenda_date" value={selectedDate} />
                          <input type="hidden" name="agenda_ate" value={periodEnd} />
                          <input type="hidden" name="profissional_filtro" value={selectedProfessional} />
                          <select name="status" defaultValue={item.status} className="h-9 rounded-lg border border-neutral-200 bg-white px-2 text-sm">
                            {Object.entries(statusConfig).map(([value, config]) => <option key={value} value={value}>{config.label}</option>)}
                          </select>
                          <ActionButton type="submit" className="h-9 rounded-lg border border-neutral-200 px-3 text-sm font-semibold">Salvar</ActionButton>
                        </form>
                      </div>
                    </div>

                    <details className="mobile-more mt-4 rounded-lg bg-neutral-50 p-3">
                      <summary className="cursor-pointer text-sm font-semibold text-neutral-700">Editar agendamento</summary>
                      <form action={updateAgendamentoAction} className="mt-4 grid gap-4">
                        <input type="hidden" name="id" value={item.id} />
                        <input type="hidden" name="agenda_date" value={selectedDate} />
                        <input type="hidden" name="agenda_ate" value={periodEnd} />
                        <input type="hidden" name="profissional_filtro" value={selectedProfessional} />
                        <div className="grid gap-4 lg:grid-cols-3">
                          <SelectField label={terminology.cliente} name="cliente_id" defaultValue={item.cliente_id} required><option value="">Selecione</option>{clientes.map((cliente) => <option key={cliente.id} value={cliente.id}>{cliente.nome}</option>)}</SelectField>
                          <SelectField label={terminology.profissional} name="profissional_id" defaultValue={item.profissional_id} required><option value="">Selecione</option>{profissionais.map((profissional) => <option key={profissional.id} value={profissional.id}>{profissional.nome}</option>)}</SelectField>
                          <SelectField label={terminology.procedimento} name="procedimento_id" defaultValue={item.procedimento_id} required><option value="">Selecione</option>{procedimentos.map((procedimento) => <option key={procedimento.id} value={procedimento.id}>{procedimento.nome}</option>)}</SelectField>
                        </div>
                        <div className="grid gap-4 md:grid-cols-2">
                          <Field label="Início" name="inicio" type="datetime-local" defaultValue={toDatetimeLocal(item.inicio, timeZone)} required />
                          <Field label="Fim" name="fim" type="datetime-local" defaultValue={toDatetimeLocal(item.fim, timeZone)} />
                          <Field label="Valor" name="valor" type="number" step="0.01" defaultValue={String(item.valor || 0)} />
                          <SelectField label="Status" name="status" defaultValue={item.status}>{Object.entries(statusConfig).map(([value, config]) => <option key={value} value={value}>{config.label}</option>)}</SelectField>
                        </div>
                        <TextArea label="Observações" name="observacoes" defaultValue={item.observacoes || ""} />
                        <div className="flex flex-wrap gap-2">
                          <SubmitButton>Salvar edição</SubmitButton>
                        </div>
                      </form>
                      <ConfirmActionForm message={`Excluir o agendamento de "${item.clientes?.nome || terminology.cliente}"? Esta ação não pode ser desfeita. Para manter o histórico, mude o status para Cancelado.`} action={deleteAgendamentoAction} className="mt-3">
                        <input type="hidden" name="id" value={item.id} />
                        <input type="hidden" name="agenda_date" value={selectedDate} />
                        <input type="hidden" name="agenda_ate" value={periodEnd} />
                        <input type="hidden" name="profissional_filtro" value={selectedProfessional} />
                        <ActionButton type="submit" className="h-10 rounded-lg border border-red-200 px-4 text-sm font-semibold text-red-700">Excluir agendamento</ActionButton>
                      </ConfirmActionForm>
                    </details>
                  </MobileCard>
                );
              })}
            </div>
          </section>
        </div>
      </section>
    </main>
  );
}



