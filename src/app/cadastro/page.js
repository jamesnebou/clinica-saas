import Link from "next/link";
import { redirect } from "next/navigation";
import { MarketingTracking } from "@/components/marketing/marketing-tracking";
import { getUserClinics, pathWithoutClinic } from "@/lib/auth/session";
import { isDemoLoginEmail } from "@/lib/demo/demo-account";
import { normalizeSelectedPlan } from "@/lib/auth/self-service.mjs";
import { AccessShell } from "@/components/access/access-shell";
import CadastroForm from "./cadastro-form";

export const metadata = {
  title: "Criar conta | NexaWi Clínicas",
  description: "Crie sua conta NexaWi Clínicas e configure seu negócio em poucos minutos.",
};

export default async function CadastroPage({ searchParams }) {
  const params = await searchParams;
  const selectedPlan = normalizeSelectedPlan(params?.plan || "growth");
  const context = await getUserClinics();
  const { user, activeClinic } = context;

  if (user && isDemoLoginEmail(user.email)) {
    redirect(`/auth/leave-demo?next=${encodeURIComponent(`/cadastro?plan=${selectedPlan}`)}`);
  }
  if (user && activeClinic) redirect("/dashboard");
  // O administrador interno também pode criar uma conta de cliente: ele vê o formulário em vez de voltar ao login.
  const adminSession = Boolean(user && context.isInternalAdmin && !context.error);
  if (user && !adminSession) {
    const path = pathWithoutClinic(context);
    redirect(path === "/onboarding" ? `/onboarding?plan=${selectedPlan}` : path);
  }

  return (
    <AccessShell screen title="Seus 14 dias grátis" highlight="começam aqui." text="Sem cartão. Só há cobrança se você assinar." footer={<>Já tem uma conta? <Link href="/login-cliente">Entrar</Link></>}>
      <MarketingTracking segment="geral" pageType="self_service_signup" contentName="Cadastro NexaWi Clínicas" />
      <h2>Criar minha conta</h2>
      <p className="mt-2 text-sm leading-6 text-neutral-600">Você vai testar o plano <strong className="capitalize text-neutral-950">{selectedPlan}</strong>.</p>
      {adminSession ? <p className="mt-4 rounded-lg border border-orange-200 bg-orange-50 px-4 py-3 text-sm leading-6 text-neutral-800">Você está com o acesso de administrador aberto. Use outro e-mail para criar a conta. Quando confirmar, este navegador passa para a conta nova.</p> : null}
      <CadastroForm selectedPlan={selectedPlan} />
    </AccessShell>
  );
}
