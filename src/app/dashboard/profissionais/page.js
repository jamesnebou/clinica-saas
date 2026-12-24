import { MobileReveal } from "@/components/app-shell/mobile-collapse";
import { ActionButton } from "@/components/app-shell/form-buttons";
import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { clinicTimeZone, dateKeyInTimeZone, utcRangeForClinicDate } from "@/lib/clinic/schedule";
import { requireClinicSection, resolveClinicPlanEntitlements } from "@/lib/auth/session";
import { canAccessSection, getCurrentMembership } from "@/lib/auth/permissions";
import { clinicHasEntitlement } from "@/lib/saas/plan-entitlements.mjs";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { professionalConfig } from "@/lib/clinic/booking-rules";
import { commissionAmount, commissionRuleFor } from "@/lib/finance/commission-core.mjs";
import { ProfessionalScheduleForm } from "./schedule-form";
import { saveProfessionalFixedCommissionAction } from "./actions";
import { EmptyClinicState, EmptyState, Field, PageHeader, SubmitButton, TextArea } from "@/components/app-shell/ui";
import { createProfissionalAction, toggleProfissionalAction, updateProfissionalAction } from "../actions";
import { DeleteProfissionalButton } from "./delete-profissional-button";
import { getPrimaryClinicSegment } from "@/lib/segments/service";

export const metadata = { title: "Profissionais | NexaWi Clínicas" };

