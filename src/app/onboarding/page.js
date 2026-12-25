import { redirect } from "next/navigation";
import { getUserClinics, pathWithoutClinic, requireUser } from "@/lib/auth/session";
import { normalizeSelectedPlan } from "@/lib/auth/self-service.mjs";
import ClinicForm from "./clinic-form";
import { MarketingTracking } from "@/components/marketing/marketing-tracking";
import { SignupCompletionTracker } from "@/components/marketing/signup-completion-tracker";

export const metadata = { title: "Seu negócio | NexaWi Clínicas" };

export default async function OnboardingPage({ searchParams }) {
  const params = await searchParams;
  const user = await requireUser("/login-cliente");
  const context = await getUserClinics();
  const { activeClinic } = context;
  const selectedPlan = normalizeSelectedPlan(params?.plan || user.user_metadata?.selected_plan);

  if (activeClinic) {
    redirect("/dashboard");
  }
  const fallbackPath = pathWithoutClinic(context);
  if (fallbackPath !== "/onboarding") redirect(fallbackPath);

  return (
    <main className="min-h-screen bg-[#f7f7f4] px-5 py-10 text-neutral-950">
      <MarketingTracking segment="geral" pageType="onboarding" contentName="Onboarding NexaWi Clínicas" />
      <SignupCompletionTracker enabled={params?.signup === "completed"} plan={selectedPlan} />
      <section className="mx-auto max-w-3xl">
        <p className="text-xs font-bold uppercase tracking-[0.22em] text-emerald-700">Último passo</p>
        <h1 className="mt-2 text-3xl font-semibold tracking-tight">Conte sobre o seu negócio</h1>
        <p className="mt-3 max-w-2xl text-sm leading-6 text-neutral-600">
          Só o nome é obrigatório. O resto você completa depois, em Configurações.
        </p>
        <ClinicForm
          userEmail={user.email}
          userPhone={user.user_metadata?.phone || ""}
          selectedPlan={selectedPlan}
        />
      </section>
    </main>
  );
}
