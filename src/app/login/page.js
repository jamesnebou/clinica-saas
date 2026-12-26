import Link from "next/link";
import { redirect } from "next/navigation";
import { getCurrentAdmin, isInternalAdminUser } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { InstallCapture } from "@/components/app-shell/install-app";
import { AccessShell } from "@/components/access/access-shell";
import LoginForm from "./login-form";

export const metadata = {
  title: "Admin | NexaWi Clínicas",
  manifest: "/nexawi-admin.webmanifest",
  appleWebApp: { capable: true, title: "NexaWi Admin", statusBarStyle: "default" },
  icons: { apple: "/app/apple-180.png" },
};

// O login da conta demo restaura o ambiente antes de entrar.
export const maxDuration = 60;

export default async function LoginPage({ searchParams }) {
  const params = await searchParams;
  const user = await getCurrentAdmin();

  if (user && isInternalAdminUser(user)) {
    redirect("/dashboard-admin");
  }

  if (user && !isInternalAdminUser(user)) {
    const supabase = await createClient({ admin: true });
    await supabase.auth.signOut({ scope: "local" });
  }

  return (
    <AccessShell title="Seu painel" highlight="de controle." text="Contatos, clínicas e cobranças num lugar só." footer={<Link href="/login-cliente">Entrar como clínica</Link>}>
      <InstallCapture />
      <h2>Entrar no admin</h2>
      {params?.erro === "admin" ? <p className="mt-4 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm font-medium text-amber-900">Acesso administrativo restrito. Entre com um e-mail liberado.</p> : null}
      {params?.senha === "alterada" ? <p className="mt-4 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm font-medium text-emerald-800">Senha alterada. Entre novamente com a nova senha.</p> : null}
      <LoginForm mode="admin" next="/dashboard-admin" emailPlaceholder="admin@seudominio.com" submitLabel="Entrar no admin" />
    </AccessShell>
  );
}
