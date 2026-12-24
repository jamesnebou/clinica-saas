"use client";

export default function AppError({ reset }) {
  return (
    <main className="flex min-h-screen items-center justify-center bg-[#f7f7f4] px-5 py-12 text-neutral-950">
      <section role="alert" className="w-full max-w-lg rounded-lg border border-neutral-200 bg-white p-7 text-center shadow-sm">
        <h1 className="text-2xl font-black">Não foi possível carregar esta página</h1>
        <p className="mt-3 text-sm leading-6 text-neutral-600">Pode ser uma instabilidade momentânea. Aguarde alguns segundos e tente novamente.</p>
        <button type="button" onClick={reset} className="mt-6 h-11 rounded-lg bg-neutral-950 px-5 text-sm font-bold text-white">Tentar novamente</button>
      </section>
    </main>
  );
}
