import "server-only";
import { unstable_rethrow } from "next/navigation";
import { ZodError } from "zod";

export type ActionState = { ok?: boolean; error?: string; message?: string; at?: number } | undefined;

/**
 * Wrap a server action body so thrown errors become a friendly { error } result
 * (redirect()/notFound() are re-thrown so Next.js can handle them).
 */
export async function run(fn: () => Promise<string | void>): Promise<ActionState> {
  try {
    const message = await fn();
    return { ok: true, message: message || undefined, at: Date.now() };
  } catch (e) {
    unstable_rethrow(e);
    if (e instanceof ZodError) {
      const first = e.issues[0];
      return { ok: false, error: first ? `${first.path.join(".") || "Field"}: ${first.message}` : "Invalid input", at: Date.now() };
    }
    console.error("[action]", e);
    return { ok: false, error: e instanceof Error ? e.message : "Something went wrong", at: Date.now() };
  }
}

// FormData helpers -----------------------------------------------------------
export function str(fd: FormData, key: string): string {
  const v = fd.get(key);
  return typeof v === "string" ? v.trim() : "";
}
export function optStr(fd: FormData, key: string): string | null {
  const v = str(fd, key);
  return v === "" ? null : v;
}
export function numVal(fd: FormData, key: string, def = 0): number {
  const v = str(fd, key);
  if (v === "") return def;
  const n = Number(v);
  if (!Number.isFinite(n)) throw new Error(`${key} must be a number`);
  return n;
}
export function optNum(fd: FormData, key: string): number | null {
  const v = str(fd, key);
  if (v === "") return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}
export function bool(fd: FormData, key: string): boolean {
  const v = fd.get(key);
  return v === "on" || v === "true" || v === "1";
}
/** Parse a YYYY-MM-DD from a date input as midnight in Dhaka (UTC+6) -> stored as UTC. */
export function dateVal(fd: FormData, key: string): Date | null {
  const v = str(fd, key);
  if (!v) return null;
  if (/^\d{4}-\d{2}-\d{2}$/.test(v)) return new Date(`${v}T00:00:00+06:00`);
  const d = new Date(v);
  return isNaN(d.getTime()) ? null : d;
}
export function required(v: string, label: string) {
  if (!v) throw new Error(`${label} is required`);
  return v;
}
export function oneOf<T extends string>(v: string, allowed: readonly T[], def: T): T {
  return (allowed as readonly string[]).includes(v) ? (v as T) : def;
}
