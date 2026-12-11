import "server-only";
import { cache } from "react";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { createHash, randomBytes } from "node:crypto";
import bcrypt from "bcryptjs";
import { db } from "./db";
import type { StaffRole } from "@/generated/prisma/client";

export const SESSION_COOKIE = "clientos_session";
const SESSION_DAYS = 30;

export async function hashPassword(pw: string) {
  return bcrypt.hash(pw, 10);
}
export async function verifyPassword(pw: string, hash: string) {
  return bcrypt.compare(pw, hash);
}

function sha256(s: string) {
  return createHash("sha256").update(s).digest("hex");
}

function secureCookie() {
  if (process.env.COOKIE_SECURE) return process.env.COOKIE_SECURE === "true";
  return (process.env.APP_URL || "").startsWith("https://");
}

export async function createSession(userId: string, impersonatorId?: string | null) {
  const token = randomBytes(32).toString("hex");
  const h = await headers();
  const expiresAt = new Date(Date.now() + SESSION_DAYS * 86400000);
  await db.session.create({
    data: {
      tokenHash: sha256(token),
      userId,
      impersonatorId: impersonatorId ?? null,
      expiresAt,
      userAgent: h.get("user-agent")?.slice(0, 500) ?? null,
      ip: (h.get("x-forwarded-for") || "").split(",")[0]?.trim() || null,
    },
  });
  const c = await cookies();
  c.set(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: secureCookie(),
    path: "/",
    expires: expiresAt,
  });
}

export async function destroySession() {
  const c = await cookies();
  const token = c.get(SESSION_COOKIE)?.value;
  if (token) await db.session.deleteMany({ where: { tokenHash: sha256(token) } });
  c.delete(SESSION_COOKIE);
}

export const getSession = cache(async () => {
  const c = await cookies();
  const token = c.get(SESSION_COOKIE)?.value;
  if (!token) return null;
  const session = await db.session.findUnique({
    where: { tokenHash: sha256(token) },
    include: {
      user: { include: { workspace: { include: { plan: true } }, client: true } },
      impersonator: { select: { id: true, name: true, kind: true } },
    },
  });
  if (!session || session.expiresAt < new Date()) return null;
  const { user } = session;
  if (!user.isActive) return null;
  if (user.kind !== "SUPER_ADMIN") {
    if (!user.workspace) return null;
    // Suspended workspaces are locked, except while the super admin is looking around.
    if (user.workspace.status === "SUSPENDED" && session.impersonator?.kind !== "SUPER_ADMIN") return null;
  }
  return session;
});

export type SessionData = NonNullable<Awaited<ReturnType<typeof getSession>>>;
export type SessionUser = SessionData["user"];

export async function requireUser() {
  const s = await getSession();
  if (!s) redirect("/login");
  return s;
}

export function homeFor(kind: string) {
  if (kind === "SUPER_ADMIN") return "/super";
  if (kind === "CLIENT") return "/portal";
  return "/app";
}

export async function requireSuper() {
  const s = await requireUser();
  if (s.user.kind !== "SUPER_ADMIN") redirect(homeFor(s.user.kind));
  return s;
}

/** Staff member of a workspace. Returns the session plus workspaceId shortcut. */
export async function requireStaff(roles?: StaffRole[]) {
  const s = await requireUser();
  if (s.user.kind !== "STAFF" || !s.user.workspaceId || !s.user.workspace) redirect(homeFor(s.user.kind));
  if (roles && (!s.user.role || !roles.includes(s.user.role))) redirect("/app?denied=1");
  return { ...s, workspaceId: s.user.workspaceId, workspace: s.user.workspace };
}

export async function requireClient() {
  const s = await requireUser();
  if (s.user.kind !== "CLIENT" || !s.user.clientId || !s.user.workspaceId || !s.user.workspace) redirect(homeFor(s.user.kind));
  return { ...s, workspaceId: s.user.workspaceId, clientId: s.user.clientId, workspace: s.user.workspace };
}

// ---------------------------------------------------------------------------
// Permissions
// ---------------------------------------------------------------------------
export type Permission =
  | "finance" // invoices, payments, subscriptions, expenses, revenue reports
  | "settings" // workspace settings
  | "team" // invite/remove staff
  | "clients.manage" // create/edit/delete clients, portal users
  | "projects.manage" // create/edit/delete projects
  | "leads"
  | "services.manage"
  | "delete";

const ROLE_PERMS: Record<StaffRole, Permission[]> = {
  OWNER: ["finance", "settings", "team", "clients.manage", "projects.manage", "leads", "services.manage", "delete"],
  ADMIN: ["finance", "settings", "team", "clients.manage", "projects.manage", "leads", "services.manage", "delete"],
  MANAGER: ["clients.manage", "projects.manage", "leads", "services.manage"],
  MEMBER: [],
};

export function can(role: StaffRole | null | undefined, perm: Permission) {
  if (!role) return false;
  return ROLE_PERMS[role].includes(perm);
}

export async function requirePermission(perm: Permission) {
  const s = await requireStaff();
  if (!can(s.user.role, perm)) throw new Error("You don't have permission to do that.");
  return s;
}
