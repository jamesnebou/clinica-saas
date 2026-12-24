import Link from "next/link";

export const metadata = { title: "Página não encontrada" };

export default function NotFound() {
  return (
    <main className="flex min-h-screen items-center justify-center bg-[#f7f7f4] px-5 py-12 text-neutral-950">
      <section className="w-full max-w-lg rounded-lg border border-neutral-200 bg-white p-7 text-center shadow-sm">
        <p className="text-sm font-bold text-neutral-500">Erro 404</p>
        <h1 className="mt-2 text-2xl font-black">Página não encontrada</h1>
        <p className="mt-3 text-sm leading-6 text-neutral-600">O endereço pode estar incorreto ou a página não está mais disponível.</p>
        <Link href="/" className="mt-6 inline-flex h-11 items-center rounded-lg bg-neutral-950 px-5 text-sm font-bold text-white">Ir para o início</Link>
      </section>
    </main>
  );
}
