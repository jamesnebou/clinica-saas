import { Field, SubmitButton, TextArea } from "@/components/app-shell/ui";
import { createClinicWithOwnerAction, updateClinicCommercialAction, upsertSystemPlanAction } from "../admin/actions";
import { ConfirmActionForm, ActionButton } from "@/components/app-shell/form-buttons";
import { setClinicAiAction } from "./growth-actions";
import { ClinicDeleteForm } from "./clinicas/clinic-delete-form";

export function formatMoney(value) {
  return Number(value || 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
}

export function formatDate(value) {
  if (!value) return "Não informado";
  return new Date(value).toLocaleDateString("pt-BR");
}

export function formatDateInput(value) {
  if (!value) return "";
  return new Date(value).toISOString().slice(0, 10);
}

export function limitText(current, limit) {
  return `${current}/${limit}`;
}

export function SelectField({ label, name, defaultValue = "", children }) {
  return (
    <label className="block">
      <span className="text-sm font-semibold text-neutral-700">{label}</span>
      <select
        name={name}
        defaultValue={defaultValue || ""}
        className="mt-2 h-11 w-full rounded-xl border border-neutral-200 bg-white px-3 text-sm outline-none transition focus:border-[#ed7009]"
      >
        {children}
      </select>
    </label>
  );
}

export function StatusPill({ children, tone = "neutral" }) {
  const tones = {
    neutral: "bg-neutral-100 text-neutral-700",
    ok: "bg-emerald-50 text-emerald-700",
    warn: "bg-amber-50 text-amber-700",
    danger: "bg-red-50 text-red-700",
    accent: "bg-orange-50 text-[#ed7009]",
  };

  return <span className={`rounded-full px-3 py-1 text-xs font-black uppercase ${tones[tone] || tones.neutral}`}>{children}</span>;
}

export function PageHero({ eyebrow, title, description }) {
  return (
    <section className="relative min-w-0 overflow-hidden rounded-[2rem] bg-[#1c1c1c] p-6 text-white shadow-[0_30px_100px_rgba(28,28,28,0.24)] sm:p-7 lg:p-9">
      <div className="absolute inset-0 bg-[radial-gradient(circle_at_15%_20%,rgba(237,112,9,0.34),transparent_24rem),radial-gradient(circle_at_88%_0%,rgba(255,255,255,0.12),transparent_24rem)]" />
      <div className="relative max-w-3xl">
        <p className="text-xs font-black uppercase tracking-[0.28em] text-orange-300">{eyebrow}</p>
        <h1 className="mt-3 break-words text-3xl font-black tracking-tight sm:text-5xl">{title}</h1>
        <p className="mt-4 text-sm leading-7 text-white/68">{description}</p>
      </div>
    </section>
  );
}

const statusLabels = { trial: "Em teste", ativa: "Ativa", inadimplente: "Atrasada", cancelada: "Cancelada", bloqueada: "Bloqueada", pendente: "Pendente", inativa: "Inativa" };
const billingLabels = { trial: "Teste grátis", ativa: "Assinatura em dia", isenta: "Isenta", atrasada: "Pagamento atrasado", cancelada: "Assinatura cancelada", pendente: "Aguardando pagamento", pausada: "Cobrança pausada" };

export function ClinicEditCard({ clinic, plans }) {
  const plan = clinic.plan || plans[0];
  const free = clinic.plan_entitlements_mode && clinic.plan_entitlements_mode !== "catalog_v1";

  return (
    <details className="rounded-[1.5rem] border border-neutral-200 bg-white p-5 shadow-sm">
      <summary className="cursor-pointer list-none">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-lg font-black">{clinic.nome}</h2>
              <StatusPill tone={clinic.status === "ativa" ? "ok" : clinic.status === "inadimplente" ? "danger" : "warn"}>{statusLabels[clinic.status] || clinic.status}</StatusPill>
              <StatusPill tone="accent">{free ? "Acesso sem cobrança" : billingLabels[clinic.assinatura_status] || clinic.assinatura_status}</StatusPill>
            </div>
            <p className="mt-2 text-sm text-neutral-500">{clinic.email || clinic.billing_email || "Sem e-mail"} · {clinic.cidade || "Cidade não informada"}</p>
            <p className="mt-1 text-xs text-neutral-500">Desde {formatDate(clinic.created_at)} · {clinic.usage.ultimo_acesso ? `último acesso em ${formatDate(clinic.usage.ultimo_acesso)}` : "ainda não entrou"} · já pagou {formatMoney(clinic.usage.total_pago)}</p>
          </div>
          <div className="grid grid-cols-2 gap-2 text-xs text-neutral-600 sm:grid-cols-4 lg:min-w-[420px]">
            <span className="rounded-xl bg-neutral-50 px-3 py-2">Usuários <b>{free ? clinic.usage.usuarios : limitText(clinic.usage.usuarios, plan?.limite_usuarios || 0)}</b></span>
            <span className="rounded-xl bg-neutral-50 px-3 py-2">Profissionais <b>{free ? clinic.usage.profissionais : limitText(clinic.usage.profissionais, plan?.limite_profissionais || 0)}</b></span>
            <span className="rounded-xl bg-neutral-50 px-3 py-2">Clientes <b>{free ? clinic.usage.clientes : limitText(clinic.usage.clientes, plan?.limite_clientes || 0)}</b></span>
            <span className="rounded-xl bg-neutral-50 px-3 py-2">Agenda/mês <b>{free ? clinic.usage.agendamentos_mes : limitText(clinic.usage.agendamentos_mes, plan?.limite_agendamentos_mes || 0)}</b></span>
          </div>
        </div>
      </summary>

      <form action={updateClinicCommercialAction} className="mt-5 grid gap-4 rounded-2xl bg-neutral-50 p-4 md:grid-cols-3">
        <input type="hidden" name="clinica_id" value={clinic.id} />
        <SelectField label="Status" name="status" defaultValue={clinic.status}>
          <option value="trial">Em teste</option>
          <option value="ativa">Ativa</option>
          <option value="inadimplente">Inadimplente</option>
          <option value="cancelada">Cancelada</option>
        </SelectField>
        <SelectField label="Plano" name="plano" defaultValue={clinic.plano}>
          {plans.map((planOption) => (
            <option key={planOption.slug} value={planOption.slug}>{planOption.nome} · {formatMoney(planOption.preco_mensal)}</option>
          ))}
        </SelectField>
        <Field label="Fim do teste" name="trial_ends_at" type="date" defaultValue={formatDateInput(clinic.trial_ends_at)} />
        <Field label="E-mail cobrança" name="billing_email" type="email" defaultValue={clinic.billing_email || clinic.email || ""} />
        <Field label="Próxima cobrança" name="proxima_cobranca_em" type="date" defaultValue={clinic.proxima_cobranca_em || ""} />
        <Field label="Código do cliente no Asaas" name="asaas_customer_id" defaultValue={clinic.asaas_customer_id || ""} />
        <Field label="Código da assinatura no Asaas" name="asaas_subscription_id" defaultValue={clinic.asaas_subscription_id || ""} />
        <label className="flex items-center gap-2 rounded-xl border border-neutral-200 bg-white px-3 py-2 text-sm font-semibold text-neutral-700 md:col-span-3">
          <input type="checkbox" name="isento_cobranca" defaultChecked={clinic.assinatura_status === "isenta"} />
          Isentar cobrança desta clínica
        </label>
        <div className="md:col-span-3">
          <TextArea label="Motivo de bloqueio/observação" name="bloqueio_motivo" defaultValue={clinic.bloqueio_motivo || ""} />
        </div>
        <div className="md:col-span-3">
          <SubmitButton>Salvar clínica</SubmitButton>
        </div>
      </form>
      <ConfirmActionForm
        action={setClinicAiAction}
        message={clinic.ai_disabled_at ? `Ligar a NexaWi IA para ${clinic.nome}?` : `Desligar a NexaWi IA para ${clinic.nome}? Ela some do menu e para de responder.`}
        className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-neutral-200 bg-white p-4"
      >
        <input type="hidden" name="clinica_id" value={clinic.id} />
        <input type="hidden" name="ia" value={clinic.ai_disabled_at ? "ligar" : "desligar"} />
        <div className="min-w-0 flex-1 basis-56">
          <h3 className="font-black text-neutral-950">NexaWi IA: {clinic.ai_disabled_at ? "desligada" : "permitida"}</h3>
          <p className="mt-1 text-sm leading-6 text-neutral-600">{clinic.ai_disabled_at
            ? `Desligada em ${new Date(clinic.ai_disabled_at).toLocaleDateString("pt-BR", { timeZone: "America/Bahia" })}. As conversas antigas continuam no prazo de 30 dias.`
            : "Aparece para donas e administradores quando a IA estiver liberada no sistema."}</p>
        </div>
        <ActionButton className={`min-h-11 rounded-lg px-4 text-sm font-bold ${clinic.ai_disabled_at ? "bg-neutral-900 text-white" : "border border-neutral-300 bg-white text-neutral-900"}`}>{clinic.ai_disabled_at ? "Ligar IA" : "Desligar IA"}</ActionButton>
      </ConfirmActionForm>
      <ClinicDeleteForm
        clinicId={clinic.id}
        clinicName={clinic.nome}
        isProtected={clinic.slug === "demo-nexawi-clinicas"}
      />
    </details>
  );
}

export function CreateClinicForm({ plans }) {
  return (
    <form action={createClinicWithOwnerAction} className="rounded-[1.75rem] border border-neutral-200 bg-white p-5 shadow-sm">
      <h2 className="text-lg font-black">Criar clínica e dono(a)</h2>
      <p className="mt-2 text-sm leading-6 text-neutral-600">Cria a clínica e o acesso da pessoa responsável.</p>
      <div className="mt-4 space-y-4">
        <Field label="Nome da clínica" name="nome" required />
        <Field label="Slug" name="slug" placeholder="clinica-bella-skin" />
        <Field label="Marca exibida" name="brand_name" placeholder="Bella Skin" />
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Documento" name="documento" />
          <Field label="Telefone" name="telefone" />
          <Field label="Cidade" name="cidade" />
          <Field label="Estado" name="estado" />
        </div>
        <Field label="E-mail da clínica" name="email" type="email" />
        <Field label="Endereço" name="endereco" />
        <div className="grid gap-4 sm:grid-cols-2">
          <SelectField label="Status inicial" name="status" defaultValue="trial">
            <option value="trial">Em teste</option>
            <option value="ativa">Ativa</option>
          </SelectField>
          <SelectField label="Plano" name="plano" defaultValue="starter">
            {plans.map((planOption) => (
              <option key={planOption.slug} value={planOption.slug}>{planOption.nome}</option>
            ))}
          </SelectField>
        </div>
        <div className="rounded-2xl bg-neutral-50 p-3">
          <p className="text-sm font-black text-neutral-800">Responsável pela clínica</p>
          <div className="mt-3 space-y-4">
            <Field label="Nome" name="owner_nome" />
            <Field label="E-mail de acesso" name="owner_email" type="email" required />
            <Field label="Senha temporária" name="owner_password" type="password" required />
          </div>
        </div>
        <SubmitButton>Criar clínica</SubmitButton>
      </div>
    </form>
  );
}

export function PlanForm({ plan }) {
  return (
    <form action={upsertSystemPlanAction} className="rounded-[1.5rem] border border-neutral-200 bg-white p-5 shadow-sm">
      <div className="grid gap-4 md:grid-cols-2">
        <Field label="Slug" name="slug" placeholder="starter" defaultValue={plan?.slug || ""} required />
        <Field label="Nome" name="nome" placeholder="Starter" defaultValue={plan?.nome || ""} required />
        <Field label="Preço mensal" name="preco_mensal" type="number" defaultValue={plan?.preco_mensal ?? 0} />
        <Field label="Ordem" name="ordem" type="number" defaultValue={plan?.ordem ?? 0} />
        <Field label="Usuários" name="limite_usuarios" type="number" defaultValue={plan?.limite_usuarios ?? 3} />
        <Field label="Profissionais" name="limite_profissionais" type="number" defaultValue={plan?.limite_profissionais ?? 3} />
        <Field label="Clientes" name="limite_clientes" type="number" defaultValue={plan?.limite_clientes ?? 300} />
        <Field label="Agendamentos/mês" name="limite_agendamentos_mes" type="number" defaultValue={plan?.limite_agendamentos_mes ?? 500} />
      </div>
      <div className="mt-4">
        <TextArea label="Descrição" name="descricao" defaultValue={plan?.descricao || ""} />
      </div>
      <label className="mt-4 flex items-center gap-2 text-sm font-medium text-neutral-700">
        <input name="ativo" type="checkbox" defaultChecked={plan?.ativo ?? true} /> Plano ativo
      </label>
      <div className="mt-4">
        <SubmitButton>{plan ? "Salvar plano" : "Criar plano"}</SubmitButton>
      </div>
    </form>
  );
}


