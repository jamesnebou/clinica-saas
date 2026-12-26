import { ActionButton } from "@/components/app-shell/form-buttons";
import { createHash } from "node:crypto";
import { redirect } from "next/navigation";
import { LogOut, Sparkles } from "lucide-react";
import { pathWithoutClinic, requireClinic } from "@/lib/auth/session";
import { signOutAction } from "@/app/login/actions";
import { getClinicBillingState, getClinicPlan, getSystemPlans } from "@/lib/saas/plans";
import { buildPlanCards, describeLock, lockedSectionCapability } from "@/lib/saas/plan-entitlements.mjs";
import { MobileSidebarMenu, SidebarNav } from "@/components/app-shell/sidebar-nav";
import { canAccessSection, getCurrentMembership, sectionHasCapability } from "@/lib/auth/permissions";
import { getClinicCapabilities, getClinicTerminology } from "@/lib/segments/service";
import { createClient } from "@/lib/supabase/server";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { isDemoLoginEmail } from "@/lib/demo/demo-account";
import { DemoGuidedTour } from "@/components/demo/demo-guided-tour";
import { DemoConversionCta } from "@/components/demo/demo-conversion-cta";
import { switchActiveClinicAction } from "./clinic-actions";
import { DashboardThemeToggle } from "@/components/app-shell/dashboard-theme-toggle";
import { canUseClinicAi } from "@/lib/ai/access.mjs";
import { getPendingSystemAnnouncements } from "@/lib/announcements/service";
import { SystemAnnouncementBanner } from "@/components/app-shell/system-announcement-banner";
import { HolidayPopup } from "@/components/app-shell/holiday-popup";
import { SystemAnnouncementPopup } from "@/components/app-shell/system-announcement-popup";
import { ClinicAiConversationProvider } from "./ia/conversation-memory";
import { InstallApp, InstallCapture } from "@/components/app-shell/install-app";
import { chargeNotice } from "@/lib/saas/subscription-lifecycle.mjs";

const APP_METADATA = {
  manifest: "/nexawi.webmanifest",
  appleWebApp: { capable: true, title: "NexaWi", statusBarStyle: "default" },
  icons: { apple: "/app/apple-180.png" },
};

export async function generateMetadata() {
  try {
    const { activeClinic } = await requireClinic();
    const metadata = activeClinic?.metadata || {};
    const site = metadata.site_publico || {};
    const brandName = metadata.brand_name || activeClinic?.nome || "NexaWi Clínicas";
    const faviconUrl = site.favicon_url || metadata.logo_url || "";

    return {
      ...APP_METADATA,
      title: `${brandName} | Dashboard`,
      icons: faviconUrl ? {
        icon: [{ url: faviconUrl }],
        shortcut: [{ url: faviconUrl }],
        apple: [{ url: faviconUrl }],
      } : APP_METADATA.icons,
    };
  } catch {
    return { ...APP_METADATA, title: "Dashboard | Cl\u00ednica SaaS" };
  }
}

const navItems = [
  { href: "/dashboard", label: "Visão geral", icon: "dashboard", section: "dashboard" },
  { href: "/dashboard/ia", label: "NexaWi IA", icon: "ai", section: "dashboard", aiOnly: true },
  { href: "/dashboard/bi", label: "Inteligência / BI", icon: "bi", section: "bi" },
  { href: "/dashboard/agenda", label: "Agenda", icon: "agenda", section: "agenda" },
  { href: "/dashboard/notificacoes", label: "Notificações", icon: "notificacoes", section: "notificacoes" },
  { href: "/dashboard/whatsapp", label: "WhatsApp", icon: "whatsapp", section: "whatsapp" },
  { href: "/dashboard/clientes", label: "Clientes", icon: "clientes", section: "clientes" },
  { href: "/dashboard/crm", label: "CRM", icon: "crm", section: "crm" },
  { href: "/dashboard/automacoes", label: "Automações", icon: "automacoes", section: "automacoes" },
  { href: "/dashboard/profissionais", label: "Profissionais", icon: "profissionais", section: "profissionais" },
  { href: "/dashboard/procedimentos", label: "Procedimentos", icon: "procedimentos", section: "procedimentos" },
  { href: "/dashboard/produtos", label: "Lojinha", icon: "produtos", section: "produtos" },
  { href: "/dashboard/pedidos", label: "Pedidos", icon: "pedidos", section: "pedidos" },
  { href: "/dashboard/usuarios", label: "Usuários", icon: "usuarios", section: "usuarios" },
  { href: "/dashboard/configuracoes", label: "Configurações", icon: "configuracoes", section: "configuracoes" },
  { href: "/dashboard/financeiro", label: "Financeiro", icon: "financeiro", section: "financeiro" },
  { href: "/dashboard/assinatura", label: "Assinatura", icon: "assinatura", section: "assinatura" },
  { href: "/dashboard/tutoriais", label: "Tutoriais", icon: "tutoriais", section: "tutoriais" },
];

