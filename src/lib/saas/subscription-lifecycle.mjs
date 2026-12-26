const REUSABLE_SUBSCRIPTION_STATUSES = new Set(["ACTIVE", "INACTIVE"]);
const PAID_CHARGE_STATUSES = new Set(["RECEIVED", "CONFIRMED", "RECEIVED_IN_CASH", "PAGO", "PAID"]);

export function normalizeAsaasSubscriptionStatus(subscription) {
  if (subscription?.deleted === true) return "DELETED";
  return String(subscription?.status || "").trim().toUpperCase();
}

export function isReusableAsaasSubscription(subscription) {
  return Boolean(subscription?.id) && REUSABLE_SUBSCRIPTION_STATUSES.has(normalizeAsaasSubscriptionStatus(subscription));
}

function subscriptionTimestamp(subscription) {
  const raw = subscription?.dateCreated || subscription?.nextDueDate || "";
  const parsed = Date.parse(raw);
  return Number.isFinite(parsed) ? parsed : 0;
}

export function selectReusableAsaasSubscription({ localSubscriptionId, subscriptions = [] }) {
  const reusable = Array.from(new Map(
    subscriptions
      .filter(isReusableAsaasSubscription)
      .map((subscription) => [subscription.id, subscription]),
  ).values());

  reusable.sort((left, right) => {
    if (left.id === localSubscriptionId) return -1;
    if (right.id === localSubscriptionId) return 1;

    const leftStatus = normalizeAsaasSubscriptionStatus(left);
    const rightStatus = normalizeAsaasSubscriptionStatus(right);
    if (leftStatus === "ACTIVE" && rightStatus !== "ACTIVE") return -1;
    if (rightStatus === "ACTIVE" && leftStatus !== "ACTIVE") return 1;
    return subscriptionTimestamp(right) - subscriptionTimestamp(left);
  });

  return {
    subscription: reusable[0] || null,
    duplicates: reusable.slice(1),
  };
}

// Link da primeira cobrança em aberto. Só aceita endereço da própria Asaas, porque a cliente é levada direto para ele.
export function openInvoiceUrl(payments) {
  const open = (payments || [])
    .filter((item) => ["PENDING", "OVERDUE"].includes(String(item?.status || "").toUpperCase()) && item.invoiceUrl)
    .sort((a, b) => String(a.dueDate || "").localeCompare(String(b.dueDate || "")));
  for (const item of open) {
    try {
      const url = new URL(item.invoiceUrl);
      if (url.protocol === "https:" && (url.hostname === "asaas.com" || url.hostname.endsWith(".asaas.com"))) return url.toString();
    } catch { /* link inválido: tenta a próxima */ }
  }
  return null;
}

// A Asaas cria a mensalidade seguinte cerca de 40 dias antes do vencimento.
// Quem está em dia só vê essa cobrança como lembrete, a partir de 3 dias antes.
export const REMINDER_DAYS = 3;
const OPEN_CHARGE_STATUSES = new Set(["PENDING", "PENDENTE", "OVERDUE", "VENCIDO"]);
const isOverdueCharge = (charge) => ["OVERDUE", "VENCIDO"].includes(String(charge?.status || "").toUpperCase());

function daysUntilDue(dueDate, now) {
  const due = Date.parse(`${String(dueDate || "").slice(0, 10)}T00:00:00Z`);
  const today = Date.parse(`${new Date(now).toLocaleDateString("en-CA", { timeZone: "America/Bahia" })}T00:00:00Z`);
  return Number.isFinite(due) ? Math.round((due - today) / 86400000) : null;
}

export function isFutureRenewal(charge, subscriptionStatus, now = new Date()) {
  if (!["ativa", "pausada"].includes(String(subscriptionStatus || "").toLowerCase())) return false;
  if (!OPEN_CHARGE_STATUSES.has(String(charge?.status || "").toUpperCase()) || isOverdueCharge(charge)) return false;
  const days = daysUntilDue(charge.vencimento, now);
  return days !== null && days > REMINDER_DAYS;
}

