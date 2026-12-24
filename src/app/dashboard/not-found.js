import Link from "next/link";

export default function DashboardNotFound() {
  return (
    <main className="mx-auto flex min-h-[65vh] w-full max-w-3xl items-center justify-center px-4 py-12">
      <section className="premium-panel w-full rounded-lg p-6 text-center sm:p-10">
        <h1 className="text-2xl font-black text-neutral-950">Registro não encontrado</h1>
        <p className="mx-auto mt-3 max-w-xl text-sm leading-6 text-neutral-600">Ele pode ter sido excluído ou o endereço está incorreto.</p>
        <Link href="/dashboard" className="mt-6 inline-flex h-11 items-center rounded-lg bg-neutral-950 px-5 text-sm font-bold text-white">Ir para a visão geral</Link>
      </section>
    </main>
  );
}
