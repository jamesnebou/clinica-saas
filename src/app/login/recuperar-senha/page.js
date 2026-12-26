import { AccessShell } from "@/components/access/access-shell";
import { RequestPasswordResetForm } from "../password-reset-form";

export const metadata = {
  title: "Recuperar senha admin | NexaWi Clínicas",
};

export default async function RecuperarSenhaAdminPage({ searchParams }) {
  const params = await searchParams;
  return (
    <AccessShell title="Esqueceu a senha?" highlight="Crie outra." text="Enviamos um link para o e-mail do administrador.">
      <h2>Recuperar senha do admin</h2>
      {params?.erro === "link" ? <p className="mt-5 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm font-semibold text-red-700">O link não vale mais. Peça um novo abaixo.</p> : null}
      <RequestPasswordResetForm />
    </AccessShell>
  );
}