function safeColor(value, fallback) {
  const color = String(value || "").trim();
  return /^#[0-9a-f]{6}$/i.test(color) ? color : fallback;
}

function formatDate(value) {
  if (!value) return "-";
  return new Date(`${value}`.includes("T") ? value : `${value}T12:00:00`).toLocaleDateString("pt-BR", { timeZone: "America/Bahia" });
}

async function getChargeNotice(activeClinic) {
  if (["cancelada"].includes(String(activeClinic?.status || "").toLowerCase())) return null;
  if (["cancelada", "isenta"].includes(String(activeClinic?.assinatura_status || "").toLowerCase())) return null;

  let query = supabaseAdmin
    .from("asaas_cobrancas")
    .select("id, asaas_subscription_id, status, valor, vencimento, invoice_url")
    .eq("clinica_id", activeClinic.id)
    .in("status", ["pending", "pendente", "overdue", "vencido"]);
  if (activeClinic.asaas_subscription_id) query = query.eq("asaas_subscription_id", activeClinic.asaas_subscription_id);
  const { data, error } = await query
    .order("vencimento", { ascending: true })
    .limit(10);

  if (error) {
    console.error("Erro ao carregar cobranca pendente:", error);
    return null;
  }

  return chargeNotice(data || [], activeClinic.assinatura_status);
}

async function getNotificationBadgeCount(activeClinic) {
  const since = new Date();
  since.setDate(since.getDate() - 7);

  const { count, error } = await supabaseAdmin
    .from("site_agendamentos_publicos")
    .select("id", { count: "exact", head: true })
    .eq("clinica_id", activeClinic.id)
    .gte("created_at", since.toISOString())
    .is("visualizado_em", null);

  if (error) {
    console.error("notification_badge_count_failed");
    return 0;
  }

  return count || 0;
}

