import { notFound } from "next/navigation";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { decryptClinicSecrets } from "@/lib/security/clinic-secrets";
import { resolveClinicPaymentProvider, paymentProviderLabel } from "@/lib/payments/provider";
import { getStoreConfig } from "@/lib/store/config";
import { PlaceProvider } from "../place-context";
import { StoreCheckout } from "./checkout-client";
import { canAcceptPublicOperation } from "@/lib/saas/public-access.mjs";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }) {
  const { slug } = await params;
  return { title: `Checkout | ${slug}` };
}

export default async function StoreCheckoutPage({ params, searchParams }) {
  const { slug } = await params;
  const query = await searchParams;
  const { data: clinic, error } = await supabaseAdmin
    .from("clinicas")
    .select("id, nome, slug, status, assinatura_status, trial_ends_at, plan_entitlements_mode, plan_entitlements_version, metadata")
    .eq("slug", slug)
    .maybeSingle();
  if (error) throw error;
  if (!canAcceptPublicOperation(clinic) || clinic.metadata?.site_publico?.publicado === false || clinic.metadata?.site_publico?.lojinha_ativa === false) notFound();

  const { data: integration } = await supabaseAdmin
    .from("clinica_integracoes")
    .select("clinica_id, pagamento_gateway, asaas_ativo, asaas_base_url, asaas_configuracao_publica, asaas_segredos_criptografados, asaas_api_key, infinitepay_ativo, infinitepay_handle, infinitepay_configuracao_publica")
    .eq("clinica_id", clinic.id)
    .maybeSingle();
  const secrets = integration ? decryptClinicSecrets(integration.asaas_segredos_criptografados) : {};
  const paymentConfig = integration ? { ...integration, clinica_id: clinic.id, baseUrl: integration.asaas_configuracao_publica?.baseUrl || integration.asaas_base_url, apiKey: secrets.apiKey || integration.asaas_api_key } : { clinica_id: clinic.id };
  const paymentProvider = resolveClinicPaymentProvider(paymentConfig);
  const site = clinic.metadata?.site_publico || {};
  const primary = clinic.metadata?.primary_color || "#2e3a2d";
  const accent = clinic.metadata?.accent_color || "#d99bae";

  return (
    <div style={{ "--clinic-primary": primary, "--clinic-accent": accent }}>
      <PlaceProvider segment={clinic.metadata?.primary_segment}>
      <StoreCheckout
        slug={slug}
        brandName={clinic.metadata?.brand_name || clinic.nome}
        config={getStoreConfig(site, clinic.metadata?.primary_segment)}
        onlinePaymentAvailable={getStoreConfig(site, clinic.metadata?.primary_segment).checkoutAsaasAtivo && Boolean(paymentProvider)}
        paymentProvider={paymentProviderLabel(paymentProvider)}
        cartToken={query?.cart || ""}
        query={query || {}}
      />
      </PlaceProvider>
    </div>
  );
}
