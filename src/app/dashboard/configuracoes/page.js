import { ActionButton } from "@/components/app-shell/form-buttons";
import { Clock, CreditCard, Mail, MessageCircle, Palette, Settings, ShieldCheck, UsersRound } from "lucide-react";
import { requireClinicSection, resolveClinicPlanEntitlements } from "@/lib/auth/session";
import { clinicHasEntitlement, entitlementUpgradeMessage } from "@/lib/saas/plan-entitlements.mjs";
import { EmptyClinicState, Field, PageHeader, SubmitButton, TextArea } from "@/components/app-shell/ui";
import { connectClinicAsaasAction, connectClinicInfinitePayAction, disconnectClinicAsaasAction, disconnectClinicInfinitePayAction, removeClinicDomainAction, syncClinicDomainAction, testClinicEmailIntegrationAction, testClinicWhatsappIntegrationAction, updateClinicAccountAction, updateClinicSettingsAction, updateClinicUserAction } from "../actions";
import { ConfigTabs } from "./config-tabs";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { normalizeSchedule } from "@/lib/clinic/schedule";
import { ACCESS_SECTION_LABELS, ROLE_ACCESS } from "@/lib/auth/permissions";
import { BioEditor } from "./bio-editor";
import { ColorField } from "./color-field";
import { SiteFaqEditor } from "./site-faq-editor";
import { CopyLinkButton } from "./copy-link-button";
import { SectionOrderEditor } from "./section-order-editor";
import { BOOKING_HORIZON_OPTIONS, isProfessionalOnline, LEAD_TIME_OPTIONS, onlineBookingRules } from "@/lib/clinic/booking-rules";
import { createSitePreviewToken } from "@/lib/public-site/preview-token.mjs";
import { isDemoClinic } from "@/lib/demo/config";
import { SEGMENT_OPTIONS } from "@/lib/segments/registry";
import { getPrimaryClinicSegment } from "@/lib/segments/service";
import { simpleGoogleLinks } from "@/lib/google/simple-review-links.mjs";

export const metadata = { title: "Configurações | NexaWi Clínicas" };
export const dynamic = "force-dynamic";

const weekDays = [
  ["1", "Seg"],
  ["2", "Ter"],
  ["3", "Qua"],
  ["4", "Qui"],
  ["5", "Sex"],
  ["6", "Sab"],
  ["0", "Dom"],
];

const clinicRoles = [
  ["owner", "Owner"],
  ["admin", "Admin"],
  ["recepcao", "Recepção"],
  ["financeiro", "Financeiro"],
  ["profissional", "Profissional"],
];

function userSelectedSections(usuario) {
  const custom = usuario?.permissoes?.secoes;
  if (Array.isArray(custom) && custom.length) return custom;
  return ROLE_ACCESS[usuario?.papel] || [];
}

function Notice({ children }) {
  return <div className="mt-6 rounded-lg border border-[color-mix(in_srgb,var(--clinic-primary)_24%,#e5e5e5)] bg-[color-mix(in_srgb,var(--clinic-accent)_10%,white)] px-4 py-3 text-sm text-[var(--clinic-primary)]">{children}</div>;
}

function parseDomainNotes(value) {
  if (!value) return null;
  try {
    return JSON.parse(value);
  } catch {
    return { message: value };
  }
}

function sitePreviewHref(clinic) {
  try {
    return `/c/${clinic.slug}?previa=${createSitePreviewToken(clinic.id)}`;
  } catch {
    return "";
  }
}

function SelectOption({ label, name, defaultValue, options }) {
  return <label className="block">
    <span className="text-sm font-medium text-neutral-700">{label}</span>
    <select name={name} defaultValue={defaultValue} className="dashboard-field mt-2 h-11 w-full rounded-lg border border-neutral-200 bg-white px-3 text-sm text-neutral-900">
      {options.map(([value, text]) => <option key={value} value={value}>{text}</option>)}
    </select>
  </label>;
}

function dnsHint(domain) {
  const value = String(domain || "").toLowerCase();
  if (value.startsWith("www.")) {
    return "No DNS do cliente, crie um CNAME para www apontando para cname.vercel-dns.com.";
  }
  return "Para domínio raiz, confira na Vercel o registro solicitado. Normalmente será um A/ALIAS conforme a verificação do projeto.";
}

function DomainStatusCard({ domain, canSync, canRemove }) {
  const notes = parseDomainNotes(domain.observacoes);
  const status = domain.status || "pendente";
  const ready = ["ativo", "verificado"].includes(status);

  return (
    <div className="rounded-lg border border-neutral-200 bg-neutral-50 px-4 py-3 text-sm text-neutral-700">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <strong className="text-neutral-950">{domain.dominio}</strong>
        <span className={`rounded-full px-3 py-1 text-xs font-bold uppercase tracking-[0.14em] ${ready ? "bg-emerald-100 text-emerald-800" : status === "erro" ? "bg-red-100 text-red-800" : "bg-amber-100 text-amber-800"}`}>
          {ready ? "pronto" : status}
        </span>
      </div>
      <p className="mt-2 text-xs leading-5 text-neutral-600">
        {ready ? "Domínio pronto para abrir o site público do negócio." : notes?.message || "Aguardando verificação do domínio na Vercel."}
      </p>
      {!ready ? <ol className="mt-2 list-decimal space-y-1 rounded-md bg-white py-2 pl-8 pr-3 text-xs leading-5 text-neutral-600">
        <li>Entre no site onde o domínio foi registrado e abra a área de DNS.</li>
        <li>{dnsHint(domain.dominio)}</li>
        <li>Aguarde a atualização do DNS, que pode levar algumas horas.</li>
        <li>Volte aqui e clique em Sincronizar Vercel para verificar a conexão.</li>
      </ol> : <div className="mt-3"><CopyLinkButton href={`https://${domain.dominio}`} label="Copiar endereço" /></div>}
      {Array.isArray(notes?.verification) && notes.verification.length ? (
        <div className="mt-3 space-y-2">
          {notes.verification.map((item, index) => (
            <p key={`${domain.dominio}-${index}`} className="rounded-md bg-white px-3 py-2 text-xs leading-5 text-neutral-600">
              Verificação Vercel: <strong>{item.type || "DNS"}</strong>{" "}
              {item.domain ? <span>em <strong>{item.domain}</strong>{" "}</span> : null}
              {item.value ? <span>com valor <strong>{item.value}</strong></span> : null}
            </p>
          ))}
        </div>
      ) : null}
      {canSync || canRemove ? <div className="mt-3 flex flex-wrap gap-2">
        {canSync ? <button
          type="submit"
          name="dominio"
          value={domain.dominio}
          formAction={syncClinicDomainAction}
          formNoValidate
          className="h-9 rounded-lg border border-neutral-200 bg-white px-3 text-xs font-bold text-neutral-700 shadow-sm transition hover:border-[var(--clinic-primary)] hover:text-[var(--clinic-primary)]"
        >
          Sincronizar Vercel
        </button> : null}
        {canRemove ? <button
          type="submit"
          name="dominio"
          value={domain.dominio}
          formAction={removeClinicDomainAction}
          formNoValidate
          className="h-9 rounded-lg border border-red-200 bg-red-50 px-3 text-xs font-bold text-red-700 shadow-sm transition hover:bg-red-100"
        >
          Remover vínculo
        </button> : null}
      </div> : null}
    </div>
  );
}

