import { Search } from "lucide-react";
import { getSystemPlans } from "@/lib/saas/plans";
import { loadClinicPage } from "@/lib/admin/growth-service";
import { ClinicEditCard } from "../admin-core";
import { AdminHeader, Banner, Empty, Pagination, ghostButton, inputClass, number, safely } from "../growth-ui";

export const metadata = { title: "Clínicas admin | NexaWi Clínicas" };

const ERROR_MESSAGES = {
  ia: "Não foi possível mudar a NexaWi IA. Nada foi alterado.",
  dados_invalidos: "Preencha a confirmação e escolha o tipo de exclusão.",
  clinica_nao_encontrada: "A clínica não foi encontrada.",
  demo_protegida: "A clínica demo oficial é protegida e não pode ser excluída.",
  confirmacao_incorreta: "O nome informado não corresponde ao nome da clínica.",
  migration_pendente: "A migration de exclusão ainda não está disponível no banco.",
  membros_indisponiveis: "Não foi possível conferir os usuários vinculados. Nada foi excluído.",
  asaas_cancelamento: "Não foi possível cancelar a assinatura no Asaas. Nada foi excluído.",
  banco_de_dados: "Não foi possível excluir a clínica do banco de dados.",
};

const PATH = "/dashboard-admin/clinicas";
const PAGE_SIZE = 25;

export default async function DashboardAdminClinicasPage({ searchParams }) {
  const query = await searchParams;
  const one = (key) => String(query?.[key] || "").slice(0, 80);
  const filters = { q: one("q"), situacao: one("situacao"), plano: one("plano") };
  const page = Math.max(1, Number.parseInt(one("pagina"), 10) || 1);
  const [plans, result] = await Promise.all([getSystemPlans(), safely(loadClinicPage({ ...filters, page, pageSize: PAGE_SIZE }), "clinics")]);
  const planMap = new Map(plans.map((plan) => [plan.slug, plan]));
  const clinics = (result.data?.rows || []).map(({ health, ...clinic }) => ({
    ...clinic,
    plan: planMap.get(clinic.plano),
    usage: { usuarios: 0, profissionais: 0, clientes: 0, ...health, agendamentos_mes: health.agendamentos_mes || 0 },
  }));
  const warningCount = Number(query?.warnings || 0);

  return (
    <div className="min-w-0 space-y-5">
      <AdminHeader title="Clínicas" description="Plano, cobrança e uso de cada clínica. Toque em uma para editar." />
      {query?.ok === "excluida" ? <Banner>Clínica e dados relacionados excluídos do banco.{query.scope === "full" ? " Contas de acesso exclusivas também foram removidas." : " As contas de acesso foram preservadas."}{warningCount > 0 ? ` ${warningCount} limpeza(s) complementar(es) precisam de revisão.` : ""}</Banner> : null}
      {query?.ok === "clinica" ? <Banner>Clínica criada.</Banner> : null}
      {query?.erro ? <Banner tone="danger">{ERROR_MESSAGES[query.erro] || "Não foi possível excluir a clínica."}</Banner> : null}
      {result.error ? <Banner tone="danger">Não foi possível carregar as clínicas agora.</Banner> : null}

      <form action={PATH} className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_180px_160px_auto]">
        <label className="relative"><span className="sr-only">Buscar</span><Search size={17} className="pointer-events-none absolute left-3 top-3.5 text-neutral-500" /><input name="q" defaultValue={filters.q} placeholder="Nome, e-mail ou cidade" className={`${inputClass} pl-10`} /></label>
        <label><span className="sr-only">Situação</span><select name="situacao" defaultValue={filters.situacao} className={inputClass}><option value="">Todas</option><option value="pagante">Pagando em dia</option><option value="teste">Em teste</option><option value="vencido">Teste terminado</option><option value="atrasada">Pagamento atrasado</option><option value="cancelada">Canceladas</option></select></label>
        <label><span className="sr-only">Plano</span><select name="plano" defaultValue={filters.plano} className={inputClass}><option value="">Todos os planos</option>{plans.map((plan) => <option key={plan.slug} value={plan.slug}>{plan.nome}</option>)}</select></label>
        <button className={ghostButton}>Filtrar</button>
      </form>

      <p className="text-sm font-semibold text-neutral-600">{number(result.data?.count)} {result.data?.count === 1 ? "clínica" : "clínicas"}</p>
      <section className="space-y-3">
        {clinics.length ? clinics.map((clinic) => <ClinicEditCard key={clinic.id} clinic={clinic} plans={plans} />) : result.data ? <Empty>Nenhuma clínica com esse filtro.</Empty> : null}
      </section>
      <Pagination page={page} pageSize={PAGE_SIZE} total={result.data?.count || 0} path={PATH} params={filters} />
    </div>
  );
}
