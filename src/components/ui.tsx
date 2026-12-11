import Link from "next/link";
import type { ReactNode } from "react";
import clsx from "clsx";
import { initials, humanize, nowMs } from "@/lib/format";

export function PageHeader({ title, subtitle, actions }: { title: ReactNode; subtitle?: ReactNode; actions?: ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-start justify-between gap-3">
      <div className="min-w-0">
        <h1 className="text-xl font-semibold tracking-tight text-slate-900 dark:text-white">{title}</h1>
        {subtitle && <p className="mt-1 text-sm text-slate-500">{subtitle}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

export function Card({ title, actions, children, className, pad = true }: { title?: ReactNode; actions?: ReactNode; children: ReactNode; className?: string; pad?: boolean }) {
  return (
    <section className={clsx("card", className)}>
      {(title || actions) && (
        <div className="flex items-center justify-between gap-2 border-b border-slate-100 px-4 py-3 dark:border-slate-800">
          <h2 className="text-sm font-semibold text-slate-800 dark:text-slate-100">{title}</h2>
          {actions}
        </div>
      )}
      <div className={clsx(pad && "p-4")}>{children}</div>
    </section>
  );
}

const TONES = {
  gray: "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300",
  blue: "bg-sky-100 text-sky-700 dark:bg-sky-900/40 dark:text-sky-300",
  indigo: "bg-indigo-100 text-indigo-700 dark:bg-indigo-900/40 dark:text-indigo-300",
  green: "bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300",
  amber: "bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300",
  red: "bg-rose-100 text-rose-700 dark:bg-rose-900/40 dark:text-rose-300",
  purple: "bg-violet-100 text-violet-700 dark:bg-violet-900/40 dark:text-violet-300",
} as const;
export type Tone = keyof typeof TONES;

export function Badge({ children, tone = "gray", className }: { children: ReactNode; tone?: Tone; className?: string }) {
  return <span className={clsx("inline-flex items-center whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-medium", TONES[tone], className)}>{children}</span>;
}

const STATUS_TONE: Record<string, Tone> = {
  // project
  NOT_STARTED: "gray",
  IN_PROGRESS: "blue",
  WAITING_CLIENT: "amber",
  DELIVERED: "purple",
  IN_REVISION: "amber",
  COMPLETED: "green",
  CANCELLED: "red",
  // task
  TODO: "gray",
  REVIEW: "purple",
  DONE: "green",
  // invoice
  DRAFT: "gray",
  SENT: "blue",
  PARTIAL: "amber",
  PAID: "green",
  VOID: "red",
  OVERDUE: "red",
  ACCEPTED: "green",
  DECLINED: "red",
  CONVERTED: "indigo",
  // ticket
  OPEN: "blue",
  PENDING: "amber",
  CLOSED: "gray",
  // client
  LEAD: "amber",
  ACTIVE: "green",
  VIP: "purple",
  INACTIVE: "gray",
  CHURNED: "red",
  // lead
  NEW: "blue",
  CONTACTED: "indigo",
  QUALIFIED: "purple",
  PROPOSAL: "amber",
  WON: "green",
  LOST: "red",
  // misc
  PAUSED: "amber",
  TRIAL: "amber",
  SUSPENDED: "red",
  APPROVED: "green",
  REVISION: "amber",
  REVISION_REQUESTED: "amber",
  // priority
  LOW: "gray",
  NORMAL: "blue",
  HIGH: "amber",
  URGENT: "red",
};

export function StatusBadge({ status, label }: { status: string; label?: string }) {
  return <Badge tone={STATUS_TONE[status] ?? "gray"}>{label ?? humanize(status)}</Badge>;
}

export function Avatar({ name, color, size = 28 }: { name: string; color?: string | null; size?: number }) {
  return (
    <span
      title={name}
      className="inline-flex shrink-0 items-center justify-center rounded-full font-semibold text-white ring-2 ring-white dark:ring-slate-900"
      style={{ width: size, height: size, background: color || "#6366f1", fontSize: Math.max(10, size * 0.38) }}
    >
      {initials(name)}
    </span>
  );
}

export function EmptyState({ title, hint, action }: { title: string; hint?: string; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-300 px-6 py-12 text-center dark:border-slate-700">
      <p className="font-medium text-slate-700 dark:text-slate-200">{title}</p>
      {hint && <p className="mt-1 max-w-md text-sm text-slate-500">{hint}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function Stat({ label, value, hint, tone }: { label: string; value: ReactNode; hint?: ReactNode; tone?: Tone }) {
  return (
    <div className="card p-4">
      <p className="text-xs font-medium uppercase tracking-wide text-slate-500">{label}</p>
      <p className={clsx("mt-1 text-2xl font-semibold tabular-nums", tone === "red" ? "text-rose-600" : tone === "green" ? "text-emerald-600" : "text-slate-900 dark:text-white")}>{value}</p>
      {hint && <p className="mt-1 text-xs text-slate-500">{hint}</p>}
    </div>
  );
}

export function Tabs({ tabs, active }: { tabs: { key: string; label: ReactNode; href: string }[]; active: string }) {
  return (
    <div className="mb-5 flex gap-1 overflow-x-auto border-b border-slate-200 dark:border-slate-800">
      {tabs.map((t) => (
        <Link
          key={t.key}
          href={t.href}
          className={clsx(
            "-mb-px whitespace-nowrap border-b-2 px-3 py-2 text-sm font-medium",
            t.key === active ? "border-brand-600 text-brand-700 dark:text-brand-500" : "border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-200",
          )}
        >
          {t.label}
        </Link>
      ))}
    </div>
  );
}

export function Field({ label, children, hint, className }: { label: string; children: ReactNode; hint?: string; className?: string }) {
  return (
    <label className={clsx("block", className)}>
      <span className="label">{label}</span>
      {children}
      {hint && <span className="mt-1 block text-xs text-slate-500">{hint}</span>}
    </label>
  );
}

export function Progress({ value }: { value: number }) {
  const v = Math.max(0, Math.min(100, Math.round(value)));
  return (
    <div className="flex items-center gap-2">
      <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
        <div className="h-full rounded-full bg-brand-600" style={{ width: `${v}%` }} />
      </div>
      <span className="w-9 text-right text-xs tabular-nums text-slate-500">{v}%</span>
    </div>
  );
}

export function DueText({ due, done }: { due: Date | null | undefined; done?: boolean }) {
  if (!due) return <span className="text-slate-400">—</span>;
  const ms = new Date(due).getTime() - nowMs();
  const days = Math.ceil(ms / 86400000);
  const d = new Date(due).toLocaleDateString("en-GB", { day: "2-digit", month: "short", timeZone: "Asia/Dhaka" });
  if (done) return <span className="text-slate-500">{d}</span>;
  if (days < 0) return <span className="font-medium text-rose-600">{d} · {Math.abs(days)}d late</span>;
  if (days <= 2) return <span className="font-medium text-amber-600">{d} · {days === 0 ? "today" : `in ${days}d`}</span>;
  return <span className="text-slate-600 dark:text-slate-400">{d}</span>;
}

/** Simple SVG bar chart. */
export function BarChart({ data, height = 160, format }: { data: { label: string; value: number }[]; height?: number; format?: (n: number) => string }) {
  const max = Math.max(1, ...data.map((d) => d.value));
  const w = 100 / Math.max(1, data.length);
  return (
    <div>
      <svg viewBox={`0 0 100 ${height}`} preserveAspectRatio="none" className="w-full" style={{ height }}>
        {data.map((d, i) => {
          const h = (d.value / max) * (height - 8);
          return (
            <rect key={i} x={i * w + w * 0.18} y={height - h} width={w * 0.64} height={Math.max(h, 0.5)} rx={0.8} className="fill-brand-500/80">
              <title>{`${d.label}: ${format ? format(d.value) : d.value}`}</title>
            </rect>
          );
        })}
      </svg>
      <div className="mt-1 flex text-[10px] text-slate-500">
        {data.map((d, i) => (
          <span key={i} className="truncate text-center" style={{ width: `${w}%` }}>
            {d.label}
          </span>
        ))}
      </div>
    </div>
  );
}

export function KeyVal({ items }: { items: [ReactNode, ReactNode][] }) {
  return (
    <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-sm">
      {items.map(([k, v], i) => (
        <div key={i} className="contents">
          <dt className="text-slate-500">{k}</dt>
          <dd className="min-w-0 break-words text-slate-800 dark:text-slate-200">{v}</dd>
        </div>
      ))}
    </dl>
  );
}
