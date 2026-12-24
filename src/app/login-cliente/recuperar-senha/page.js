import Link from "next/link";
import { KeyRound } from "lucide-react";
import { ClientPasswordResetRequestForm } from "../password-reset-form";

export const metadata = { title: "Recuperar senha | NexaWi Clínicas" };

export default function ClientPasswordResetPage() {
  return <main className="flex min-h-screen items-center justify-center bg-[#f7f7f4] px-5 py-10 text-neutral-950"><div className="w-full max-w-md rounded-lg border border-neutral-200 bg-white p-6 shadow-sm sm:p-7"><Link href="/" className="text-xs font-black uppercase tracking-[0.22em] text-[#ed7009]">NexaWi Clínicas</Link><div className="mt-6 flex h-11 w-11 items-center justify-center rounded-lg bg-orange-50 text-[#ed7009]"><KeyRound size={21} /></div><p className="mt-5 text-xs font-bold uppercase tracking-[0.22em] text-[#ed7009]">Acesso ao sistema</p><h1 className="mt-2 text-2xl font-black">Recuperar senha</h1><p className="mt-3 text-sm leading-6 text-neutral-600">Enviaremos um link seguro para o e-mail da sua conta.</p><ClientPasswordResetRequestForm /></div></main>;
}