// O que mostrar para a clínica: "vencido", "lembrete" (mensalidade de quem está em dia), "pagamento" (ativação) ou nada.
export function chargeNotice(charges = [], subscriptionStatus, now = new Date()) {
  const charge = charges
    .filter((item) => OPEN_CHARGE_STATUSES.has(String(item?.status || "").toUpperCase()) && !isFutureRenewal(item, subscriptionStatus, now))
    .sort((a, b) => Number(isOverdueCharge(b)) - Number(isOverdueCharge(a)) || String(a.vencimento || "").localeCompare(String(b.vencimento || "")))[0];
  if (!charge) return null;
  if (isOverdueCharge(charge)) return { kind: "vencido", charge };
  return { kind: ["ativa", "pausada"].includes(String(subscriptionStatus || "").toLowerCase()) ? "lembrete" : "pagamento", charge };
}

// Data para mostrar na tela. A Asaas informa só o dia do pagamento, que é guardado como meia-noite UTC:
// converter para o horário do Brasil mostraria o dia anterior.
export function formatBillingDate(value) {
  if (!value) return "-";
  const text = String(value);
  const dayOnly = text.match(/^(\d{4})-(\d{2})-(\d{2})(?:[T ]00:00(?::00(?:\.0+)?)?(?:Z|\+00(?::?00)?)?)?$/);
  if (dayOnly) return `${dayOnly[3]}/${dayOnly[2]}/${dayOnly[1]}`;
  return new Date(text).toLocaleDateString("pt-BR", { timeZone: "America/Bahia" });
}

// Depois de um pagamento confirmado, a próxima cobrança é um mês após o vencimento pago.
// Um aviso atrasado de uma cobrança antiga não pode fazer a data voltar.
export function nextBillingAfterPayment(paidDueDate, currentNext = null) {
  const current = currentNext ? String(currentNext).slice(0, 10) : null;
  const match = String(paidDueDate || "").match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!match) return current;
  const [year, month, day] = match.slice(1).map(Number);
  const lastDay = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
  const next = new Date(Date.UTC(year, month, Math.min(day, lastDay))).toISOString().slice(0, 10);
  return current && current > next ? current : next;
}

export function nextSubscriptionDueDate(now = new Date()) {
  const date = new Date(now);
  date.setUTCDate(date.getUTCDate() + 1);
  return date.toISOString().slice(0, 10);
}

export function decideSubscriptionMutation({ subscription, currentPlanSlug, targetPlanSlug, billingType }) {
  if (!isReusableAsaasSubscription(subscription)) {
    return { type: "create", createsSubscription: true, tracksSubscribe: true };
  }

  const status = normalizeAsaasSubscriptionStatus(subscription);
  if (status === "INACTIVE") {
    return { type: "reactivate", createsSubscription: false, tracksSubscribe: false };
  }

  const planChanged = String(currentPlanSlug || "").toLowerCase() !== String(targetPlanSlug || "").toLowerCase();
  const billingChanged = billingType && String(subscription.billingType || "").toUpperCase() !== String(billingType).toUpperCase();
  if (planChanged || billingChanged) {
    return { type: "update", createsSubscription: false, tracksSubscribe: false };
  }

  return { type: "synchronize", createsSubscription: false, tracksSubscribe: false };
}

export function buildSubscriptionUpdatePayload({ plan, billingType, status, nextDueDate }) {
  return {
    value: Number(plan?.preco_mensal || 0),
    description: `Assinatura ${plan?.nome || plan?.slug || "NexaWi"} - NexaWi Clínicas`,
    billingType: billingType || "UNDEFINED",
    cycle: "MONTHLY",
    updatePendingPayments: false,
    ...(status ? { status } : {}),
    ...(nextDueDate ? { nextDueDate } : {}),
  };
}

export function isPaidAsaasCharge(charge) {
  return PAID_CHARGE_STATUSES.has(String(charge?.status || "").trim().toUpperCase());
}

export function filterOperationalCharges(charges = [], currentSubscriptionId) {
  return charges.filter((charge) => {
    if (isPaidAsaasCharge(charge)) return true;
    if (!currentSubscriptionId) return !charge?.asaas_subscription_id;
    return !charge?.asaas_subscription_id || charge.asaas_subscription_id === currentSubscriptionId;
  });
}
