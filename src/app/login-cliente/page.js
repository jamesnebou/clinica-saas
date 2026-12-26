import Link from "next/link";
import { redirect } from "next/navigation";
import { getUserClinics } from "@/lib/auth/session";
import { InstallCapture } from "@/components/app-shell/install-app";
import { AccessShell } from "@/components/access/access-shell";
import LoginForm from "@/app/login/login-form";

export const metadata = {
  title: "Entrar | NexaWi Clínicas",
  manifest: "/nexawi.webmanifest",
  appleWebApp: { capable: true, title: "NexaWi", statusBarStyle: "default" },
  icons: { apple: "/app/apple-180.png" },
};

// O login da conta demo restaura o ambiente antes de entrar.
export const maxDuration = 60;

export default async function LoginClientePage({ searchParams }) {
  const params = await searchParams;
  const { user, activeClinic } = await getUserClinics();

  if (user && activeClinic) {
    redirect("/dashboard");
  }

  return (
    <AccessShell
      screen
      title="Sua agenda está"
      highlight="te esperando."
      footer={<>Ao entrar, você concorda com os <Link href="/termos">Termos de Uso</Link> e a <Link href="/privacidade">Política de Privacidade</Link>.<br /><Link href="/login">Sou administrador interno</Link></>}
    >
      <InstallCapture />
      <h2>Entrar</h2>
      {params?.senha === "alterada" ? <p className="mt-5 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm font-semibold text-emerald-800">Senha alterada. Entre novamente com a nova senha.</p> : null}
      {params?.erro === "sessao" ? <p className="mt-5 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm font-semibold text-red-700">Não foi possível abrir o seu painel. Entre novamente para continuar.</p> : null}
      {params?.erro === "link" ? <p className="mt-5 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm font-semibold text-red-700">O link é inválido ou expirou. Solicite uma nova recuperação de senha.</p> : null}
      {params?.erro === "confirmacao" ? <p className="mt-5 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm font-semibold text-red-700">O link de confirmação é inválido, expirou ou já foi utilizado. Inicie um novo cadastro ou entre com sua conta.</p> : null}
      {params?.erro === "demo" ? <p className="mt-5 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm font-semibold text-red-700">Não foi possível preparar a demonstração agora. Tente novamente em alguns instantes.</p> : null}
      <LoginForm mode="cliente" next="/dashboard" emailPlaceholder="voce@clinica.com" submitLabel="Entrar" />
      <p className="linha-acao">Ainda não tem uma conta? <Link href="/cadastro">Criar minha conta</Link></p>
      <a href="/demo" rel="nofollow" className="acesso__demo">Abrir demonstração grátis</a>
    </AccessShell>
  );
}
