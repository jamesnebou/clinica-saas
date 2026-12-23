import { getClinicAiMembership } from "./access.mjs";
import { canAccessSection, sectionHasCapability } from "@/lib/auth/permissions";
import { getClinicPlan } from "@/lib/saas/plans";
import { getClinicCapabilities } from "@/lib/segments/service";

const AI_SOURCE_SECTIONS = new Set(["agenda", "financeiro", "clientes", "procedimentos", "profissionais"]);

export async function createClinicAiSourceGuard({ context, clinic, supabase }) {
  const membership = getClinicAiMembership(context, clinic);
  if (!membership || !["ativa", "trial"].includes(context?.activeClinic?.status)) return () => false;
  const { data: overrides, error } = await supabase.from("clinica_capability_overrides")
    .select("capability,habilitada").eq("clinica_id", clinic.id);
  if (error || !Array.isArray(overrides)) return () => false;
  const plan = await getClinicPlan(context.activeClinic, { strict: true });
  const capabilities = await getClinicCapabilities({ clinic: context.activeClinic, plan, overrides, client: supabase, strict: true });
  const canOpen = (section) => canAccessSection(membership.papel, section, membership) && sectionHasCapability(section, capabilities.effective);
  const guard = (sources) => Array.isArray(sources) && sources.length > 0
    && sources.every((section) => AI_SOURCE_SECTIONS.has(section) && canOpen(section));
  // Telas citadas no guia de uso; não libera leitura de dados.
  guard.canOpen = canOpen;
  return guard;
}
