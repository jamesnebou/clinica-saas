import { FinanceNav } from "./finance-nav";
import { requireClinicSection, resolveClinicPlanEntitlements } from "@/lib/auth/session";
import { canAccessSection, getCurrentMembership } from "@/lib/auth/permissions";
import { getSystemPlans } from "@/lib/saas/plans";
import { buildPlanCards, clinicHasEntitlement, describeLock, FINANCE_NAV_ENTITLEMENT, lockedCapability } from "@/lib/saas/plan-entitlements.mjs";

export default async function FinanceLayout({ children }) {
  const context = await requireClinicSection("financeiro");
  const clinic = await resolveClinicPlanEntitlements(context);
  const allowedPaths = Object.entries(FINANCE_NAV_ENTITLEMENT)
    .filter(([, capability]) => capability === "financeiro" || clinicHasEntitlement(clinic, capability))
    .map(([path]) => path);
  const lockedPaths = Object.entries(FINANCE_NAV_ENTITLEMENT).filter(([, capability]) => lockedCapability(clinic, capability));
  const membership = getCurrentMembership(context.memberships, clinic?.id);
  const lockOptions = {
    cards: lockedPaths.length ? buildPlanCards(await getSystemPlans(), clinic?.plano) : [],
    canUpgrade: canAccessSection(membership?.papel, "assinatura", membership),
  };
  const locks = Object.fromEntries(lockedPaths.map(([path, capability]) => [path, describeLock(capability, lockOptions)]));
  return <div className="min-w-0"><FinanceNav allowedPaths={allowedPaths} locks={locks} />{children}</div>;
}
