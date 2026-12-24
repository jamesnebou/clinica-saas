import Link from "next/link";
import { ArrowDownRight, ArrowUpRight, ChevronLeft, ChevronRight } from "lucide-react";
import { PERIODS } from "@/lib/admin/growth-core.mjs";

export const inputClass = "h-11 w-full min-w-0 rounded-xl border border-neutral-200 bg-white px-3 text-sm outline-none transition focus:border-[#ed7009]";
export const primaryButton = "inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-[#c4570a] px-4 text-sm font-bold text-white transition hover:bg-[#a94a07]";
export const ghostButton = "inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-neutral-300 bg-white px-4 text-sm font-bold text-neutral-800 transition hover:border-[#ed7009]";

export const money = (value, digits = 2) => Number(value || 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL", minimumFractionDigits: digits, maximumFractionDigits: digits });
export const number = (value) => Number(value || 0).toLocaleString("pt-BR");
export const percent = (value, digits = 1) => value === null || value === undefined ? "–" : `${(value * 100).toLocaleString("pt-BR", { maximumFractionDigits: digits })}%`;
export const dateTime = (value) => value ? new Date(value).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short", timeZone: "America/Bahia" }) : "–";
export const shortDate = (value) => value ? new Date(value).toLocaleDateString("pt-BR", { timeZone: "America/Bahia" }) : "–";

export function AdminHeader({ title, description, children }) {
  return (
    <header className="flex min-w-0 flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
      <div className="min-w-0">
        <h1 className="break-words text-2xl font-black tracking-tight sm:text-3xl">{title}</h1>
        {description ? <p className="mt-1.5 max-w-2xl text-sm leading-6 text-neutral-600">{description}</p> : null}
      </div>
      {children ? <div className="flex min-w-0 flex-wrap gap-2">{children}</div> : null}
    </header>
  );
}

export function PeriodTabs({ current, path, params = {} }) {
  return (
    <nav aria-label="Período" className="flex w-full rounded-xl border border-neutral-200 bg-white p-1 sm:w-auto">
      {PERIODS.map((item) => (
        <Link key={item.id} href={`${path}?${new URLSearchParams({ ...params, periodo: item.id })}`} aria-current={item.id === current ? "true" : undefined}
          className={`inline-flex min-h-10 flex-1 items-center justify-center whitespace-nowrap rounded-lg px-3 text-sm font-bold ${item.id === current ? "bg-[#1c1c1c] text-white" : "text-neutral-600 hover:text-neutral-950"}`}>
          {item.label}
        </Link>
      ))}
    </nav>
  );
}

export function Panel({ title, description, action, children, className = "" }) {
  return (
    <section className={`min-w-0 rounded-2xl border border-neutral-200 bg-white p-4 shadow-sm sm:p-5 ${className}`}>
      {title ? (
        <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <h2 className="text-lg font-black tracking-tight">{title}</h2>
            {description ? <p className="mt-1 text-sm leading-5 text-neutral-500">{description}</p> : null}
          </div>
          {action}
        </div>
      ) : null}
      {children}
    </section>
  );
}

// "goodWhen" diz se subir é bom (contatos) ou ruim (custos).
export function Metric({ label, value, helper, delta = null, goodWhen = "up" }) {
  const up = delta !== null && delta >= 0;
  const good = delta !== null && (goodWhen === "up" ? up : !up);
  const Arrow = up ? ArrowUpRight : ArrowDownRight;
  return (
    <div className="min-w-0 rounded-2xl border border-neutral-200 bg-white p-4 shadow-sm">
      <p className="text-sm font-semibold text-neutral-600">{label}</p>
      <strong className="mt-1.5 block break-words text-xl font-black tracking-tight sm:text-2xl">{value}</strong>
      {delta !== null && Math.abs(delta) >= 0.005 ? (
        <p className={`mt-1.5 flex items-center gap-1 text-xs font-bold ${good ? "text-emerald-700" : "text-red-700"}`}>
          <Arrow size={14} aria-hidden="true" />{percent(Math.abs(delta), 0)} {up ? "a mais" : "a menos"} que antes
        </p>
      ) : null}
      {helper ? <p className="mt-1.5 text-xs leading-5 text-neutral-500">{helper}</p> : null}
    </div>
  );
}

const pillTones = {
  neutral: "bg-neutral-100 text-neutral-700", ok: "bg-emerald-50 text-emerald-800", warn: "bg-amber-50 text-amber-900",
  danger: "bg-red-50 text-red-800", accent: "bg-orange-50 text-[#9a4306]",
};
export function Pill({ tone = "neutral", children }) {
  return <span className={`inline-flex items-center whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-bold ${pillTones[tone] || pillTones.neutral}`}>{children}</span>;
}

export function Banner({ tone = "ok", children }) {
  return <p role={tone === "danger" ? "alert" : "status"} className={`rounded-xl px-4 py-3 text-sm font-semibold ${pillTones[tone]}`}>{children}</p>;
}

export function Empty({ children }) {
  return <p className="rounded-xl border border-dashed border-neutral-300 px-4 py-6 text-center text-sm leading-6 text-neutral-600">{children}</p>;
}

export function Pagination({ page, pageSize, total, path, params = {} }) {
  const pages = Math.max(1, Math.ceil(total / pageSize));
  if (pages === 1) return null;
  const href = (value) => `${path}?${new URLSearchParams({ ...Object.fromEntries(Object.entries(params).filter(([, item]) => item)), pagina: String(value) })}`;
  return (
    <nav aria-label="Páginas" className="flex items-center justify-between gap-3">
      {page > 1 ? <Link href={href(page - 1)} className={ghostButton}><ChevronLeft size={16} />Anterior</Link> : <span />}
      <span className="text-sm font-semibold text-neutral-600">Página {page} de {number(pages)}</span>
      {page < pages ? <Link href={href(page + 1)} className={ghostButton}>Próxima<ChevronRight size={16} /></Link> : <span />}
    </nav>
  );
}

// Falha de uma parte não derruba o painel: mostra o aviso e mantém o resto.
export async function safely(promise, label) {
  try { return { data: await promise, error: null }; }
  catch (error) {
    console.error("admin_growth_load_failed", { label, code: error?.code || "unknown" });
    return { data: null, error: true };
  }
}
