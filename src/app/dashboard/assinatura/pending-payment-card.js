import { CreditCard } from "lucide-react";

const COPY = {
  vencido: { title: "Seu pagamento venceu", text: (date) => `Venceu em ${date}. Pague para não ter o acesso bloqueado.`, button: "Pagar agora" },
  pagamento: { title: "Falta só o pagamento", text: (date) => `Vence em ${date}. O plano é liberado assim que o pagamento for confirmado.`, button: "Pagar agora" },
  lembrete: { title: "Lembrete da sua mensalidade", text: (date) => `Vence em ${date}. Sua conta está em dia e o acesso continua normal.`, button: "Pagar mensalidade" },
};

export function PendingPaymentCard({ amount, dueDate, kind, invoiceUrl }) {
  const copy = COPY[kind] || COPY.pagamento;
  const reminder = kind === "lembrete";
  return (
    <section aria-label={copy.title} className={`mt-6 flex flex-col gap-5 rounded-lg bg-white ${reminder ? "border border-neutral-200" : "border-2 border-[var(--clinic-primary)]"} p-5 shadow-sm sm:flex-row sm:items-center sm:justify-between sm:p-6`}>
      <div className="min-w-0">
        <p className="text-lg font-semibold text-neutral-950">{copy.title}</p>
        <p className="mt-1 text-3xl font-semibold text-neutral-950">{amount}</p>
        <p className="mt-2 text-sm leading-6 text-neutral-600">
          {copy.text(dueDate)}
        </p>
      </div>
      {invoiceUrl ? (
        <a href={invoiceUrl} className={`inline-flex w-full shrink-0 items-center justify-center gap-2 rounded-lg text-base font-bold transition sm:w-auto ${reminder ? "min-h-12 border border-neutral-300 px-6 text-neutral-900 hover:bg-neutral-50" : "min-h-14 bg-[var(--clinic-primary)] px-8 text-white hover:brightness-90"}`}>
          <CreditCard size={20} aria-hidden="true" />{copy.button}
        </a>
      ) : <p className="text-sm font-semibold text-neutral-700">O link de pagamento chega no seu e-mail de cobrança.</p>}
    </section>
  );
}