export default async function ConfiguracoesPage({ searchParams }) {
  const params = await searchParams;
  const context = await requireClinicSection("configuracoes");
  const entitlementClinic = await resolveClinicPlanEntitlements(context);
  const canManageDomain = clinicHasEntitlement(entitlementClinic, "dominio_personalizado");
  const initialClinic = context.activeClinic;

  if (!initialClinic) {
    return <main className="px-5 py-8 sm:px-8 lg:px-10"><EmptyClinicState /></main>;
  }

  const { data: freshClinic } = await supabaseAdmin
    .from("clinicas")
    .select("id, nome, slug, documento, telefone, email, endereco, cidade, estado, metadata")
    .eq("id", initialClinic.id)
    .maybeSingle();

  const activeClinic = freshClinic || initialClinic;
  const membership = context.memberships?.find((item) => item.clinica_id === activeClinic.id) || null;
  const meta = activeClinic.metadata || {};
  const primarySegment = await getPrimaryClinicSegment(activeClinic.id, supabaseAdmin);
  const site = meta.site_publico || {};
  const googleLinks = simpleGoogleLinks(site);
  const schedule = normalizeSchedule(meta.horario_funcionamento || {});
  const inactiveDates = [...(schedule.datas_inativas || []), ...Array.from({ length: 5 }, () => ({ data: "", motivo: "" }))].slice(0, 12);
  const bookingRules = onlineBookingRules(meta);
  const previewHref = sitePreviewHref(activeClinic);
  const { data: siteProfessionals } = await supabaseAdmin
    .from("profissionais")
    .select("id, nome, especialidade")
    .eq("clinica_id", activeClinic.id)
    .eq("ativo", true)
    .order("nome", { ascending: true });
  const { data: domains = [] } = await supabaseAdmin
    .from("clinica_dominios")
    .select("dominio, status, observacoes")
    .eq("clinica_id", activeClinic.id)
    .order("created_at", { ascending: false });
  const { data: integration } = await supabaseAdmin
    .from("clinica_integracoes")
    .select("pagamento_gateway, asaas_ativo, asaas_ambiente, asaas_base_url, asaas_configuracao_publica, asaas_segredos_criptografados, asaas_api_key, asaas_webhook_url, infinitepay_ativo, infinitepay_handle, infinitepay_configuracao_publica, email_ativo, email_destino, email_remetente, whatsapp_ativo, whatsapp_provider, whatsapp_numero_destino, whatsapp_webhook_url, whatsapp_token")
    .eq("clinica_id", activeClinic.id)
    .maybeSingle();
  const asaasConfig = integration?.asaas_configuracao_publica || {};
  const asaasConnected = Boolean(integration?.asaas_ativo && (integration?.asaas_segredos_criptografados || integration?.asaas_api_key));
  const infinitePayConnected = Boolean(integration?.infinitepay_ativo && integration?.infinitepay_handle);
  const paymentGateway = integration?.pagamento_gateway || (asaasConnected ? "asaas" : infinitePayConnected ? "infinitepay" : "");
  const transactionalSender = process.env.RESEND_FROM_EMAIL || "Não configurado na Vercel";
  const { data: usuarios = [] } = await supabaseAdmin
    .from("usuarios_clinica")
    .select("id, nome, email, papel, ativo, permissoes, accepted_at, created_at")
    .eq("clinica_id", activeClinic.id)
    .order("created_at", { ascending: true });

  return (
    <main className="min-w-0 w-full px-4 py-8 sm:px-6 lg:px-8">
  <section className="w-full min-w-0 max-w-[1480px] mx-auto">
        <PageHeader eyebrow="Negócio" title="Configurações do negócio" description="Ajuste dados comerciais, identidade visual, expediente, política de cancelamento e WhatsApp padrão." />

        {params?.ok === "configuracoes" ? <Notice>Configurações atualizadas com sucesso.</Notice> : null}
        {params?.ok === "email" ? <Notice>E-mail de teste enviado para o negócio.</Notice> : null}
        {params?.ok === "whatsapp" ? <Notice>Mensagem de teste enviada pelo WhatsApp.</Notice> : null}
        {params?.ok === "infinitepay" ? <Notice>InfinitePay conectada e definida como gateway principal do negócio.</Notice> : null}
        {params?.ok === "infinitepay_desconectado" ? <Notice>InfinitePay desconectada deste negócio.</Notice> : null}
        {params?.ok === "asaas" ? <Notice>Conta Asaas validada e conectada com segurança.</Notice> : null}
        {params?.ok === "asaas_desconectado" ? <Notice>Conta Asaas desconectada deste negócio.</Notice> : null}
        {params?.ok === "conta" ? <Notice>Dados de acesso atualizados com sucesso.</Notice> : null}
        {params?.erro ? <div className="mt-6 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">{params?.mensagem || "Não foi possível atualizar as configurações."}</div> : null}

        <form action={updateClinicSettingsAction} className="mt-8 space-y-6">
          <ConfigTabs>
          <section className="rounded-lg border border-neutral-200 bg-white p-5 shadow-sm">
            <div className="flex items-center gap-2"><Settings size={20} className="text-[var(--clinic-primary)]" /><h2 className="text-lg font-semibold">Dados do negócio</h2></div>
            <div className="mt-5 grid gap-4 md:grid-cols-2">
              <Field label="Nome do negócio" name="nome" defaultValue={activeClinic.nome || ""} required />
              <Field label="CNPJ/CPF" name="documento" defaultValue={activeClinic.documento || ""} />
              <Field label="Telefone" name="telefone" defaultValue={activeClinic.telefone || ""} />
              <Field label="E-mail" name="email" type="email" defaultValue={activeClinic.email || ""} />
              <Field label="Endereço" name="endereco" defaultValue={activeClinic.endereco || ""} />
              <div className="grid gap-4 sm:grid-cols-[1fr_120px]">
                <Field label="Cidade" name="cidade" defaultValue={activeClinic.cidade || ""} />
                <Field label="UF" name="estado" defaultValue={activeClinic.estado || ""} />
              </div>
              <label className="block md:col-span-2">
                <span className="text-sm font-medium text-neutral-700">Área principal de atuação</span>
                <select name="segmento_principal" defaultValue={primarySegment.slug} className="mt-2 h-11 w-full rounded-lg border border-neutral-200 bg-white px-3 text-sm outline-none transition focus:border-[var(--clinic-primary)] focus:ring-2 focus:ring-[color-mix(in_srgb,var(--clinic-primary)_18%,transparent)]">
                  {SEGMENT_OPTIONS.map((item) => <option key={item.slug} value={item.slug}>{item.name}</option>)}
                </select>
                <span className="mt-2 block text-xs leading-5 text-neutral-500">Define os nomes usados no sistema, como {primarySegment.labels.clientes}, {primarySegment.labels.procedimentos} e {primarySegment.labels.profissionais}.</span>
              </label>
            </div>
            <div className="mt-6 rounded-lg border border-[color-mix(in_srgb,var(--clinic-primary)_20%,#e5e5e5)] bg-[color-mix(in_srgb,var(--clinic-accent)_7%,white)] p-4">
              <h3 className="text-base font-black tracking-tight text-neutral-950">Dados de acesso do usuário logado</h3>
              <p className="mt-2 text-sm leading-6 text-neutral-600">Altere o nome, e-mail de login ou senha da sua própria conta. Estes dados ficam salvos no Supabase Auth e no vínculo de usuários do negócio.</p>
              <div className="mt-4 grid gap-4 md:grid-cols-2">
                <Field label="Nome do usuário" name="usuario_nome" defaultValue={membership?.nome || context.user?.user_metadata?.nome || ""} />
                <Field label="E-mail de login" name="usuario_email" type="email" defaultValue={context.user?.email || membership?.email || ""} />
                <Field label="Nova senha" name="usuario_senha" type="password" placeholder="Preencha apenas se quiser trocar" />
                <Field label="Confirmar nova senha" name="usuario_senha_confirmacao" type="password" placeholder="Repita a nova senha" />
              </div>
              <div className="mt-4 flex justify-end">
                <ActionButton
                  type="submit"
                  formAction={updateClinicAccountAction}
                  className="h-10 rounded-lg border border-[color-mix(in_srgb,var(--clinic-primary)_24%,#d4d4d4)] bg-white px-4 text-sm font-bold text-[var(--clinic-primary)] shadow-sm transition hover:bg-[color-mix(in_srgb,var(--clinic-accent)_8%,white)]"
                >
                  Atualizar dados de acesso
                </ActionButton>
              </div>
            </div>
          </section>

          <section className="rounded-lg border border-neutral-200 bg-white p-5 shadow-sm">
            <div className="flex items-center gap-2"><Palette size={20} className="text-[var(--clinic-primary)]" /><h2 className="text-lg font-semibold">Identidade visual</h2></div>
            <div className="mt-5 grid gap-6 lg:grid-cols-[1fr_360px]">
              <div className="grid gap-4 md:grid-cols-2">
                <Field label="Nome da marca" name="brand_name" defaultValue={meta.brand_name || activeClinic.nome || ""} />
                <label className="block">
                  <span className="text-sm font-medium text-neutral-700">Logo do negócio</span>
                  <input name="logo_file" type="file" accept="image/jpeg,image/png,image/webp,image/svg+xml" className="mt-2 block w-full rounded-lg border border-neutral-200 bg-white px-3 py-2 text-sm file:mr-4 file:rounded-md file:border-0 file:bg-[var(--clinic-primary)] file:px-3 file:py-2 file:text-sm file:font-semibold file:text-white focus:border-[var(--clinic-primary)] focus:outline-none focus:ring-2 focus:ring-[color-mix(in_srgb,var(--clinic-primary)_18%,transparent)]" />
                  <span className="mt-2 block text-xs leading-5 text-neutral-500">PNG, JPG, WEBP ou SVG. Limite de 30 MB. Ao enviar, a logo atual será substituída.</span>
                </label>
                <ColorField label="Cor principal" name="primary_color" defaultValue={meta.primary_color || "#047857"} />
                <ColorField label="Cor de destaque" name="accent_color" defaultValue={meta.accent_color || "#10b981"} />
              </div>
              <div className="overflow-hidden rounded-lg border border-neutral-200 bg-white shadow-sm">
                <div className="h-2" style={{ background: "linear-gradient(90deg, var(--clinic-primary), var(--clinic-accent))" }} />
                <div className="p-4" style={{ background: "linear-gradient(135deg, color-mix(in srgb, var(--clinic-accent) 12%, white), white)" }}>
                  <div className="flex items-center gap-3">
                    {meta.logo_url ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={meta.logo_url} alt={`Logo ${activeClinic.nome}`} className="h-11 w-11 rounded-lg object-cover" />
                    ) : <div className="flex h-11 w-11 items-center justify-center rounded-lg text-white" style={{ background: "var(--clinic-primary)" }}><Palette size={19} /></div>}
                    <div>
                      <p className="text-xs font-bold uppercase tracking-[0.2em]" style={{ color: "var(--clinic-primary)" }}>{meta.brand_name || activeClinic.nome}</p>
                      <p className="mt-1 text-sm font-semibold text-neutral-950">Exemplo do dashboard</p>
                    </div>
                  </div>
                  {meta.logo_storage_path ? <p className="mt-3 truncate rounded-md bg-white/70 px-3 py-2 text-xs text-neutral-500">Logo armazenada: {meta.logo_storage_path}</p> : null}
                  <div className="mt-5 grid grid-cols-2 gap-3">
                    <div className="rounded-lg bg-white p-3 shadow-sm"><p className="text-xs text-neutral-500">{primarySegment.labels.clientes}</p><strong className="mt-1 block text-xl">128</strong></div>
                    <div className="rounded-lg p-3 text-white shadow-sm" style={{ background: "var(--clinic-primary)" }}><p className="text-xs text-white/75">Hoje</p><strong className="mt-1 block text-xl">R$ 890</strong></div>
                  </div>
                </div>
              </div>
            </div>
          </section>

          <section className="rounded-lg border border-neutral-200 bg-white p-5 shadow-sm">
            <div className="flex items-center gap-2"><Settings size={20} className="text-[var(--clinic-primary)]" /><h2 className="text-lg font-semibold">Site público de vendas e agendamento</h2></div>
            <div className="mt-5 rounded-lg border border-neutral-200 bg-neutral-50 px-4 py-3 text-sm text-neutral-600">
              Link público atual: <a href={`/c/${activeClinic.slug}`} target="_blank" className="font-bold text-[var(--clinic-primary)] underline">/c/{activeClinic.slug}</a>
              <div className="mt-3 flex flex-wrap items-center gap-2">
                <CopyLinkButton href={`/c/${activeClinic.slug}`} />
                {previewHref ? <a href={previewHref} target="_blank" className="inline-flex h-9 items-center rounded-lg border border-neutral-200 bg-white px-3 text-xs font-bold text-neutral-700 shadow-sm transition hover:border-[var(--clinic-primary)] hover:text-[var(--clinic-primary)]">Pré-visualizar site</a> : null}
              </div>
              <p className="mt-2 text-xs leading-5 text-neutral-500">Para revisar antes de publicar, desmarque Publicar site, salve e abra a pré-visualização. Só quem tem o link da prévia vê a página, por 24 horas.</p>
            </div>
            <div className="mt-5 grid gap-4 lg:grid-cols-2">
              <label className="flex items-center gap-2 rounded-lg border border-neutral-200 px-3 py-2 text-sm font-semibold text-neutral-700">
                <input type="checkbox" name="site_publicado" defaultChecked={site.publicado !== false} />
                Publicar site e agendamento online
              </label>
              {canManageDomain ? <Field label="Domínio próprio desejado" name="site_dominio" placeholder="www.suaclinica.com.br" defaultValue={domains[0]?.dominio || ""} /> : (
                <label className="block text-sm font-medium text-neutral-700">Domínio próprio desejado
                  <input name="site_dominio" readOnly defaultValue={domains[0]?.dominio || ""} className="mt-2 h-11 w-full rounded-lg border border-neutral-200 bg-neutral-50 px-3 text-sm text-neutral-600" />
                  <span className="mt-2 block text-xs text-amber-800">{entitlementUpgradeMessage("dominio_personalizado")} <a href="/dashboard/assinatura?recurso=dominio_personalizado" className="font-semibold underline">Ver planos</a></span>
                </label>
              )}
              <Field label="Texto pequeno acima do título" name="site_eyebrow" defaultValue={site.eyebrow || ""} placeholder="Estética premium e atendimento personalizado" />
              <Field label="Título principal" name="site_titulo_hero" defaultValue={site.titulo_hero || ""} placeholder="Realce sua beleza com naturalidade" />
              <div className="lg:col-span-2">
                <TextArea label="Subtítulo da página" name="site_subtitulo_hero" defaultValue={site.subtitulo_hero || ""} placeholder="Apresente o negócio, diferenciais e convite para agendamento." />
              </div>
              <Field label="Nome da profissional em destaque" name="site_nome_profissional" defaultValue={site.nome_profissional || ""} />
              <Field label="Credencial 1" name="site_credencial_1" defaultValue={site.credencial_1 || ""} placeholder="Protocolos personalizados" />
              <Field label="Credencial 2" name="site_credencial_2" defaultValue={site.credencial_2 || ""} placeholder="Ambiente reservado" />
              <Field label="Credencial 3" name="site_credencial_3" defaultValue={site.credencial_3 || ""} placeholder="Acompanhamento pos-procedimento" />
              <label className="block">
                <span className="text-sm font-medium text-neutral-700">Foto principal do site (desktop)</span>
                <input name="site_hero_image_file" type="file" accept="image/jpeg,image/png,image/webp,image/svg+xml" className="mt-2 block w-full rounded-lg border border-neutral-200 bg-white px-3 py-2 text-sm file:mr-4 file:rounded-md file:border-0 file:bg-[var(--clinic-primary)] file:px-3 file:py-2 file:text-sm file:font-semibold file:text-white" />
                <span className="mt-2 block text-xs leading-5 text-neutral-500">Hero/capa para computador. Recomendado: 1920x1200 px ou maior, horizontal. Limite 50 MB.</span>
                {site.hero_image_url ? <span className="mt-2 block text-xs font-semibold text-[var(--clinic-primary)]">Imagem salva.</span> : null}
              </label>
              <label className="block">
                <span className="text-sm font-medium text-neutral-700">Foto principal do site (mobile)</span>
                <input name="site_hero_mobile_image_file" type="file" accept="image/jpeg,image/png,image/webp,image/svg+xml" className="mt-2 block w-full rounded-lg border border-neutral-200 bg-white px-3 py-2 text-sm file:mr-4 file:rounded-md file:border-0 file:bg-[var(--clinic-primary)] file:px-3 file:py-2 file:text-sm file:font-semibold file:text-white" />
                <span className="mt-2 block text-xs leading-5 text-neutral-500">Hero/capa para celular. Recomendado: 1080x1600 px ou 1080x1920 px, vertical. Limite 50 MB.</span>
                {site.hero_mobile_image_url ? <span className="mt-2 block text-xs font-semibold text-[var(--clinic-primary)]">Imagem mobile salva.</span> : null}
              </label>
              <label className="block">
                <span className="text-sm font-medium text-neutral-700">Foto da profissional</span>
                <input name="site_profissional_image_file" type="file" accept="image/jpeg,image/png,image/webp,image/svg+xml" className="mt-2 block w-full rounded-lg border border-neutral-200 bg-white px-3 py-2 text-sm file:mr-4 file:rounded-md file:border-0 file:bg-[var(--clinic-primary)] file:px-3 file:py-2 file:text-sm file:font-semibold file:text-white" />
                <span className="mt-2 block text-xs leading-5 text-neutral-500">Sobre/profissional. Recomendado: 1200x1500 px, vertical. Limite 50 MB.</span>
                {site.profissional_image_url ? <span className="mt-2 block text-xs font-semibold text-[var(--clinic-primary)]">Imagem salva.</span> : null}
              </label>
              <label className="block">
                <span className="text-sm font-medium text-neutral-700">Foto do espaço 1</span>
                <input name="site_clinica_foto_1_file" type="file" accept="image/jpeg,image/png,image/webp,image/svg+xml" className="mt-2 block w-full rounded-lg border border-neutral-200 bg-white px-3 py-2 text-sm file:mr-4 file:rounded-md file:border-0 file:bg-[var(--clinic-primary)] file:px-3 file:py-2 file:text-sm file:font-semibold file:text-white" />
                <span className="mt-2 block text-xs leading-5 text-neutral-500">Galeria principal. Recomendado: 1600x1000 px, horizontal. Limite 50 MB.</span>
                {site.clinica_foto_1 ? <span className="mt-2 block text-xs font-semibold text-[var(--clinic-primary)]">Imagem salva.</span> : null}
              </label>
              <label className="block">
                <span className="text-sm font-medium text-neutral-700">Foto do espaço 2</span>
                <input name="site_clinica_foto_2_file" type="file" accept="image/jpeg,image/png,image/webp,image/svg+xml" className="mt-2 block w-full rounded-lg border border-neutral-200 bg-white px-3 py-2 text-sm file:mr-4 file:rounded-md file:border-0 file:bg-[var(--clinic-primary)] file:px-3 file:py-2 file:text-sm file:font-semibold file:text-white" />
                <span className="mt-2 block text-xs leading-5 text-neutral-500">Galeria lateral. Recomendado: 1200x800 px. Limite 50 MB.</span>
                {site.clinica_foto_2 ? <span className="mt-2 block text-xs font-semibold text-[var(--clinic-primary)]">Imagem salva.</span> : null}
              </label>
              <label className="block">
                <span className="text-sm font-medium text-neutral-700">Foto do espaço 3</span>
                <input name="site_clinica_foto_3_file" type="file" accept="image/jpeg,image/png,image/webp,image/svg+xml" className="mt-2 block w-full rounded-lg border border-neutral-200 bg-white px-3 py-2 text-sm file:mr-4 file:rounded-md file:border-0 file:bg-[var(--clinic-primary)] file:px-3 file:py-2 file:text-sm file:font-semibold file:text-white" />
                <span className="mt-2 block text-xs leading-5 text-neutral-500">Detalhe/ambiente. Recomendado: 1200x800 px. Limite 50 MB.</span>
                {site.clinica_foto_3 ? <span className="mt-2 block text-xs font-semibold text-[var(--clinic-primary)]">Imagem salva.</span> : null}
              </label>
              <label className="block">
                <span className="text-sm font-medium text-neutral-700">Favicon do site</span>
                <input name="site_favicon_file" type="file" accept="image/png,image/svg+xml,image/x-icon,image/vnd.microsoft.icon,image/webp" className="mt-2 block w-full rounded-lg border border-neutral-200 bg-white px-3 py-2 text-sm file:mr-4 file:rounded-md file:border-0 file:bg-[var(--clinic-primary)] file:px-3 file:py-2 file:text-sm file:font-semibold file:text-white" />
                <span className="mt-2 block text-xs leading-5 text-neutral-500">Ícone do navegador. Recomendado: 512x512 px em PNG, SVG ou ICO. Limite 50 MB.</span>
                {site.favicon_url ? <span className="mt-2 block text-xs font-semibold text-[var(--clinic-primary)]">Favicon salvo.</span> : null}
              </label>
              <Field label="Instagram URL" name="site_instagram_url" defaultValue={site.instagram_url || ""} placeholder="https://instagram.com/..." />
              <Field label="Google Maps URL" name="site_google_maps_url" defaultValue={site.google_maps_url || ""} placeholder="https://maps.google.com/..." />
              <div className="lg:col-span-2">
                <BioEditor label="Bio/apresentação da profissional" name="site_bio_profissional" defaultValue={site.bio_profissional || ""} placeholder="Conte a história, especialidade, abordagem e autoridade da profissional." />
              </div>
            </div>
            <div className="mt-6 border-[color-mix(in_srgb,var(--clinic-primary)_20%,#e5e5e5)] max-sm:border-t max-sm:pt-5 sm:rounded-xl sm:border sm:bg-white sm:p-5">
              <label className="inline-flex items-center gap-2 text-sm font-bold text-neutral-800">
                <input type="checkbox" name="site_faq_ativo" defaultChecked={site.faq_ativo !== false} />
                Exibir perguntas frequentes no site
              </label>
              <div className="mt-4 grid gap-4 lg:grid-cols-2">
                <Field label="Título do FAQ" name="site_faq_titulo" defaultValue={site.faq_titulo || ""} placeholder="Dúvidas frequentes" />
                <Field label="Subtítulo do FAQ" name="site_faq_subtitulo" defaultValue={site.faq_subtitulo || ""} placeholder="Encontre respostas para as perguntas mais comuns." />
              </div>
              <SiteFaqEditor defaultItems={site.faq_items || []} />
            </div>
            <div className="mt-6 rounded-xl border border-neutral-200 bg-neutral-50 p-4 sm:p-5">
              <h3 className="text-base font-black text-neutral-950">Agendamento online</h3>
              <p className="mt-1 text-sm leading-6 text-neutral-600">Defina com quanta antecedência o paciente pode marcar e até quando a agenda fica aberta.</p>
              <div className="mt-4 grid gap-4 lg:grid-cols-2">
                <SelectOption label="Antecedência mínima" name="agenda_antecedencia_horas" defaultValue={String(bookingRules.antecedencia_horas ?? "")} options={LEAD_TIME_OPTIONS} />
                <SelectOption label="Agenda aberta para" name="agenda_limite_dias" defaultValue={String(bookingRules.limite_dias ?? "")} options={BOOKING_HORIZON_OPTIONS} />
              </div>
            </div>
            <div className="mt-6 rounded-xl border border-neutral-200 bg-neutral-50 p-4 sm:p-5">
              <h3 className="text-base font-black text-neutral-950">Profissionais no site</h3>
              <p className="mt-1 text-sm leading-6 text-neutral-600">Quem estiver desmarcado não aparece no site nem recebe agendamentos online. A Agenda interna não muda.</p>
              <label className="mt-4 inline-flex items-center gap-2 text-sm font-bold text-neutral-800">
                <input type="checkbox" name="site_equipe_ativa" defaultChecked={site.equipe_ativa ?? isDemoClinic(activeClinic)} /> Exibir a seção Equipe
              </label>
              <div className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                {(siteProfessionals || []).map((item) => <label key={item.id} className="flex items-center gap-2 rounded-lg border border-neutral-200 bg-white px-3 py-2 text-sm text-neutral-700">
                  <input type="hidden" name="site_profissional_lista" value={item.id} />
                  <input type="checkbox" name="site_profissional_visivel" value={item.id} defaultChecked={isProfessionalOnline(meta, item.id)} />
                  <span><strong className="block text-neutral-900">{item.nome}</strong><span className="text-xs text-neutral-500">{item.especialidade || "Sem especialidade"}</span></span>
                </label>)}
                {!siteProfessionals?.length ? <p className="text-sm text-neutral-500">Nenhum profissional ativo cadastrado.</p> : null}
              </div>
            </div>
            <details className="mt-6 rounded-xl border border-neutral-200 bg-neutral-50 p-4 sm:p-5">
              <summary className="cursor-pointer text-base font-black text-neutral-950">Ordem das seções da página</summary>
              <p className="mt-2 text-sm leading-6 text-neutral-600">A capa fica sempre no topo e o rodapé no fim. Seções desligadas ou sem conteúdo não aparecem.</p>
              <div className="mt-4"><SectionOrderEditor defaultOrder={site.secoes_ordem} /></div>
            </details>
            {domains.length ? (
              <div className="mt-5 grid gap-2">
                {domains.map((domain) => (
                  <DomainStatusCard key={domain.dominio} domain={domain} canSync={canManageDomain} canRemove={["owner", "admin"].includes(membership?.papel)} />
                ))}
              </div>
            ) : null}
          </section>

          <section className="rounded-lg border border-neutral-200 bg-white p-5 shadow-sm">
            <div className="flex items-center gap-2"><Mail size={20} className="text-[var(--clinic-primary)]" /><h2 className="text-lg font-semibold">Depoimentos do site</h2></div>
            <p className="mt-2 text-sm text-neutral-600">Os depoimentos cadastrados pelo negócio continuam disponíveis mesmo sem avaliações do Google.</p>
            <div className="mt-5 border-t border-neutral-200 pt-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="text-sm font-bold text-neutral-950">Avaliações do Google</h3>
                  <p className="mt-1 text-sm text-neutral-600">Adicione os links públicos do seu negócio no Google para facilitar avaliações e permitir que seus pacientes consultem sua reputação.</p>
                </div>
                {googleLinks.writeUrl || googleLinks.viewUrl ? <span className="text-sm font-semibold text-emerald-700">Links do Google configurados</span> : null}
              </div>
              <div className="mt-4 grid gap-4 lg:grid-cols-2">
                <div>
                  <Field label="Link para avaliar seu negócio" name="site_google_review_write_url" type="url" defaultValue={site.google_review_write_url || ""} placeholder="https://..." />
                  <p className="mt-1 text-xs text-neutral-500">Use o link &quot;Pedir avaliações&quot; do seu Perfil da Empresa no Google.</p>
                </div>
                <div>
                  <Field label="Link das avaliações do negócio" name="site_google_reviews_view_url" type="url" defaultValue={site.google_reviews_view_url || ""} placeholder="https://maps.google.com/..." />
                  <p className="mt-1 text-xs text-neutral-500">Use o link público da sua empresa no Google Maps.</p>
                </div>
              </div>
            </div>
            <div className="mt-5 grid gap-5">
              {[1, 2, 3, 4].map((index) => {
                const depoimento = site.depoimentos?.[index - 1] || {};
                return (
                  <div key={index} className="rounded-lg border border-neutral-200 bg-neutral-50 p-4">
                    <p className="text-xs font-black uppercase tracking-[0.18em] text-[var(--clinic-primary)]">Depoimento {index}</p>
                    <div className="mt-4 grid gap-4 lg:grid-cols-2">
                      <Field label="Nome" name={`depoimento_${index}_nome`} defaultValue={depoimento.nome || ""} placeholder="Mariana S." />
                      <Field label="Procedimento" name={`depoimento_${index}_procedimento`} defaultValue={depoimento.procedimento || ""} placeholder="Tratamento facial" />
                      <div className="lg:col-span-2">
                        <TextArea label="Texto do depoimento" name={`depoimento_${index}_texto`} defaultValue={depoimento.texto || ""} placeholder="Escreva uma avaliação curta, natural e confiável." />
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          <section className="rounded-lg border border-neutral-200 bg-white p-5 shadow-sm">
            <div className="flex items-center gap-2"><Settings size={20} className="text-[var(--clinic-primary)]" /><h2 className="text-lg font-semibold">Campanha em destaque e vídeo</h2></div>
            <p className="mt-2 text-sm leading-6 text-neutral-600">Use esta área para destacar uma oferta, produto, serviço ou vídeo institucional no site público.</p>
            <div className="mt-5 grid gap-5">
              <div className="rounded-lg border border-neutral-200 bg-neutral-50 p-4">
                <label className="inline-flex items-center gap-2 text-sm font-bold text-neutral-800"><input type="checkbox" name="site_campanha_ativa" defaultChecked={Boolean(site.campanha_ativa)} />Mostrar campanha em destaque no site</label>
                <div className="mt-4 grid gap-4 lg:grid-cols-2">
                  <Field label="Título da campanha" name="site_campanha_titulo" defaultValue={site.campanha_titulo || ""} placeholder="Protocolo premium em destaque" />
                  <Field label="Subtítulo da campanha" name="site_campanha_subtitulo" defaultValue={site.campanha_subtitulo || ""} placeholder="Oferta, lançamento ou protocolo principal" />
                  <div className="lg:col-span-2"><TextArea label="Texto da campanha" name="site_campanha_texto" defaultValue={site.campanha_texto || ""} placeholder="Explique o produto ou serviço que o negócio quer vender mais." /></div>
                  <Field label="Texto do botão" name="site_campanha_cta_label" defaultValue={site.campanha_cta_label || ""} placeholder="Quero saber mais" />
                  <Field label="Link do botão" name="site_campanha_cta_url" defaultValue={site.campanha_cta_url || ""} placeholder="#agendar ou https://..." />
                  <Field label="URL de vídeo ou mídia" name="site_campanha_media_url" defaultValue={site.campanha_media_url || ""} placeholder="YouTube, Vimeo, Instagram ou arquivo externo" />
                  <label className="block"><span className="text-sm font-medium text-neutral-700">Imagem da campanha</span><input name="site_campaign_image_file" type="file" accept="image/jpeg,image/png,image/webp,image/svg+xml" className="mt-2 block w-full rounded-lg border border-neutral-200 bg-white px-3 py-2 text-sm file:mr-4 file:rounded-md file:border-0 file:bg-[var(--clinic-primary)] file:px-3 file:py-2 file:text-sm file:font-semibold file:text-white" /><span className="mt-2 block text-xs leading-5 text-neutral-500">Opcional. Recomendado: 1600x1000 px. Limite 50 MB.</span>{site.campanha_image_url ? <span className="mt-2 block text-xs font-semibold text-[var(--clinic-primary)]">Imagem salva.</span> : null}</label>
                </div>
              </div>
              <div className="rounded-lg border border-neutral-200 bg-neutral-50 p-4">
                <label className="inline-flex items-center gap-2 text-sm font-bold text-neutral-800"><input type="checkbox" name="site_video_ativo" defaultChecked={Boolean(site.video_ativo)} />Mostrar seção de vídeo institucional</label>
                <div className="mt-4 grid gap-4 lg:grid-cols-2">
                  <Field label="Título do vídeo" name="site_video_titulo" defaultValue={site.video_titulo || ""} placeholder="Conheça o nosso espaço por dentro" />
                  <Field label="Subtítulo do vídeo" name="site_video_subtitulo" defaultValue={site.video_subtitulo || ""} placeholder="Uma mensagem da profissional para novos pacientes" />
                  <Field label="URL do vídeo" name="site_video_url" defaultValue={site.video_url || ""} placeholder="https://www.youtube.com/embed/..." />
                  <Field label="Texto do CTA" name="site_video_cta_label" defaultValue={site.video_cta_label || ""} placeholder="Agendar avaliação" />
                  <Field label="Link do CTA" name="site_video_cta_url" defaultValue={site.video_cta_url || ""} placeholder="#agendar" />
                </div>
              </div>
            </div>
          </section>

          <section className="rounded-lg border border-neutral-200 bg-white p-5 shadow-sm">
            <div className="flex items-center gap-2"><Clock size={20} className="text-[var(--clinic-primary)]" /><h2 className="text-lg font-semibold">Horário de funcionamento</h2></div>
            <p className="mt-2 text-sm leading-6 text-neutral-600">Configure cada dia separadamente. Use o segundo período apenas quando o negócio realmente fechar no meio do dia.</p>
            <div className="mt-5 grid gap-3">
              {weekDays.map(([value, label]) => {
                const day = schedule.dias_config?.[value] || { ativo: false, periodos: [] };
                const first = day.periodos?.[0] || {};
                const second = day.periodos?.[1] || {};
                return (
                  <div key={value} className="grid gap-3 rounded-lg border border-neutral-200 bg-neutral-50 p-3 lg:grid-cols-[120px_1fr_1fr] lg:items-center">
                    <label className="inline-flex items-center gap-2 text-sm font-bold text-neutral-800">
                      <input type="checkbox" name={`exp_${value}_ativo`} defaultChecked={Boolean(day.ativo)} />
                      {label}
                    </label>
                    <div className="grid gap-3 sm:grid-cols-2">
                      <Field label="Abre" name={`exp_${value}_inicio_1`} type="time" defaultValue={first.inicio || ""} />
                      <Field label="Fecha" name={`exp_${value}_fim_1`} type="time" defaultValue={first.fim || ""} />
                    </div>
                    <div className="grid gap-3 sm:grid-cols-2">
                      <Field label="Reabre opcional" name={`exp_${value}_inicio_2`} type="time" defaultValue={second.inicio || ""} />
                      <Field label="Fecha opcional" name={`exp_${value}_fim_2`} type="time" defaultValue={second.fim || ""} />
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="mt-6 rounded-lg border border-[color-mix(in_srgb,var(--clinic-primary)_18%,#e5e5e5)] bg-neutral-50 p-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h3 className="text-base font-black text-neutral-950">Datas sem atendimento</h3>
                  <p className="mt-1 text-sm leading-6 text-neutral-600">Bloqueie feriados, folgas, eventos ou qualquer data em que o negócio não atenderá. Para remover uma data, apague o campo e salve.</p>
                </div>
                <span className="rounded-full bg-white px-3 py-1 text-xs font-bold text-neutral-500 shadow-sm">Até 12 datas</span>
              </div>
              <div className="mt-4 grid gap-3">
                {inactiveDates.map((item, index) => (
                  <div key={`inactive-date-${index}`} className="grid gap-3 rounded-lg border border-neutral-200 bg-white p-3 md:grid-cols-[180px_1fr]">
                    <Field label="Data inativa" name={`inactive_date_${index}`} type="date" defaultValue={item.data || ""} />
                    <Field label="Motivo opcional" name={`inactive_reason_${index}`} defaultValue={item.motivo || ""} placeholder="Ex.: feriado, congresso, manutenção ou folga da equipe" />
                  </div>
                ))}
              </div>
            </div>
          </section>

          <section className="rounded-lg border border-neutral-200 bg-white p-5 shadow-sm">
            <div className="flex items-center gap-2"><MessageCircle size={20} className="text-[var(--clinic-primary)]" /><h2 className="text-lg font-semibold">Políticas e WhatsApp</h2></div>
            <div className="mt-5 grid gap-4 lg:grid-cols-2">
              <TextArea label="Política de cancelamento" name="politica_cancelamento" defaultValue={meta.politica_cancelamento || ""} placeholder="Ex.: Cancelamentos com menos de 24h podem ser cobrados." />
              <TextArea label="Mensagem padrão de WhatsApp" name="whatsapp_mensagem_padrao" defaultValue={meta.whatsapp_mensagem_padrao || ""} placeholder="Olá, {cliente}. Passando para confirmar seu horário em {data}." />
            </div>
          </section>

          <section className="rounded-lg border border-neutral-200 bg-white p-5 shadow-sm">
            <div className="flex items-center gap-2"><CreditCard size={20} className="text-[var(--clinic-primary)]" /><h2 className="text-lg font-semibold">Integrações do negócio</h2></div>
            <p className="mt-2 text-sm text-neutral-600">Estas credenciais pertencem somente a este negócio. Deixe campos sensíveis em branco para manter o valor já salvo.</p>
            <div className="mt-5 grid gap-5">
              <div className="grid gap-4 lg:grid-cols-2">
                <div className={`rounded-lg border p-4 ${paymentGateway === "infinitepay" ? "border-[var(--clinic-primary)] bg-[color-mix(in_srgb,var(--clinic-accent)_8%,white)]" : "border-neutral-200 bg-white"}`}>
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <strong className="text-neutral-950">InfinitePay</strong>
                      <p className="mt-2 text-sm leading-6 text-neutral-600">Configuração simples com a InfiniteTag. O cliente final paga por Pix ou cartão no checkout hospedado pela InfinitePay.</p>
                    </div>
                    {paymentGateway === "infinitepay" ? <span className="rounded-full bg-[var(--clinic-primary)] px-3 py-1 text-[10px] font-black uppercase tracking-[0.14em] text-white">Principal</span> : null}
                  </div>
                  <p className="mt-3 text-xs leading-5 text-neutral-500">Boa escolha para negócios que já recebem pela InfinitePay e querem ativação rápida.</p>
                </div>
                <div className={`rounded-lg border p-4 ${paymentGateway === "asaas" ? "border-[var(--clinic-primary)] bg-[color-mix(in_srgb,var(--clinic-accent)_8%,white)]" : "border-neutral-200 bg-white"}`}>
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <strong className="text-neutral-950">Asaas</strong>
                      <p className="mt-2 text-sm leading-6 text-neutral-600">Integração por API Key, com Pix, cartão e boleto, além de uma estrutura financeira mais ampla.</p>
                    </div>
                    {paymentGateway === "asaas" ? <span className="rounded-full bg-[var(--clinic-primary)] px-3 py-1 text-[10px] font-black uppercase tracking-[0.14em] text-white">Principal</span> : null}
                  </div>
                  <p className="mt-3 text-xs leading-5 text-neutral-500">Indicada para negócios que já usam o Asaas ou precisam de boleto e automações financeiras.</p>
                </div>
              </div>

              <div className="rounded-lg border border-neutral-200 bg-neutral-50 p-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2"><CreditCard size={18} className="text-[var(--clinic-primary)]" /><strong>Recebimentos com InfinitePay</strong></div>
                    <p className="mt-2 text-sm leading-6 text-neutral-600">Informe apenas a InfiniteTag da conta do negócio. Os dados de cartão nunca passam pelo sistema.</p>
                  </div>
                  <span className={`rounded-full px-3 py-1 text-xs font-black uppercase tracking-[0.12em] ${infinitePayConnected ? "bg-emerald-100 text-emerald-800" : "bg-neutral-200 text-neutral-600"}`}>{paymentGateway === "infinitepay" ? "Principal" : infinitePayConnected ? "Conectado" : "Desconectado"}</span>
                </div>
                <div className="mt-4 grid gap-4 lg:grid-cols-2">
                  <Field label="InfiniteTag do negócio" name="infinitepay_handle" defaultValue={integration?.infinitepay_handle || ""} placeholder="Ex.: minha_clinica" />
                  <div className="rounded-lg border border-neutral-200 bg-white px-4 py-3 text-xs leading-5 text-neutral-600">
                    Ative o Checkout Integrado no aplicativo InfinitePay. O webhook é validado automaticamente antes de marcar qualquer pagamento como recebido.
                  </div>
                </div>
                <div className="mt-4 flex flex-wrap gap-3">
                  <ActionButton type="submit" formAction={connectClinicInfinitePayAction} formNoValidate className="h-10 rounded-lg bg-[var(--clinic-primary)] px-4 text-sm font-bold text-white shadow-sm transition hover:brightness-105">
                    {infinitePayConnected ? paymentGateway === "infinitepay" ? "Salvar configuração" : "Usar InfinitePay como principal" : "Conectar InfinitePay"}
                  </ActionButton>
                  {infinitePayConnected ? <ActionButton type="submit" formAction={disconnectClinicInfinitePayAction} formNoValidate className="h-10 rounded-lg border border-red-200 bg-white px-4 text-sm font-bold text-red-700 hover:bg-red-50">Desconectar</ActionButton> : null}
                </div>
              </div>
              <div className="rounded-lg border border-neutral-200 bg-neutral-50 p-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div><div className="flex items-center gap-2"><CreditCard size={18} className="text-[var(--clinic-primary)]" /><strong>Recebimentos com Asaas</strong></div><p className="mt-2 text-sm leading-6 text-neutral-600">O negócio conecta a própria conta. A chave fica criptografada e os dados do cartão são digitados somente no checkout hospedado pelo Asaas.</p></div>
                  <span className={`rounded-full px-3 py-1 text-xs font-black uppercase tracking-[0.12em] ${asaasConnected ? "bg-emerald-100 text-emerald-800" : "bg-neutral-200 text-neutral-600"}`}>{paymentGateway === "asaas" ? "Principal" : asaasConnected ? "Conectado" : "Desconectado"}</span>
                </div>
                <div className="mt-4 grid gap-4 lg:grid-cols-2">
                  <label className="block"><span className="text-sm font-medium text-neutral-700">Ambiente</span><select name="asaas_ambiente" defaultValue={integration?.asaas_ambiente || "sandbox"} className="mt-2 h-11 w-full rounded-lg border border-neutral-200 bg-white px-3 text-sm text-neutral-900 outline-none focus:border-[var(--clinic-primary)]"><option value="sandbox">Sandbox (testes)</option><option value="producao">Produção (vendas reais)</option></select></label>
                  <Field label="API Key da conta Asaas" name="asaas_api_key" type="password" placeholder={asaasConnected ? `Chave salva ••••${asaasConfig.key_last_four || ""}` : "Cole a API Key gerada no Asaas"} />
                </div>
                <div className="mt-4 rounded-lg border border-neutral-200 bg-white px-4 py-3 text-xs leading-5 text-neutral-600">{asaasConfig.webhook_status === "active" ? <>Webhook automático ativo em <strong>{integration?.asaas_webhook_url}</strong>.</> : asaasConnected ? <>A chave está validada. Em localhost o webhook fica pendente; após publicar, clique novamente em conectar para ativá-lo automaticamente.</> : <>Gere uma API Key na conta Asaas do negócio. Não informe senha, login ou chave de outra empresa.</>}</div>
                <div className="mt-4 flex flex-wrap gap-3"><ActionButton type="submit" formAction={connectClinicAsaasAction} formNoValidate className="h-10 rounded-lg bg-[var(--clinic-primary)] px-4 text-sm font-bold text-white shadow-sm transition hover:brightness-105">{asaasConnected ? paymentGateway === "asaas" ? "Validar e reconectar" : "Usar Asaas como principal" : "Conectar conta Asaas"}</ActionButton>{asaasConnected ? <ActionButton type="submit" formAction={disconnectClinicAsaasAction} formNoValidate className="h-10 rounded-lg border border-red-200 bg-white px-4 text-sm font-bold text-red-700 hover:bg-red-50">Desconectar</ActionButton> : null}</div>
              </div>

              <div className="rounded-lg border border-neutral-200 bg-neutral-50 p-4">
                <div className="flex items-center gap-2"><Mail size={18} className="text-[var(--clinic-primary)]" /><strong>Notificação por e-mail</strong></div>
                <label className="mt-3 inline-flex items-center gap-2 text-sm font-bold text-neutral-800">
                  <input type="checkbox" name="email_ativo" defaultChecked={Boolean(integration?.email_ativo)} />
                  Enviar e-mails para o negócio e para o cliente da reserva
                </label>
                <div className="mt-4 grid gap-4 lg:grid-cols-2">
                  <Field label="E-mail operacional do negócio" name="email_destino" type="email" defaultValue={integration?.email_destino || activeClinic.email || ""} />
                  <div>
                    <p className="text-sm font-medium text-neutral-700">Remetente verificado da NexaWi</p>
                    <p className="mt-2 min-h-11 break-all rounded-lg border border-neutral-200 bg-white px-3 py-3 text-sm text-neutral-600">{transactionalSender}</p>
                  </div>
                </div>
                <p className="mt-3 text-xs leading-5 text-neutral-500">As respostas do cliente serão direcionadas ao e-mail operacional do negócio. A chave Resend permanece protegida na NexaWi.</p>
                <div className="mt-4 flex flex-wrap items-center gap-3">
                  <ActionButton
                    type="submit"
                    formAction={testClinicEmailIntegrationAction}
                    formNoValidate
                    className="h-10 rounded-lg border border-[color-mix(in_srgb,var(--clinic-primary)_24%,#d4d4d4)] bg-white px-4 text-sm font-bold text-[var(--clinic-primary)] shadow-sm transition hover:bg-[color-mix(in_srgb,var(--clinic-accent)_8%,white)]"
                  >
                    Enviar e-mail de teste
                  </ActionButton>
                  <span className="text-xs leading-5 text-neutral-500">Salve as configurações antes de testar.</span>
                </div>
              </div>

              <div className="rounded-lg border border-neutral-200 bg-neutral-50 p-4">
                <div className="flex items-center gap-2"><MessageCircle size={18} className="text-[var(--clinic-primary)]" /><strong>Notificação por WhatsApp</strong></div>
                <label className="mt-3 inline-flex items-center gap-2 text-sm font-bold text-neutral-800">
                  <input type="checkbox" name="whatsapp_ativo" defaultChecked={Boolean(integration?.whatsapp_ativo)} />
                  Enviar WhatsApp para novos agendamentos
                </label>
                <div className="mt-4 grid gap-4 lg:grid-cols-2">
                  <Field label="Provider" name="whatsapp_provider" defaultValue={integration?.whatsapp_provider || "zapi"} />
                  <Field label="WhatsApp destino" name="whatsapp_numero_destino" defaultValue={integration?.whatsapp_numero_destino || activeClinic.telefone || ""} placeholder="5577999999999" />
                  <Field label="URL Z-API send-text" name="whatsapp_webhook_url" defaultValue={integration?.whatsapp_webhook_url || ""} placeholder="https://api.z-api.io/instances/.../token/.../send-text" />
                  <Field label="Client-Token Z-API" name="whatsapp_token" type="password" placeholder={integration?.whatsapp_token ? "Token salvo. Preencha apenas para trocar." : "Cole o Client-Token da Z-API"} />
                </div>
                <div className="mt-4 flex flex-wrap items-center gap-3">
                  <ActionButton
                    type="submit"
                    formAction={testClinicWhatsappIntegrationAction}
                    className="h-10 rounded-lg border border-[color-mix(in_srgb,var(--clinic-primary)_24%,#d4d4d4)] bg-white px-4 text-sm font-bold text-[var(--clinic-primary)] shadow-sm transition hover:bg-[color-mix(in_srgb,var(--clinic-accent)_8%,white)]"
                  >
                    Enviar teste de WhatsApp
                  </ActionButton>
                  <span className="text-xs leading-5 text-neutral-500">Salve as configurações antes de testar uma chave nova.</span>
                </div>
              </div>
            </div>
          </section>

          <section className="rounded-lg border border-neutral-200 bg-white p-5 shadow-sm">
            <div className="flex items-center gap-2">
              <UsersRound size={20} className="text-[var(--clinic-primary)]" />
              <h2 className="text-lg font-semibold">Gestão de acessos</h2>
            </div>
            <p className="mt-2 text-sm leading-6 text-neutral-600">
              Defina a função de cada usuário e quais abas ele pode acessar dentro da dashboard do negócio.
            </p>

            <div className="mt-5 space-y-4">
              {usuarios.length === 0 ? (
                <div className="rounded-lg border border-dashed border-neutral-300 bg-neutral-50 px-4 py-6 text-sm text-neutral-600">
                  Nenhum usuário cadastrado para este negócio.
                </div>
              ) : usuarios.map((usuario) => {
                const formId = `access-user-${usuario.id}`;
                const owner = usuario.papel === "owner";
                const allowedSections = userSelectedSections(usuario);

                return (
                  <div key={usuario.id} className="rounded-lg border border-neutral-200 bg-neutral-50 p-4">
                    <input form={formId} type="hidden" name="id" value={usuario.id} />
                    <input form={formId} type="hidden" name="redirect_to" value="/dashboard/configuracoes" />
                    <div className="grid gap-4 lg:grid-cols-[1.2fr_1fr_170px_150px] lg:items-end">
                      <label className="block">
                        <span className="text-sm font-medium text-neutral-700">Nome</span>
                        <input
                          form={formId}
                          name="nome"
                          defaultValue={usuario.nome || ""}
                          className="mt-2 block h-11 w-full rounded-lg border border-neutral-200 bg-white px-3 text-sm outline-none transition focus:border-[var(--clinic-primary)] focus:ring-2 focus:ring-[color-mix(in_srgb,var(--clinic-primary)_18%,transparent)]"
                        />
                      </label>
                      <div>
                        <p className="text-sm font-medium text-neutral-700">E-mail</p>
                        <p className="mt-2 min-h-11 break-all rounded-lg border border-neutral-100 bg-white px-3 py-3 text-sm text-neutral-600">{usuario.email}</p>
                      </div>
                      <label className="block">
                        <span className="text-sm font-medium text-neutral-700">Função</span>
                        <select
                          form={formId}
                          name="papel"
                          defaultValue={usuario.papel}
                          className="mt-2 block h-11 w-full rounded-lg border border-neutral-200 bg-white px-3 text-sm outline-none transition focus:border-[var(--clinic-primary)] focus:ring-2 focus:ring-[color-mix(in_srgb,var(--clinic-primary)_18%,transparent)]"
                        >
                          {clinicRoles.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                        </select>
                      </label>
                      <label className="block">
                        <span className="text-sm font-medium text-neutral-700">Status</span>
                        <select
                          form={formId}
                          name="ativo"
                          defaultValue={usuario.ativo ? "true" : "false"}
                          className="mt-2 block h-11 w-full rounded-lg border border-neutral-200 bg-white px-3 text-sm outline-none transition focus:border-[var(--clinic-primary)] focus:ring-2 focus:ring-[color-mix(in_srgb,var(--clinic-primary)_18%,transparent)]"
                        >
                          <option value="true">Ativo</option>
                          <option value="false">Desativado</option>
                        </select>
                      </label>
                    </div>

                    <div className="mt-4 rounded-lg border border-white bg-white/80 p-3">
                      <p className="flex items-center gap-2 text-sm font-bold text-neutral-800">
                        <ShieldCheck size={16} className="text-[var(--clinic-primary)]" />
                        Abas permitidas
                      </p>
                      {owner ? (
                        <p className="mt-2 text-xs leading-5 text-neutral-500">Owner sempre tem acesso total para evitar bloqueio administrativo.</p>
                      ) : null}
                      <div className="mt-3 grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
                        {ACCESS_SECTION_LABELS.map(([section, label]) => (
                          <label key={`${usuario.id}-${section}`} className="inline-flex items-center gap-2 text-sm text-neutral-700">
                            <input
                              form={formId}
                              type="checkbox"
                              name="secoes_permitidas"
                              value={section}
                              defaultChecked={owner || allowedSections.includes(section)}
                              disabled={owner}
                            />
                            {label}
                          </label>
                        ))}
                      </div>
                    </div>

                    <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
                      <p className="text-xs text-neutral-500">{usuario.accepted_at ? "Acesso ativo no Auth." : "Vínculo criado, aguardando primeiro login."}</p>
                      <ActionButton
                        form={formId}
                        formAction={updateClinicUserAction}
                        type="submit"
                        className="h-10 rounded-lg bg-[var(--clinic-primary)] px-4 text-sm font-bold text-white shadow-sm transition hover:brightness-95"
                      >
                        Salvar acesso
                      </ActionButton>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
          </ConfigTabs>
          <div className="flex justify-end border-t border-neutral-200 pt-6">
            <SubmitButton>Salvar configurações</SubmitButton>
          </div>
        </form>
        {usuarios.map((usuario) => (
          <form key={`access-form-${usuario.id}`} id={`access-user-${usuario.id}`} className="hidden"></form>
        ))}
      </section>
    </main>
  );
}








