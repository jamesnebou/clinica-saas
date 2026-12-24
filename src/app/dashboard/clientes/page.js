import { MobileCard, MobileCardSummary, MobileReveal } from "@/components/app-shell/mobile-collapse";
import { ActionButton, ConfirmActionForm } from "@/components/app-shell/form-buttons";
import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { requireClinicSection } from "@/lib/auth/session";
import { EmptyClinicState, EmptyState, Field, Notice, PageHeader, TextArea } from "@/components/app-shell/ui";
import { deleteClienteAction, updateClienteStatusAction } from "../actions";
import { NewClientForm } from "./new-client-form";
import { cleanClientSearch, matchesClientSearch } from "@/lib/clinic/client-search.mjs";
import { readAllRows } from "@/lib/supabase/all-rows.mjs";
import { getPrimaryClinicSegment } from "@/lib/segments/service";
import { canAccessProntuario } from "@/lib/auth/permissions";

export const metadata = { title: "Clientes | NexaWi Clínicas" };

export default async function ClientesPage({ searchParams }) {
  const params = await searchParams;
  const search = cleanClientSearch(params?.q);
  const { activeClinic, memberships } = await requireClinicSection("clientes");

  if (!activeClinic) {
    return <main className="px-5 py-8 sm:px-8 lg:px-10"><EmptyClinicState /></main>;
  }

  const supabase = await createClient();
  const segment = await getPrimaryClinicSegment(activeClinic.id, supabase);
  const terminology = segment.labels;
  const clienteLower = terminology.cliente.toLocaleLowerCase("pt-BR");
  const clientesLower = terminology.clientes.toLocaleLowerCase("pt-BR");
  const membership = memberships.find((item) => item.clinica_id === activeClinic.id);
  const canDeleteClient = ["owner", "admin"].includes(membership?.papel) && canAccessProntuario(membership);
  const { data: todosClientes } = await readAllRows(() => supabase
    .from("clientes")
    .select("id, nome, telefone, email, cpf, status, origem, consentimento_lgpd, created_at")
    .eq("clinica_id", activeClinic.id)
    .order("created_at", { ascending: false })
    .order("id"));
  const clientes = todosClientes.filter((cliente) => matchesClientSearch(cliente, search));

  return (
    <main className="min-w-0 w-full px-4 py-8 sm:px-6 lg:px-8">
  <section className="w-full min-w-0 max-w-[1480px] mx-auto">
        <PageHeader eyebrow={segment.name} title={`${terminology.clientes} e leads`} description={`Cadastro de ${clientesLower}, com consentimento LGPD e origem.`} />

        {params?.erro ? <div role="alert" className="mt-6"><Notice type="warning" title="Não foi possível concluir">{params.mensagem || "Confira os dados e tente novamente."}</Notice></div> : null}

        <div className="mt-8 grid grid-cols-1 gap-6 xl:grid-cols-[420px_minmax(0,1fr)]">
          <MobileReveal key={todosClientes.length} label={`Novo ${clienteLower}`}>
          <NewClientForm submitLabel={`Cadastrar ${clienteLower}`}>
            <h2 className="text-lg font-semibold">Novo {clienteLower}</h2>
            <div className="mt-4 space-y-4">
              <Field label="Nome" name="nome" required />
              <Field label="Telefone/WhatsApp" name="telefone" />
              <Field label="E-mail" name="email" type="email" />
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="CPF" name="cpf" />
                <Field label="Nascimento" name="data_nascimento" type="date" />
              </div>
              <Field label="Origem" name="origem" placeholder="Instagram, indicação, tráfego pago..." />
              <TextArea label="Observações" name="observacoes" />
              <label className="flex items-start gap-3 rounded-lg bg-neutral-50 p-3 text-sm text-neutral-700">
                <input className="mt-1" name="consentimento_lgpd" type="checkbox" />
                {terminology.cliente} autorizou o cadastro e tratamento dos dados pelo negócio.
              </label>
            </div>
          </NewClientForm>
          </MobileReveal>

          <section className="rounded-lg border border-neutral-200 bg-white p-5 shadow-sm">
            <h2 className="text-lg font-semibold">Lista de {clientesLower}</h2>
            <form action="/dashboard/clientes" role="search" className="mt-4 flex flex-wrap gap-2">
              <input key={search} name="q" type="search" defaultValue={search} aria-label={`Buscar ${clienteLower}`} placeholder="Buscar por nome, telefone, e-mail ou CPF" className="dashboard-field h-11 min-w-0 flex-1 rounded-lg border border-neutral-200 px-3 text-sm" />
              <button type="submit" className="h-11 rounded-lg bg-neutral-950 px-5 text-sm font-semibold text-white">Buscar</button>
              {search ? <Link href="/dashboard/clientes" className="inline-flex h-11 items-center rounded-lg border border-neutral-200 px-4 text-sm font-semibold">Limpar</Link> : null}
            </form>
            <p className="mt-2 text-xs text-neutral-500" role="status">{search ? `${clientes.length} de ${todosClientes.length} encontrados para "${search}"` : `${todosClientes.length} no total`}</p>
            <div className="mt-4 space-y-3">
              {search && !clientes.length ? (
                <EmptyState title="Nenhum resultado" description="Confira a escrita ou busque só por uma parte do nome ou do telefone." />
              ) : clientes.length === 0 ? (
                <EmptyState title={`Nenhum ${clienteLower} cadastrado ainda`} description={`Cadastre o primeiro ${clienteLower} para liberar ficha, ${terminology.anamnese.toLocaleLowerCase("pt-BR")}, histórico de agenda e retorno recomendado.`} />
              ) : clientes.map((cliente) => (
                <MobileCard key={cliente.id} className="rounded-lg border border-neutral-200 p-4">
                  <div className="flex flex-col gap-3 xl:flex-row xl:items-start xl:justify-between">
                    <MobileCardSummary label={`opções de ${cliente.nome}`}>
                      <h3 className="font-semibold">{cliente.nome}</h3>
                      <p className="mt-1 text-sm text-neutral-600 [overflow-wrap:anywhere]">{cliente.telefone || "Sem telefone"} {cliente.email ? `· ${cliente.email}` : ""}</p>
                      <p className="mt-1 text-xs text-neutral-500">
                        Origem: {cliente.origem || "-"}<span className="mobile-more"> · LGPD cadastral: {cliente.consentimento_lgpd ? "sim" : "não"}</span>
                      </p>
                    </MobileCardSummary>
                    <div className="mobile-more flex flex-wrap gap-2">
                      <Link href={`/dashboard/clientes/${cliente.id}`} className="inline-flex h-9 items-center rounded-lg border border-[color-mix(in_srgb,var(--clinic-primary)_24%,#e5e5e5)] px-3 text-sm font-semibold text-[var(--clinic-primary)]">
                        Abrir ficha
                      </Link>
                      <form action={updateClienteStatusAction} className="flex max-w-full flex-wrap gap-2">
                        <input type="hidden" name="id" value={cliente.id} />
                        <select name="status" defaultValue={cliente.status} className="h-9 rounded-lg border border-neutral-200 bg-white px-2 text-sm">
                          <option value="lead">Lead</option>
                          <option value="ativo">Ativo</option>
                          <option value="inativo">Inativo</option>
                          <option value="bloqueado">Bloqueado</option>
                        </select>
                        <ActionButton type="submit" className="h-9 rounded-lg border border-neutral-200 px-3 text-sm font-semibold">Salvar</ActionButton>
                      </form>
                      {canDeleteClient ? <ConfirmActionForm message={`Excluir o cadastro de "${cliente.nome}"? A ficha, a anamnese, as fotos e os termos também serão apagados. Esta ação não pode ser desfeita.`} action={deleteClienteAction}>
                        <input type="hidden" name="id" value={cliente.id} />
                        <ActionButton type="submit" className="h-9 rounded-lg border border-red-200 px-3 text-sm font-semibold text-red-700">Excluir</ActionButton>
                      </ConfirmActionForm> : null}
                    </div>
                  </div>
                </MobileCard>
              ))}
            </div>
          </section>
        </div>
      </section>
    </main>
  );
}