export default async function DashboardLayout({ children }) {
  const context = await requireClinic();
  const { user, activeClinic } = context;

  if (!activeClinic) {
    redirect(pathWithoutClinic(context));
  }

  const metadata = activeClinic.metadata || {};
  const primaryColor = safeColor(metadata.primary_color, "#047857");
  const accentColor = safeColor(metadata.accent_color, "#10b981");
  const brandName = metadata.brand_name || activeClinic.nome || "NexaWi Clínicas";
  const logoUrl = metadata.logo_url || "";
  const billingState = getClinicBillingState(activeClinic);
  const membership = getCurrentMembership(context.memberships, activeClinic.id);
  const role = membership?.papel || "recepcao";
  const isDemo = isDemoLoginEmail(user?.email);
  const supabase = await createClient();
  const [billingNotice, notificationCount, plan, systemAnnouncements] = await Promise.all([
    getChargeNotice(activeClinic),
    getNotificationBadgeCount(activeClinic),
    getClinicPlan(activeClinic),
    getPendingSystemAnnouncements(context),
  ]);
  // A demonstração é usada por visitantes, que não são clientes: lá o popup só aparece no ambiente de teste.
  const popups = isDemo && process.env.VERCEL_ENV === "production" ? [] : systemAnnouncements.filter((item) => item.kind === "popup");
  const notices = systemAnnouncements.filter((item) => item.kind !== "popup");
  const [capabilities, terminology] = await Promise.all([
    getClinicCapabilities({ clinic: activeClinic, plan, client: supabase }),
    getClinicTerminology(activeClinic.id, supabase),
  ]);
  const terminologyBySection = {
    clientes: terminology.clientes,
    profissionais: terminology.profissionais,
    procedimentos: terminology.procedimentos,
  };
  const lockedSections = new Map(navItems
    .map((item) => [item.section, lockedSectionCapability(activeClinic, item.section)])
    .filter(([, capability]) => capability));
  const planCards = lockedSections.size ? buildPlanCards(await getSystemPlans(), activeClinic.plano) : [];
  const canUpgrade = canAccessSection(role, "assinatura", membership);
  const disabledCapabilities = new Set(capabilities.overrides.filter((item) => !item.habilitada).map((item) => item.capability));
  const allowedNavItems = navItems
    .filter((item) => (!item.aiOnly || canUseClinicAi(context))
      && canAccessSection(role, item.section, membership) && (sectionHasCapability(item.section, capabilities.effective)
        || (lockedSections.has(item.section) && !disabledCapabilities.has(lockedSections.get(item.section))
          && sectionHasCapability(item.section, capabilities.segment))))
    .map((item) => lockedSections.has(item.section) ? { ...item, lock: describeLock(lockedSections.get(item.section), { cards: planCards, canUpgrade }) } : item)
    .map((item) => terminologyBySection[item.section] ? { ...item, label: terminologyBySection[item.section] } : item)
    .map((item) => item.section === "notificacoes" && notificationCount > 0 ? { ...item, badge: notificationCount } : item);
  const clinicOptions = context.memberships
    .filter((item) => item.clinicas?.id)
    .map((item) => ({ id: item.clinicas.id, name: item.clinicas.nome || "Negócio" }));
  const aiScopeKey = createHash("sha256").update("clinic-ai\0").update(user.id).update("\0").update(activeClinic.id).digest("hex");

  return (
  <ClinicAiConversationProvider key={aiScopeKey} scopeKey={aiScopeKey}>
  <div
    data-demo={isDemo}
    className="premium-shell min-h-screen text-neutral-950 md:pl-[260px]"
    style={{
      "--clinic-primary": primaryColor,
      "--clinic-accent": accentColor,
      "--dashboard-soft-base": "var(--dashboard-theme-soft-base, white)",
      "--clinic-soft":
        "color-mix(in srgb, var(--clinic-accent) 10%, var(--dashboard-soft-base))",
    }}
  >
    <InstallCapture />
    <DashboardThemeToggle />
      {isDemo ? <><DemoGuidedTour /><DemoConversionCta /></> : null}
      <MobileSidebarMenu items={allowedNavItems} brandName={brandName} logoUrl={logoUrl} forceDocumentNavigation={isDemo} canInstall={!isDemo} />
      {clinicOptions.length > 1 ? (
        <form action={switchActiveClinicAction} className="sticky top-[65px] z-30 flex items-center gap-2 border-b border-neutral-200 bg-white/95 px-4 py-2 shadow-[0_2px_8px_rgba(0,0,0,0.06)] backdrop-blur md:hidden">
          <select name="clinic_id" defaultValue={activeClinic.id} aria-label="Negócio ativo" className="h-10 min-w-0 flex-1 rounded-lg border border-neutral-200 bg-white px-3 text-sm font-semibold">
            {clinicOptions.map((clinic) => <option key={clinic.id} value={clinic.id}>{clinic.name}</option>)}
          </select>
          <ActionButton type="submit" className="h-10 rounded-lg bg-neutral-950 px-3 text-sm font-bold text-white">Trocar</ActionButton>
        </form>
      ) : null}

      <aside className="fixed inset-y-0 left-0 z-30 hidden w-[260px] flex-col border-r border-neutral-200 bg-white/95 px-4 py-4 shadow-sm backdrop-blur-xl md:flex">
        <div className="pointer-events-none absolute inset-y-0 right-0 w-px bg-[linear-gradient(180deg,transparent,var(--clinic-accent),transparent)] opacity-55" />
        <div className="pointer-events-none absolute left-0 top-0 h-48 w-full bg-[radial-gradient(circle_at_18%_0%,color-mix(in_srgb,var(--clinic-accent)_15%,transparent),transparent_70%)]" />
        <div className="flex items-center justify-between gap-3 md:block">
          <div className="flex items-center gap-3 md:flex md:flex-col md:text-center">
            {logoUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={logoUrl} alt={`Logo ${brandName}`} className="relative h-14 max-w-[190px] rounded-xl object-contain object-center md:h-24 md:w-full md:max-w-[210px]" />
            ) : (
              <div className="relative inline-flex h-12 w-12 items-center justify-center rounded-lg text-white shadow-[0_16px_34px_color-mix(in_srgb,var(--clinic-primary)_30%,transparent)] md:h-20 md:w-20 md:rounded-2xl" style={{ background: "linear-gradient(135deg, var(--clinic-primary), color-mix(in srgb, var(--clinic-primary) 70%, #111))" }}>
                <Sparkles className="md:h-9 md:w-9" size={22} />
              </div>
            )}
            <div className="min-w-0 md:mt-2 md:w-full">
              <p className="text-sm font-bold uppercase leading-5 tracking-[0.18em]" style={{ color: "var(--clinic-primary)" }}>{brandName}</p>
              <p className="mt-2 truncate text-xs text-neutral-500" title={user?.email}>{user?.email}</p>
              <div className="mt-3 h-1.5 w-24 rounded-full md:mx-auto md:w-28" style={{ background: "linear-gradient(90deg, var(--clinic-primary), var(--clinic-accent))" }} />
            </div>
          </div>
          <form action={signOutAction} className="md:hidden">
            <input type="hidden" name="next" value="/login-cliente" />
            <ActionButton className="rounded-lg border border-neutral-200 p-2 text-neutral-600 transition hover:border-[var(--clinic-primary)] hover:text-[var(--clinic-primary)]" type="submit" title="Sair">
              <LogOut size={18} />
            </ActionButton>
          </form>
        </div>

        {clinicOptions.length > 1 ? (
          <form action={switchActiveClinicAction} className="relative mt-4 grid gap-2">
            <label htmlFor="desktop-active-clinic" className="text-xs font-bold uppercase text-neutral-500">Negócio ativo</label>
            <select id="desktop-active-clinic" name="clinic_id" defaultValue={activeClinic.id} className="h-10 min-w-0 rounded-lg border border-neutral-200 bg-white px-3 text-sm font-semibold">
              {clinicOptions.map((clinic) => <option key={clinic.id} value={clinic.id}>{clinic.name}</option>)}
            </select>
            <ActionButton type="submit" className="h-9 rounded-lg border border-neutral-200 bg-white text-sm font-bold text-neutral-700 hover:border-[var(--clinic-primary)] hover:text-[var(--clinic-primary)]">Trocar negócio</ActionButton>
          </form>
        ) : null}

        <SidebarNav items={allowedNavItems} forceDocumentNavigation={isDemo} />

        {isDemo ? null : <InstallApp className="inline-flex w-full min-h-11 items-center gap-2 rounded-lg px-3 py-2 text-sm font-semibold text-neutral-600 transition hover:bg-white/75 hover:text-[var(--clinic-primary)]" />}
        <form action={signOutAction} className="mt-3 hidden shrink-0 border-t border-neutral-200 pt-3 md:block">
          <input type="hidden" name="next" value="/login-cliente" />
          <ActionButton className="inline-flex w-full items-center gap-2 rounded-lg px-3 py-2 text-sm font-semibold text-neutral-500 transition hover:bg-red-50 hover:text-red-700" type="submit">
            <LogOut size={17} />
            Sair
          </ActionButton>
        </form>
      </aside>
      <section className="min-w-0">
        <HolidayPopup userId={user.id} isDemo={isDemo} />
        <SystemAnnouncementPopup key={`popup:${user.id}:${activeClinic.id}:${popups.map((item) => item.id).join(",")}`} announcements={popups} />
        <SystemAnnouncementBanner key={`${user.id}:${activeClinic.id}:${notices.map((item) => item.id).join(",")}`} announcements={notices} hasClinicSwitcher={clinicOptions.length > 1} />
        {isDemo ? (
          <div className="border-b border-orange-400/25 bg-[#1c1c1c] px-5 py-3 text-sm text-orange-100 shadow-sm backdrop-blur sm:px-8 md:pr-48 lg:pl-10">
            <strong>Ambiente demonstrativo.</strong> Mexa à vontade: tudo volta ao normal na próxima visita.
          </div>
        ) : null}
        {billingState.level !== "ok" ? (
          <div className={`border-b px-5 py-3 text-sm shadow-sm backdrop-blur sm:px-8 lg:px-10 ${billingState.level === "danger" ? "border-red-200 bg-red-50/90 text-red-800" : billingState.level === "warning" ? "border-amber-200 bg-amber-50/90 text-amber-900" : "border-sky-200 bg-sky-50/90 text-sky-900"}`}>
            <strong>{billingState.title}.</strong> {billingState.message}
          </div>
        ) : null}
        {billingNotice?.kind === "lembrete" ? (
          <div className="border-b border-neutral-200 bg-white/90 px-5 py-3 text-sm text-neutral-700 shadow-sm backdrop-blur sm:px-8 lg:px-10">
            <strong>Lembrete.</strong> Sua mensalidade vence em {formatDate(billingNotice.charge.vencimento)}. Sua conta está em dia.
            {billingNotice.charge.invoice_url ? <a href={billingNotice.charge.invoice_url} target="_blank" className="ml-2 font-bold underline">Ver fatura</a> : null}
          </div>
        ) : billingNotice ? (
          <div className="border-b border-amber-200 bg-amber-50/90 px-5 py-3 text-sm text-amber-900 shadow-sm backdrop-blur sm:px-8 lg:px-10">
            {billingNotice.kind === "vencido"
              ? <><strong>Pagamento vencido.</strong> Venceu em {formatDate(billingNotice.charge.vencimento)}. Pague para não ter o acesso bloqueado.</>
              : <><strong>Falta só o pagamento.</strong> O plano é liberado assim que o pagamento for confirmado.</>}
            {billingNotice.charge.invoice_url ? <a href={billingNotice.charge.invoice_url} target="_blank" className="ml-2 font-bold underline">Abrir fatura</a> : null}
          </div>
        ) : null}
        <div className="h-1" style={{ background: "linear-gradient(90deg, var(--clinic-primary), var(--clinic-accent))" }} />
        {children}
      </section>
    </div>
  </ClinicAiConversationProvider>
  );
}
