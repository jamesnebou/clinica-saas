import { redirect } from "next/navigation";
import { cookies } from "next/headers";
import { createClient } from "@/lib/supabase/server";
import { isInternalAdminEmail } from "@/lib/saas/plans";
import { canAccessSection, getCurrentMembership } from "@/lib/auth/permissions";
import { sectionHasCapability } from "@/lib/auth/permissions";
import { getClinicCapabilities } from "@/lib/segments/service";
import { getClinicPlan } from "@/lib/saas/plans";
import { assertPlanEntitlement, effectivePlanAccess, lockedSectionCapability } from "@/lib/saas/plan-entitlements.mjs";

export function isInternalAdminUser(user) {
  return (
    isInternalAdminEmail(user?.email) ||
    user?.app_metadata?.internal_admin === true ||
    user?.app_metadata?.role === "internal_admin"
  );
}

export async function getCurrentUser(session) {
  const supabase = await createClient(session);
  const { data, error } = await supabase.auth.getUser();

  if (error || !data?.user) {
    return null;
  }

  return data.user;
}

// Sessão do painel interno, separada da sessão das clínicas.
export async function getCurrentAdmin() {
  return getCurrentUser({ admin: true });
}

export async function requireUser(loginPath = "/login-cliente") {
  const user = await getCurrentUser();

  if (!user) {
    redirect(loginPath);
  }

  return user;
}

export async function getUserClinics() {
  const supabase = await createClient();
  const user = await getCurrentUser();

  if (!user) {
    return { user: null, memberships: [], activeClinic: null };
  }

  const loadMemberships = () => supabase
    .from("usuarios_clinica")
    .select("id, clinica_id, user_id, papel, nome, email, ativo, permissoes, clinicas(id, nome, slug, documento, telefone, email, cidade, estado, status, plano, metadata, trial_ends_at, billing_email, asaas_customer_id, asaas_subscription_id, assinatura_status, proxima_cobranca_em, bloqueada_em, bloqueio_motivo)")
    .eq("ativo", true)
    .order("created_at", { ascending: true });

  // Logo depois de renovar a sessão, o banco pode recusar o token por um instante. Falha não significa "sem negócio".
  let { data, error } = await loadMemberships();
  for (const wait of [400, 1200]) {
    if (!error) break;
    await new Promise((resolve) => setTimeout(resolve, wait));
    ({ data, error } = await loadMemberships());
  }

  if (error) {
    console.error("Erro ao carregar clinicas do usuario:", error);
    return { user, memberships: [], activeClinic: null, error };
  }

  const userEmail = String(user.email || "").trim().toLowerCase();
  let memberships = (data || []).filter((item) => (
    item.user_id === user.id || String(item.email || "").trim().toLowerCase() === userEmail
  ));
  if (memberships.length) {
    const ids = [...new Set(memberships.map((item) => item.clinica_id).filter(Boolean))];
    const { data: entitlementRows, error: entitlementError } = await supabase.from("clinicas")
      .select("id, plan_entitlements_mode, plan_entitlements_version, ai_disabled_at")
      .in("id", ids);
    if (!entitlementError) {
      const entitlementById = new Map((entitlementRows || []).map((row) => [row.id, row]));
      memberships = memberships.map((item) => ({
        ...item,
        clinicas: item.clinicas ? { ...item.clinicas, ...(entitlementById.get(item.clinica_id) || {}) } : null,
      }));
    }
  }
  const cookieStore = await cookies();
  const selectedClinicId = cookieStore.get("nexawi_active_clinic")?.value || "";
  const selectedMembership = memberships.find((item) => item.clinica_id === selectedClinicId);
  const activeClinic = selectedMembership?.clinicas || memberships[0]?.clinicas || null;

  return { user, memberships, activeClinic, isInternalAdmin: isInternalAdminUser(user) };
}

// Só vai para o cadastro do negócio quem realmente ainda não tem um. Falha de leitura e conta interna voltam ao login.
export function pathWithoutClinic(context) {
  if (context?.error) return "/login-cliente?erro=sessao";
  return context?.isInternalAdmin ? "/login-cliente" : "/onboarding";
}

export async function requireClinic() {
  const context = await getUserClinics();

  if (!context.user) {
    redirect("/login-cliente");
  }

  return context;
}

export async function requireClinicSection(section) {
  const context = await requireClinic();
  const activeClinic = context.activeClinic;
  const supabase = await createClient();

  if (!activeClinic) {
    return { ...context, supabase };
  }

  const membership = getCurrentMembership(context.memberships, activeClinic.id);
  if (!canAccessSection(membership?.papel, section, membership)) {
    redirect("/dashboard?erro=permissao");
  }

  const missingCapability = lockedSectionCapability(activeClinic, section);
  if (missingCapability) redirect(`/dashboard/assinatura?recurso=${encodeURIComponent(missingCapability)}`);

  const plan = await getClinicPlan(activeClinic);
  const capabilities = await getClinicCapabilities({ clinic: activeClinic, plan, client: supabase });
  if (!sectionHasCapability(section, capabilities.effective)) {
    redirect("/dashboard?erro=recurso_indisponivel");
  }

  return { ...context, supabase };
}

export async function resolveClinicPlanEntitlements(context) {
  const clinic = context?.activeClinic;
  if (!clinic?.id) return null;
  const supabase = context.supabase || await createClient();
  const { data, error } = await supabase.from("clinicas")
    .select("id, plano, plan_entitlements_mode, plan_entitlements_version, ai_disabled_at")
    .eq("id", clinic.id)
    .maybeSingle();
  if (error || !data || data.id !== clinic.id) return null;
  return data;
}

export async function requireClinicCapability(section, capability, { redirectOnDenied = false } = {}) {
  const context = await requireClinicSection(section);
  const entitlementClinic = await resolveClinicPlanEntitlements(context);
  const membership = getCurrentMembership(context.memberships, entitlementClinic?.id);
  if (effectivePlanAccess({ clinic: entitlementClinic, capability, membership, userAllowed: true })) return context;
  if (redirectOnDenied) {
    redirect(`/dashboard/assinatura?recurso=${encodeURIComponent(capability)}`);
  }
  assertPlanEntitlement(null, capability);
}

export async function requireInternalAdmin() {
  const user = await getCurrentAdmin();
  if (!user) redirect("/login?next=/dashboard-admin");

  if (!isInternalAdminUser(user)) {
    const supabase = await createClient({ admin: true });
    await supabase.auth.signOut({ scope: "local" });
    redirect("/login?erro=admin");
  }

  return user;
}
