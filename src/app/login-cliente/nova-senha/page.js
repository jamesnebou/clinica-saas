import { redirect } from "next/navigation";
import { AccessShell } from "@/components/access/access-shell";
import { getCurrentUser, isInternalAdminUser } from "@/lib/auth/session";
import { isDemoLoginEmail } from "@/lib/demo/demo-account";
import { ClientPasswordUpdateForm } from "../password-reset-form";

export const metadata = { title: "Nova senha | NexaWi Clínicas" };

export default async function ClientNewPasswordPage() {
  const user = await getCurrentUser();
  if (!user || isInternalAdminUser(user) || isDemoLoginEmail(user.email)) redirect("/login-cliente/recuperar-senha");
  return (
    <AccessShell title="Escolha sua" highlight="senha nova." text="Depois de salvar, é só entrar com ela.">
      <h2>Criar senha nova</h2>
      <ClientPasswordUpdateForm />
    </AccessShell>
  );
}
