import { getCurrentAdmin, isInternalAdminUser } from "@/lib/auth/session";
import { bahiaDateKey, csvCell, stageLabel } from "@/lib/admin/growth-core.mjs";
import { loadLeadsForExport } from "@/lib/admin/growth-service";

export async function GET(request) {
  const user = await getCurrentAdmin();
  if (!isInternalAdminUser(user)) return new Response("Acesso negado.", { status: 403 });
  const { searchParams } = new URL(request.url);
  const rows = await loadLeadsForExport({ q: searchParams.get("q"), campanha: searchParams.get("campanha"), status: searchParams.get("status") });
  const date = (value) => value ? new Date(value).toLocaleString("pt-BR", { timeZone: "America/Bahia" }) : "";
  const lines = [
    ["Nome", "WhatsApp", "E-mail", "Clínica", "Profissionais", "Plano", "Etapa", "Motivo da perda", "Origem", "Campanha", "Anúncio", "Chegou em", "Primeiro contato", "Próxima ação"],
    ...rows.map((lead) => [lead.nome, lead.whatsapp, lead.email, lead.clinica_nome, lead.profissionais_qtd, lead.plano_interesse, stageLabel(lead.status), lead.motivo_perda, lead.utm_source || lead.origem, lead.utm_campaign, lead.utm_content, date(lead.created_at), date(lead.primeiro_contato_em), date(lead.proxima_acao_em)]),
  ];
  return new Response(`\uFEFF${lines.map((line) => line.map(csvCell).join(";")).join("\r\n")}`, {
    headers: { "content-type": "text/csv; charset=utf-8", "content-disposition": `attachment; filename="leads-nexawi-${bahiaDateKey()}.csv"`, "cache-control": "no-store" },
  });
}
