"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { createSession, destroySession, hashPassword, homeFor, requireSuper } from "@/lib/auth";
import { run, str, required, numVal, dateVal, oneOf, bool, type ActionState } from "@/lib/action";
import { slugify } from "@/lib/format";
import { runRenewals } from "@/lib/billing";

const refresh = () => revalidatePath("/", "layout");

export async function createWorkspaceAction(_p: ActionState, fd: FormData): Promise<ActionState> {
  return run(async () => {
    await requireSuper();
    const name = required(str(fd, "name"), "Workspace name");
    const ownerName = required(str(fd, "ownerName"), "Owner name");
    const ownerEmail = required(str(fd, "ownerEmail").toLowerCase(), "Owner email");
    const password = str(fd, "password");
    if (password.length < 8) throw new Error("Password must be at least 8 characters.");
    if (await db.user.findUnique({ where: { email: ownerEmail } })) throw new Error("That email is already used by another account.");
    let slug = slugify(str(fd, "slug") || name) || "workspace";
    if (await db.workspace.findUnique({ where: { slug } })) slug = `${slug}-${Math.random().toString(36).slice(2, 6)}`;
    const status = oneOf(str(fd, "status"), ["TRIAL", "ACTIVE", "SUSPENDED"] as const, "ACTIVE");
    await db.$transaction(async (tx) => {
      const ws = await tx.workspace.create({
        data: {
          name,
          slug,
          status,
          planId: str(fd, "planId") || null,
          currency: str(fd, "currency") || "BDT",
          trialEndsAt: dateVal(fd, "trialEndsAt"),
          paidUntil: dateVal(fd, "paidUntil"),
        },
      });
      await tx.user.create({
        data: { name: ownerName, email: ownerEmail, passwordHash: await hashPassword(password), kind: "STAFF", role: "OWNER", workspaceId: ws.id },
      });
    });
    refresh();
    return "Workspace created.";
  });
}

export async function updateWorkspaceAction(_p: ActionState, fd: FormData): Promise<ActionState> {
  return run(async () => {
    await requireSuper();
    const id = required(str(fd, "id"), "id");
    await db.workspace.update({
      where: { id },
      data: {
        name: required(str(fd, "name"), "Name"),
        status: oneOf(str(fd, "status"), ["TRIAL", "ACTIVE", "SUSPENDED"] as const, "ACTIVE"),
        planId: str(fd, "planId") || null,
        trialEndsAt: dateVal(fd, "trialEndsAt"),
        paidUntil: dateVal(fd, "paidUntil"),
        billingNote: str(fd, "billingNote") || null,
      },
    });
    refresh();
    return "Saved.";
  });
}

export async function deleteWorkspaceAction(_p: ActionState, fd: FormData): Promise<ActionState> {
  const res = await run(async () => {
    await requireSuper();
    const id = required(str(fd, "id"), "id");
    if (str(fd, "confirm") !== "DELETE") throw new Error('Type DELETE to confirm.');
    await db.workspace.delete({ where: { id } });
  });
  if (res?.ok) {
    refresh();
    redirect("/super/workspaces");
  }
  return res;
}

export async function savePlanAction(_p: ActionState, fd: FormData): Promise<ActionState> {
  return run(async () => {
    await requireSuper();
    const id = str(fd, "id");
    const data = {
      name: required(str(fd, "name"), "Plan name"),
      description: str(fd, "description") || null,
      priceMonthly: numVal(fd, "priceMonthly"),
      currency: str(fd, "currency") || "BDT",
      maxUsers: numVal(fd, "maxUsers", 5),
      maxClients: numVal(fd, "maxClients", 50),
      maxProjects: numVal(fd, "maxProjects", 50),
      maxStorageMb: numVal(fd, "maxStorageMb", 1024),
      sortOrder: numVal(fd, "sortOrder", 0),
      isActive: bool(fd, "isActive"),
    };
    if (id) await db.plan.update({ where: { id }, data });
    else await db.plan.create({ data });
    refresh();
    return "Plan saved.";
  });
}

export async function deletePlanAction(_p: ActionState, fd: FormData): Promise<ActionState> {
  return run(async () => {
    await requireSuper();
    await db.plan.delete({ where: { id: str(fd, "id") } });
    refresh();
  });
}

export async function impersonateAction(_p: ActionState, fd: FormData): Promise<ActionState> {
  let dest = "/";
  const res = await run(async () => {
    const s = await requireSuper();
    const user = await db.user.findUnique({ where: { id: str(fd, "userId") } });
    if (!user || user.kind === "SUPER_ADMIN") throw new Error("User not found");
    await destroySession();
    await createSession(user.id, s.user.id);
    dest = homeFor(user.kind);
  });
  if (res?.ok) {
    refresh();
    redirect(dest);
  }
  return res;
}

export async function superResetPasswordAction(_p: ActionState, fd: FormData): Promise<ActionState> {
  return run(async () => {
    await requireSuper();
    const pw = str(fd, "password");
    if (pw.length < 8) throw new Error("Password must be at least 8 characters.");
    await db.user.update({ where: { id: str(fd, "userId") }, data: { passwordHash: await hashPassword(pw) } });
    await db.session.deleteMany({ where: { userId: str(fd, "userId") } });
    return "Password reset.";
  });
}

export async function toggleUserActiveAction(_p: ActionState, fd: FormData): Promise<ActionState> {
  return run(async () => {
    await requireSuper();
    const u = await db.user.findUnique({ where: { id: str(fd, "userId") } });
    if (!u || u.kind === "SUPER_ADMIN") throw new Error("User not found");
    await db.user.update({ where: { id: u.id }, data: { isActive: !u.isActive } });
    if (u.isActive) await db.session.deleteMany({ where: { userId: u.id } });
    refresh();
  });
}

export async function createSuperAdminAction(_p: ActionState, fd: FormData): Promise<ActionState> {
  return run(async () => {
    await requireSuper();
    const email = required(str(fd, "email").toLowerCase(), "Email");
    const pw = str(fd, "password");
    if (pw.length < 8) throw new Error("Password must be at least 8 characters.");
    if (await db.user.findUnique({ where: { email } })) throw new Error("Email already used.");
    await db.user.create({ data: { email, name: required(str(fd, "name"), "Name"), passwordHash: await hashPassword(pw), kind: "SUPER_ADMIN" } });
    refresh();
    return "Super admin added.";
  });
}

export async function runAllRenewalsAction(): Promise<ActionState> {
  return run(async () => {
    await requireSuper();
    const n = await runRenewals();
    refresh();
    return `${n} renewal invoice(s) created.`;
  });
}

