import { nowMs } from "@/lib/format";
import Link from "next/link";
import clsx from "clsx";
import { ChevronLeft, ChevronRight } from "lucide-react";

export type CalEvent = { id: string; date: Date; label: string; href: string; color?: string; done?: boolean };

const TZ_OFFSET = 6 * 60; // Dhaka, used for grouping by day
function dayKey(d: Date) {
  const local = new Date(d.getTime() + TZ_OFFSET * 60000);
  return local.toISOString().slice(0, 10);
}

/** Month grid. `month` is "YYYY-MM". `base` is the page URL; extra query params are kept. */
export function MonthCalendar({ month, events, hrefFor }: { month: string; events: CalEvent[]; hrefFor: (month: string) => string }) {
  const [y, m] = month.split("-").map(Number);
  const first = new Date(Date.UTC(y, m - 1, 1));
  const startDow = (first.getUTCDay() + 6) % 7; // Monday first
  const daysInMonth = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const cells: (string | null)[] = [];
  for (let i = 0; i < startDow; i++) cells.push(null);
  for (let d = 1; d <= daysInMonth; d++) cells.push(`${month}-${String(d).padStart(2, "0")}`);
  while (cells.length % 7) cells.push(null);
  const byDay = new Map<string, CalEvent[]>();
  for (const e of events) {
    const k = dayKey(e.date);
    byDay.set(k, [...(byDay.get(k) ?? []), e]);
  }
  const prev = new Date(Date.UTC(y, m - 2, 1)).toISOString().slice(0, 7);
  const next = new Date(Date.UTC(y, m, 1)).toISOString().slice(0, 7);
  const today = dayKey(new Date());
  return (
    <div className="card overflow-hidden">
      <div className="flex items-center justify-between border-b border-slate-100 px-4 py-2 dark:border-slate-800">
        <Link href={hrefFor(prev)} className="btn btn-ghost btn-sm" aria-label="Previous month">
          <ChevronLeft size={16} />
        </Link>
        <span className="font-semibold">{first.toLocaleDateString("en-GB", { month: "long", year: "numeric", timeZone: "UTC" })}</span>
        <Link href={hrefFor(next)} className="btn btn-ghost btn-sm" aria-label="Next month">
          <ChevronRight size={16} />
        </Link>
      </div>
      <div className="grid grid-cols-7 border-b border-slate-100 text-center text-xs font-medium text-slate-500 dark:border-slate-800">
        {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((d) => (
          <div key={d} className="py-1.5">
            {d}
          </div>
        ))}
      </div>
      <div className="grid grid-cols-7">
        {cells.map((c, i) => (
          <div key={i} className={clsx("min-h-24 border-b border-r border-slate-100 p-1 dark:border-slate-800", !c && "bg-slate-50/60 dark:bg-slate-900/40")}>
            {c && (
              <>
                <p className={clsx("mb-1 text-right text-xs", c === today ? "font-bold text-brand-600" : "text-slate-400")}>{Number(c.slice(8))}</p>
                <div className="space-y-0.5">
                  {(byDay.get(c) ?? []).slice(0, 4).map((e) => (
                    <Link key={e.id} href={e.href} className={clsx("block truncate rounded px-1 py-0.5 text-[11px] text-white", e.done && "opacity-50 line-through")} style={{ background: e.color ?? "#6366f1" }} title={e.label}>
                      {e.label}
                    </Link>
                  ))}
                  {(byDay.get(c)?.length ?? 0) > 4 && <p className="px-1 text-[11px] text-slate-500">+{(byDay.get(c)?.length ?? 0) - 4} more</p>}
                </div>
              </>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

export type Bar = { id: string; label: string; sub?: string; start: Date; end: Date; color: string; href: string; done?: boolean };

/** Simple Gantt / timeline. */
export function Timeline({ bars, days = 42, from }: { bars: Bar[]; days?: number; from?: Date }) {
  const start = from ?? new Date(nowMs() - 7 * 86400000);
  start.setHours(0, 0, 0, 0);
  const end = new Date(start.getTime() + days * 86400000);
  const pct = (d: Date) => Math.max(0, Math.min(100, ((d.getTime() - start.getTime()) / (end.getTime() - start.getTime())) * 100));
  const weeks = Array.from({ length: Math.ceil(days / 7) }, (_, i) => new Date(start.getTime() + i * 7 * 86400000));
  const todayPct = pct(new Date());
  if (!bars.length) return <p className="p-6 text-center text-sm text-slate-500">Nothing with dates to show. Add start and due dates to see the timeline.</p>;
  return (
    <div className="overflow-x-auto">
      <div className="min-w-[760px]">
        <div className="flex border-b border-slate-100 text-[11px] text-slate-500 dark:border-slate-800">
          <div className="w-56 shrink-0 px-3 py-1.5">Item</div>
          <div className="relative flex-1">
            {weeks.map((w, i) => (
              <span key={i} className="absolute top-1.5" style={{ left: `${(i * 7 * 100) / days}%` }}>
                {w.toLocaleDateString("en-GB", { day: "2-digit", month: "short" })}
              </span>
            ))}
          </div>
        </div>
        {bars.map((b) => {
          const l = pct(b.start);
          const r = pct(new Date(Math.max(b.end.getTime(), b.start.getTime() + 86400000)));
          return (
            <div key={b.id} className="flex items-center border-b border-slate-50 text-sm dark:border-slate-800/60">
              <div className="w-56 shrink-0 truncate px-3 py-1.5">
                <Link href={b.href} className={clsx("hover:underline", b.done && "text-slate-400 line-through")}>
                  {b.label}
                </Link>
                {b.sub && <p className="truncate text-[11px] text-slate-500">{b.sub}</p>}
              </div>
              <div className="relative h-8 flex-1">
                <div className="absolute inset-y-0 border-l border-dashed border-rose-400" style={{ left: `${todayPct}%` }} />
                {r > 0 && l < 100 && <div className={clsx("absolute top-2 h-4 rounded", b.done && "opacity-40")} style={{ left: `${l}%`, width: `${Math.max(r - l, 1)}%`, background: b.color }} title={`${b.start.toDateString()} → ${b.end.toDateString()}`} />}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
