// Formatting helpers (safe for server and client)

export const DEFAULT_TZ = "Asia/Dhaka";

export function num(v: unknown): number {
  if (v === null || v === undefined || v === "") return 0;
  if (typeof v === "number") return v;
  if (typeof v === "bigint") return Number(v);
  if (typeof v === "object" && v !== null && "toNumber" in v && typeof (v as { toNumber: () => number }).toNumber === "function") {
    return (v as { toNumber: () => number }).toNumber();
  }
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
}

const CURRENCY_SYMBOLS: Record<string, string> = {
  BDT: "৳",
  USD: "$",
  EUR: "€",
  GBP: "£",
  INR: "₹",
  AED: "AED ",
  CAD: "CA$",
  AUD: "A$",
};

export function money(v: unknown, currency = "BDT"): string {
  const n = num(v);
  const sym = CURRENCY_SYMBOLS[currency] ?? `${currency} `;
  const s = Math.abs(n).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  return `${n < 0 ? "-" : ""}${sym}${s}`;
}

export function fmtDate(d: Date | string | null | undefined, tz = DEFAULT_TZ): string {
  if (!d) return "—";
  const date = typeof d === "string" ? new Date(d) : d;
  return date.toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric", timeZone: tz });
}

export function fmtDateTime(d: Date | string | null | undefined, tz = DEFAULT_TZ): string {
  if (!d) return "—";
  const date = typeof d === "string" ? new Date(d) : d;
  return date.toLocaleString("en-GB", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit", hour12: true, timeZone: tz });
}

/** YYYY-MM-DD for <input type="date"> */
export function toInputDate(d: Date | string | null | undefined, tz = DEFAULT_TZ): string {
  if (!d) return "";
  const date = typeof d === "string" ? new Date(d) : d;
  return date.toLocaleDateString("en-CA", { timeZone: tz });
}

export function timeAgo(d: Date | string): string {
  const date = typeof d === "string" ? new Date(d) : d;
  const s = Math.round((Date.now() - date.getTime()) / 1000);
  if (s < 60) return "just now";
  const m = Math.round(s / 60);
  if (m < 60) return `${m}m ago`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h}h ago`;
  const days = Math.round(h / 24);
  if (days < 30) return `${days}d ago`;
  return fmtDate(date);
}

export function minutesToHours(min: number): string {
  const h = Math.floor(min / 60);
  const m = Math.round(min % 60);
  return `${h}h ${m.toString().padStart(2, "0")}m`;
}

export function dueLabel(due: Date | null | undefined, done = false): { text: string; tone: "red" | "amber" | "gray" } | null {
  if (!due) return null;
  if (done) return { text: fmtDate(due), tone: "gray" };
  const ms = new Date(due).getTime() - Date.now();
  const days = Math.ceil(ms / 86400000);
  if (days < 0) return { text: `${Math.abs(days)}d late`, tone: "red" };
  if (days === 0) return { text: "Due today", tone: "amber" };
  if (days <= 3) return { text: `Due in ${days}d`, tone: "amber" };
  return { text: fmtDate(due), tone: "gray" };
}

export function initials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]!.toUpperCase())
    .join("");
}

export function humanize(s: string): string {
  return s
    .toLowerCase()
    .split("_")
    .map((w) => w[0]!.toUpperCase() + w.slice(1))
    .join(" ");
}

export function slugify(s: string): string {
  return s
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48);
}

/** Current time in ms. Server components render once per request, so reading the clock here is fine. */
export function nowMs(): number {
  return Date.now();
}
