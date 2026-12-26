import { redirect } from "next/navigation";
import { getCurrentAdmin, isInternalAdminUser } from "@/lib/auth/session";
import { AccessShell } from "@/components/access/access-shell";
import { UpdateRecoveredPasswordForm } from "../password-reset-form";

export const metadata = {
  title: "Nova senha admin | NexaWi Clínicas",
};

export default async function NovaSenhaAdminPage() {
  const user = await getCurrentAdmin();

  if (!isInternalAdminUser(user)) {
    redirect("/login/recuperar-senha");
  }

  return (
    <AccessShell title="Escolha sua" highlight="senha nova." text="Depois de salvar, é só entrar com ela.">
      <h2>Criar senha nova</h2>
      <UpdateRecoveredPasswordForm />
    </AccessShell>
  );
}
