import { CreditCard } from "lucide-react";

export function PendingPaymentCard({ amount, dueDate, overdue, invoiceUrl }) {
  return (
    <section aria-label="Pagamento pendente" className="mt-6 flex flex-col gap-5 rounded-lg border-2 border-[var(--clinic-primary)] bg-white p-5 shadow-sm sm:flex-row sm:items-center sm:justify-between sm:p-6">
      <div className="min-w-0">
        <p className="text-lg font-semibold text-neutral-950">{overdue ? "Seu pagamento venceu" : "Falta só o pagamento"}</p>
        <p className="mt-1 text-3xl font-semibold text-neutral-950">{amount}</p>
        <p className="mt-2 text-sm leading-6 text-neutral-600">
          {overdue ? `Venceu em ${dueDate}. Pague para não ter o acesso bloqueado.` : `Vence em ${dueDate}. O plano é liberado assim que o pagamento for confirmado.`}
        </p>
      </div>
      {invoiceUrl ? (
        <a href={invoiceUrl} className="inline-flex min-h-14 w-full shrink-0 items-center justify-center gap-2 rounded-lg bg-[var(--clinic-primary)] px-8 text-base font-bold text-white transition hover:brightness-90 sm:w-auto">
          <CreditCard size={20} aria-hidden="true" />Pagar agora
        </a>
      ) : <p className="text-sm font-semibold text-neutral-700">O link de pagamento chega no seu e-mail de cobrança.</p>}
    </section>
  );
}
