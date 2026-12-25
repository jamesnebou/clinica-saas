import { ActionButton } from "@/components/app-shell/form-buttons";

export function ManageSubscriptionCard({ active, pauseAction, cancelAction, pauseKey, cancelKey }) {
  return (
    <section className="min-w-0 overflow-hidden rounded-lg border border-neutral-200 bg-white p-5 shadow-sm">
      <h2 className="text-lg font-semibold">Pausar ou cancelar</h2>
      <p className="mt-2 max-w-3xl text-sm leading-6 text-neutral-600">Pausar mantém a assinatura para você voltar depois. Cancelar encerra de vez e não pode ser desfeito.</p>
      {active ? (
        <form action={pauseAction} className="mt-4">
          <input type="hidden" name="operation_key" value={pauseKey} />
          <ActionButton type="submit" className="min-h-11 w-full rounded-lg border border-amber-300 bg-amber-50 px-5 py-2 text-sm font-semibold text-amber-900 transition hover:bg-amber-100 sm:w-auto">Pausar cobrança</ActionButton>
        </form>
      ) : null}
      <form action={cancelAction} className="mt-4 flex flex-col gap-4 rounded-lg border border-red-200 bg-red-50 p-4 lg:flex-row lg:items-center lg:justify-between">
        <input type="hidden" name="operation_key" value={cancelKey} />
        <label className="flex min-w-0 items-start gap-3 text-sm leading-6 text-red-900">
          <input type="checkbox" name="confirmar_cancelamento" required className="mt-1.5 shrink-0" />
          <span>Confirmo que quero encerrar esta assinatura. As cobranças pendentes ou vencidas dela serão removidas.</span>
        </label>
        <ActionButton type="submit" className="min-h-11 w-full shrink-0 rounded-lg bg-red-700 px-5 py-2 text-sm font-semibold text-white transition hover:bg-red-800 lg:w-auto">Cancelar assinatura</ActionButton>
      </form>
    </section>
  );
}