function money(value) {
  return Number(value || 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
}

function periodRanges(timeZone) {
  const now = new Date();
  const todayKey = dateKeyInTimeZone(now, timeZone);
  const sunday = new Date(`${todayKey}T12:00:00Z`);
  sunday.setUTCDate(sunday.getUTCDate() - sunday.getUTCDay());
  const startOf = (dateKey) => utcRangeForClinicDate(dateKey, timeZone).start;
  const startDay = startOf(todayKey);
  const startWeek = startOf(sunday.toISOString().slice(0, 10));
  const startMonth = startOf(`${todayKey.slice(0, 7)}-01`);
  return { startDay: startDay.toISOString(), startWeek: startWeek.toISOString(), startMonth: startMonth.toISOString(), now: now.toISOString() };
}

function isFaturavel(item) {
  return !["cancelado", "faltou"].includes(item.status) && item.pagamento_status !== "cancelado";
}

function brazilianDate(dateKey) {
  return dateKey.split("-").reverse().join("/");
}

function periodMetrics(rows, start, repasseOf) {
  const periodRows = rows.filter((item) => new Date(item.inicio).toISOString() >= start);
  const previsto = periodRows.reduce((acc, item) => acc + Number(item.valor || 0), 0);
  const faturado = periodRows.reduce((acc, item) => acc + Number(item.valor_pago || 0), 0);
  const repasse = periodRows.reduce((acc, item) => acc + repasseOf(item), 0);

  return { previsto, faturado, repasse, quantidade: periodRows.length };
}

export default async function ProfissionaisPage({ searchParams }) {
  const params = await searchParams;
  const context = await requireClinicSection("profissionais");
  const { activeClinic } = context;

  if (!activeClinic) {
    return <main className="px-5 py-8 sm:px-8 lg:px-10"><EmptyClinicState /></main>;
  }

  const timeZone = clinicTimeZone(activeClinic);

  const supabase = await createClient();
  const segment = await getPrimaryClinicSegment(activeClinic.id, supabase);
  const terminology = segment.labels;
  const profissionalLower = terminology.profissional.toLocaleLowerCase("pt-BR");
  const ranges = periodRanges(timeZone);
  const membership = getCurrentMembership(context.memberships, activeClinic.id);
  const canSeeFinance = canAccessSection(membership?.papel, "financeiro", membership);
  const canManageCommission = canSeeFinance && clinicHasEntitlement(await resolveClinicPlanEntitlements(context), "comissoes");
  const [{ data: profissionais = [] }, { data: agendamentosFinanceiros = [] }, { data: procedimentosAtivos }, { data: regrasComissao }] = await Promise.all([
    supabase
      .from("profissionais")
      .select("id, nome, telefone, email, especialidade, comissao_percentual, ativo, observacoes")
      .eq("clinica_id", activeClinic.id)
      .order("created_at", { ascending: false }),
    supabase
      .from("agendamentos")
      .select("id, profissional_id, procedimento_id, inicio, status, valor, valor_pago, pagamento_status, clientes(nome), procedimentos(nome)")
      .eq("clinica_id", activeClinic.id)
      .gte("inicio", ranges.startMonth)
      .lte("inicio", ranges.now),
    supabase.from("procedimentos").select("id, nome").eq("clinica_id", activeClinic.id).eq("ativo", true).order("nome"),
    // Leitura administrativa, restrita à clínica: o repasse exibido precisa ser o mesmo para quem não acessa o Financeiro.
    supabaseAdmin.from("finance_comissao_regras")
      .select("id, profissional_id, procedimento_id, tipo, percentual, valor_fixo, prioridade, ativa, vigencia_inicio, vigencia_fim, metadata")
      .eq("clinica_id", activeClinic.id).eq("ativa", true),
  ]);
  const commissionRules = regrasComissao || [];
  const today = dateKeyInTimeZone(new Date(), timeZone);

  const metricsByProfessional = new Map();
  for (const profissional of profissionais) {
    const rows = agendamentosFinanceiros
      .filter((item) => item.profissional_id === profissional.id && isFaturavel(item))
      .sort((a, b) => new Date(b.inicio) - new Date(a.inicio));
    const repasseOf = (item) => commissionAmount(
      item.valor_pago,
      commissionRuleFor(commissionRules, { professionalId: profissional.id, procedureId: item.procedimento_id, date: dateKeyInTimeZone(new Date(item.inicio), timeZone) }),
      profissional.comissao_percentual,
    );

    metricsByProfessional.set(profissional.id, {
      rows,
      repasseOf,
      hoje: periodMetrics(rows, ranges.startDay, repasseOf),
      semana: periodMetrics(rows, ranges.startWeek, repasseOf),
      mes: periodMetrics(rows, ranges.startMonth, repasseOf),
    });
  }

  return (
    <main className="min-w-0 w-full px-4 py-8 sm:px-6 lg:px-8">
  <section className="w-full min-w-0 max-w-[1480px] mx-auto">
        <PageHeader eyebrow={segment.name} title={terminology.profissionais} description={`Cadastre ${terminology.profissionais.toLocaleLowerCase("pt-BR")}, comissões e status de atendimento.`} />

        {params?.erro === "limite" ? (
          <div className="mt-6 rounded-lg border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
            <p className="font-semibold">Limite do plano atingido</p>
            <p className="mt-1 leading-6">{params?.mensagem || "Seu plano atual chegou ao limite de profissionais cadastrados."}</p>
            <Link href="/dashboard/assinatura" className="mt-3 inline-flex h-10 items-center rounded-lg bg-neutral-950 px-4 text-sm font-semibold text-white">Ver opções de upgrade</Link>
          </div>
        ) : null}

        {params?.ok === "agenda" ? <div role="status" className="mt-6 rounded-lg border border-emerald-200 bg-emerald-50 p-4 text-sm font-semibold text-emerald-900">{params?.mensagem || "Preferências salvas."}</div> : null}
        {params?.erro === "agenda" ? <div role="alert" className="mt-6 rounded-lg border border-red-200 bg-red-50 p-4 text-sm font-semibold text-red-800">{params?.mensagem || "Não foi possível salvar."}</div> : null}

        {params?.erro === "vinculos" ? (
          <div className="mt-6 rounded-lg border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
            <p className="font-semibold">Exclusão não realizada</p>
            <p className="mt-1 leading-6">{params?.mensagem || "Este cadastro possui registros vinculados. Use Desativar para preservar o histórico."}</p>
          </div>
        ) : null}

        <div className="mt-8 grid grid-cols-1 gap-6 xl:grid-cols-[420px_minmax(0,1fr)]">
          <MobileReveal key={profissionais.length} label={`Novo ${profissionalLower}`}>
          <form action={createProfissionalAction} className="rounded-lg border border-neutral-200 bg-white p-5 shadow-sm">
            <h2 className="text-lg font-semibold">Novo {profissionalLower}</h2>
            <div className="mt-4 space-y-4">
              <Field label="Nome" name="nome" required />
              <Field label="Telefone" name="telefone" />
              <Field label="E-mail" name="email" type="email" />
              <Field label="Especialidade" name="especialidade" placeholder={terminology.especialidadeExemplos} />
              <Field label="Comissão (%)" name="comissao_percentual" type="number" min="0" max="100" step="0.01" defaultValue="0" />
              <TextArea label="Observações" name="observacoes" />
              <SubmitButton>Cadastrar {profissionalLower}</SubmitButton>
            </div>
          </form>
          </MobileReveal>

          <section className="rounded-lg border border-neutral-200 bg-white p-5 shadow-sm">
            <h2 className="text-lg font-semibold">Equipe cadastrada</h2>
            <div className="mt-4 space-y-3">
              {profissionais.length === 0 ? (
                <EmptyState title="Equipe ainda não cadastrada" description={`Inclua ${terminology.profissionais.toLocaleLowerCase("pt-BR")} para filtrar a agenda, calcular comissões e evitar conflitos de horário.`} />
              ) : profissionais.map((item) => {
                const metrics = metricsByProfessional.get(item.id) || {
                  rows: [],
                  repasseOf: () => 0,
                  hoje: { previsto: 0, faturado: 0, repasse: 0, quantidade: 0 },
                  semana: { previsto: 0, faturado: 0, repasse: 0, quantidade: 0 },
                  mes: { previsto: 0, faturado: 0, repasse: 0, quantidade: 0 },
                };
                const config = professionalConfig(activeClinic.metadata, item.id);
                const generalRule = commissionRuleFor(commissionRules, { professionalId: item.id, date: today });
                const ownFixedRule = commissionRules.find((rule) => rule.profissional_id === item.id && rule.tipo === "fixo" && rule.metadata?.origem === "profissionais");
                const commissionLabel = generalRule?.tipo === "fixo"
                  ? `${money(generalRule.valor_fixo)} por recebimento`
                  : `${Number(generalRule ? generalRule.percentual : item.comissao_percentual || 0)}%`;
                const currentAbsence = config.ausencias.find((absence) => absence.fim >= today);
                return (
                <details key={item.id} className="rounded-lg border border-neutral-200 p-4">
                  <summary className="cursor-pointer list-none">
                    <div className="flex flex-col gap-3 xl:flex-row xl:items-start xl:justify-between">
                      <div>
                      <h3 className="font-semibold">{item.nome}</h3>
                      <p className="mt-1 text-sm text-neutral-600">{item.especialidade || "Sem especialidade"}</p>
                      <p className="mt-1 text-xs text-neutral-500">{item.telefone || "Sem telefone"} - Comissão: {commissionLabel}</p>
                        <p className="mt-1 text-xs text-neutral-500">{config.procedimentos.length ? `Realiza ${config.procedimentos.length} de ${(procedimentosAtivos || []).length} ${terminology.procedimentos.toLocaleLowerCase("pt-BR")}` : `Realiza todos os ${terminology.procedimentos.toLocaleLowerCase("pt-BR")}`} - {config.expediente_proprio ? "Horário próprio" : "Expediente do negócio"}{currentAbsence ? ` - ${currentAbsence.inicio === currentAbsence.fim ? `Ausência em ${brazilianDate(currentAbsence.inicio)}` : `Ausência de ${brazilianDate(currentAbsence.inicio)} a ${brazilianDate(currentAbsence.fim)}`}` : ""}</p>
                        <p className="mt-2 text-xs font-bold text-[var(--clinic-primary)]">Clique para ver {canSeeFinance ? "faturamento, " : ""}comissão e atendimentos do mês.</p>
                      </div>
                      <span className="inline-flex h-9 items-center rounded-lg border border-neutral-200 px-3 text-xs font-bold text-neutral-600">Ver detalhes</span>
                    </div>
                    {canSeeFinance ? <div className="mt-4 grid gap-2 sm:grid-cols-2 2xl:grid-cols-4">
                      <span className="rounded-lg bg-neutral-50 px-3 py-2 text-xs text-neutral-600">Hoje faturado <b className="block text-sm text-neutral-950">{money(metrics.hoje.faturado)}</b></span>
                      <span className="rounded-lg bg-neutral-50 px-3 py-2 text-xs text-neutral-600">Semana faturada <b className="block text-sm text-neutral-950">{money(metrics.semana.faturado)}</b></span>
                      <span className="rounded-lg bg-neutral-50 px-3 py-2 text-xs text-neutral-600">Mês faturado <b className="block text-sm text-neutral-950">{money(metrics.mes.faturado)}</b></span>
                      <span className="rounded-lg bg-[color-mix(in_srgb,var(--clinic-accent)_10%,white)] px-3 py-2 text-xs text-neutral-600">Repasse do mês <b className="block text-sm text-neutral-950">{money(metrics.mes.repasse)}</b></span>
                    </div> : null}
                  </summary>

                  <div className="mt-5 border-t border-neutral-200 pt-5">
                    <div className="grid gap-3 sm:grid-cols-[repeat(auto-fit,minmax(170px,1fr))]">
                      {[
                        ["Hoje", metrics.hoje],
                        ["Semana", metrics.semana],
                        ["Mês", metrics.mes],
                      ].map(([label, data]) => (
                        <div key={label} className="rounded-lg border border-neutral-200 bg-neutral-50 p-4">
                          <p className="text-xs font-black uppercase tracking-[0.18em] text-[var(--clinic-primary)]">{label}</p>
                          <div className="mt-3 grid gap-2 text-sm text-neutral-600">
                            <p className="flex justify-between gap-3"><span>Atendimentos</span><strong className="text-neutral-950">{data.quantidade}</strong></p>
                            {canSeeFinance ? <>
                            <p className="flex justify-between gap-3"><span>Previsto</span><strong className="text-neutral-950">{money(data.previsto)}</strong></p>
                            <p className="flex justify-between gap-3"><span>Faturado</span><strong className="text-neutral-950">{money(data.faturado)}</strong></p>
                            <p className="flex justify-between gap-3"><span>Repasse</span><strong className="text-neutral-950">{money(data.repasse)}</strong></p>
                            </> : null}
                          </div>
                        </div>
                      ))}
                    </div>

                    <div className="mt-5 rounded-lg border border-neutral-200">
                      <div className="border-b border-neutral-200 px-4 py-3">
                        <h4 className="text-sm font-bold text-neutral-950">Atendimentos do mês</h4>
                        <p className="mt-1 text-xs text-neutral-500">O repasse é calculado sobre o valor pago, usando a comissão do profissional ou a regra ativa no Financeiro.</p>
                      </div>
                      <div className="divide-y divide-neutral-200">
                        {metrics.rows.length === 0 ? (
                          <p className="px-4 py-4 text-sm text-neutral-600">Nenhum atendimento faturável neste mês.</p>
                        ) : metrics.rows.map((agendamento) => {
                          const pago = Number(agendamento.valor_pago || 0);
                          const repasse = metrics.repasseOf(agendamento);
                          return (
                            <div key={agendamento.id} className="grid gap-2 px-4 py-3 text-sm sm:grid-cols-[repeat(auto-fit,minmax(130px,1fr))] sm:items-center">
                              <div>
                                <p className="font-semibold text-neutral-950">{agendamento.clientes?.nome || terminology.cliente}</p>
                                <p className="mt-1 text-xs text-neutral-500">{agendamento.procedimentos?.nome || terminology.procedimento} - {new Date(agendamento.inicio).toLocaleDateString("pt-BR", { timeZone })}</p>
                              </div>
                              <p className="text-neutral-600">Previsto: <strong className="text-neutral-950">{money(agendamento.valor)}</strong></p>
                              <p className="text-neutral-600">Pago: <strong className="text-neutral-950">{money(pago)}</strong></p>
                              <p className="text-neutral-600">Repasse: <strong className="text-neutral-950">{money(repasse)}</strong></p>
                            </div>
                          );
                        })}
                      </div>
                    </div>

                    <details className="mt-5 rounded-lg border border-neutral-200 bg-neutral-50 p-4">
                      <summary className="cursor-pointer text-sm font-bold text-neutral-800">Editar {profissionalLower}</summary>
                      <form action={updateProfissionalAction} className="mt-4 grid gap-4 sm:grid-cols-2">
                        <input type="hidden" name="id" value={item.id} />
                        <Field label="Nome" name="nome" required defaultValue={item.nome} />
                        <Field label="Especialidade" name="especialidade" placeholder={terminology.especialidadeExemplos} defaultValue={item.especialidade || ""} />
                        <Field label="Telefone" name="telefone" defaultValue={item.telefone || ""} />
                        <Field label="E-mail" name="email" type="email" defaultValue={item.email || ""} />
                        <Field label="Comissão (%)" name="comissao_percentual" type="number" min="0" max="100" step="0.01" defaultValue={Number(item.comissao_percentual || 0)} />
                        <div className="sm:col-span-2"><TextArea label="Observações" name="observacoes" defaultValue={item.observacoes || ""} /></div>
                        <div className="sm:col-span-2"><SubmitButton>Salvar alterações</SubmitButton></div>
                      </form>
                    </details>

                    <details className="mt-3 rounded-lg border border-neutral-200 bg-neutral-50 p-4">
                      <summary className="cursor-pointer text-sm font-bold text-neutral-800">Agenda e {terminology.procedimentos.toLocaleLowerCase("pt-BR")}</summary>
                      <ProfessionalScheduleForm key={JSON.stringify(config)} professional={{ id: item.id, nome: item.nome }} config={config} procedures={procedimentosAtivos || []} proceduresLabel={terminology.procedimentos} clinicSchedule={activeClinic.metadata?.horario_funcionamento} />
                    </details>

                    {canManageCommission ? <details className="mt-3 rounded-lg border border-neutral-200 bg-neutral-50 p-4">
                      <summary className="cursor-pointer text-sm font-bold text-neutral-800">Comissão em valor fixo</summary>
                      <form key={ownFixedRule?.valor_fixo || 0} action={saveProfessionalFixedCommissionAction} className="mt-4 space-y-3">
                        <input type="hidden" name="id" value={item.id} />
                        <label className="block sm:max-w-xs">
                          <span className="text-sm font-medium text-neutral-700">Valor por recebimento (R$)</span>
                          <input name="valor_fixo" type="number" min="0" step="0.01" defaultValue={Number(ownFixedRule?.valor_fixo || 0)} className="dashboard-field mt-2 h-11 w-full rounded-lg border border-neutral-200 bg-white px-3 text-sm" />
                        </label>
                        <p className="text-xs leading-5 text-neutral-500">Preenchido, substitui o percentual. Com 0, volta a valer o percentual. Se o cliente pagar em partes (sinal e restante), o valor fixo conta em cada pagamento. Regras por {terminology.procedimento.toLocaleLowerCase("pt-BR")} ficam em Financeiro, Configurações, e têm prioridade.</p>
                        <SubmitButton>Salvar comissão fixa</SubmitButton>
                      </form>
                    </details> : null}

                    <div className="mt-5 flex flex-wrap justify-end gap-2">
                      <form action={toggleProfissionalAction}>
                        <input type="hidden" name="id" value={item.id} />
                        <input type="hidden" name="ativo" value={item.ativo ? "false" : "true"} />
                        <ActionButton type="submit" className="h-9 rounded-lg border border-neutral-200 px-3 text-sm font-semibold">
                          {item.ativo ? "Desativar" : "Ativar"}
                        </ActionButton>
                      </form>
                      <DeleteProfissionalButton id={item.id} nome={item.nome} />
                    </div>
                  </div>
                </details>
                );
              })}
            </div>
          </section>
        </div>
      </section>
    </main>
  );
}
