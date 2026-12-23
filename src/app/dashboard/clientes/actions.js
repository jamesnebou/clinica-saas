"use server";

import { requireClinicSection } from "@/lib/auth/session";
import { isSameContact } from "@/lib/clinic/client-search.mjs";
import { normalizeCrmEmail, normalizeCrmPhone } from "@/lib/crm/core.mjs";
import { readAllRows } from "@/lib/supabase/all-rows.mjs";

export async function findDuplicateClientsAction(input = {}) {
  const telefone = String(input?.telefone || "").slice(0, 40);
  const email = String(input?.email || "").slice(0, 254);
  if (!normalizeCrmPhone(telefone) && !normalizeCrmEmail(email)) return [];

  const { activeClinic, supabase } = await requireClinicSection("clientes");
  if (!activeClinic) return [];
  // Os telefones são gravados em formatos livres, por isso a comparação é feita só pelos números.
  const { data, error } = await readAllRows(() => supabase.from("clientes").select("id, nome, telefone, email").eq("clinica_id", activeClinic.id).order("id"));
  if (error) throw error;
  return data.filter((client) => isSameContact(client, { telefone, email })).slice(0, 5)
    .map(({ id, nome, telefone: phone, email: address }) => ({ id, nome, telefone: phone, email: address }));
}
