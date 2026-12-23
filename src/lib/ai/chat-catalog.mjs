import { sanitizeProcedureLabel } from "./clinic-summary-core.mjs";

// Catálogo ativo da própria clínica. Dados de clientes nunca são lidos aqui.
export async function getClinicChatCatalog({ supabase, clinic, sources }) {
  if (!clinic?.id) throw new Error("AI_FORBIDDEN");
  const read = async (table, columns, limit) => {
    const { data, error } = await supabase.from(table).select(columns).eq("clinica_id", clinic.id).eq("ativo", true).order("nome").limit(limit);
    if (error || !Array.isArray(data)) throw new Error("AI_DATA_UNAVAILABLE");
    return data;
  };
  const [procedures, professionals] = await Promise.all([
    sources.includes("procedimentos") ? read("procedimentos", "nome,preco,preco_promocional,duracao_minutos", 40) : [],
    sources.includes("profissionais") ? read("profissionais", "nome,especialidade", 30) : [],
  ]);
  const price = (value) => Number(value) > 0 ? Number(value) : null;
  return {
    procedures: procedures.map((row) => ({ name: sanitizeProcedureLabel(row.nome), price: price(row.preco),
      promotionalPrice: price(row.preco_promocional), minutes: Number(row.duracao_minutos) || null })),
    professionals: professionals.map((row) => ({ name: String(row.nome || "").trim() || "Profissional sem nome",
      specialty: row.especialidade ? sanitizeProcedureLabel(row.especialidade) : null })),
  };
}
