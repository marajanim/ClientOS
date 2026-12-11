"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { createSession, destroySession, hashPassword, requirePermission } from "@/lib/auth";
import { run, str, required, numVal, optNum, oneOf, type ActionState } from "@/lib/action";
import { assertLimit } from "@/lib/limits";
import { logActivity } from "@/lib/events";
import { sendMail, appUrl } from "@/lib/mail";

const refresh = () => revalidatePath("/", "layout");
const COLORS = ["#6366f1", "#0ea5e9", "#10b981", "#f59e0b", "#ef4444", "#8b5cf6", "#ec4899", "#14b8a6"];

export async function updateWorkspaceSettingsAction(_p: ActionState, fd: FormData): Promise<ActionState> {
  return run(async () => {
    const s = await requirePermission("settings");
    await db.workspace.update({
      where: { id: s.workspaceId },
      data: {
        name: required(str(fd, "name"), "Business name"),
        email: str(fd, "email") || null,
        phone: str(fd, "phone") || null,
        website: str(fd, "website") || null,
        address: str(fd, "address") || null,
        logoUrl: str(fd, "logoUrl") || null,
        brandColor: /^#[0-9a-fA-F]{6}$/.test(str(fd, "brandColor")) ? str(fd, "brandColor") : "#4f46e5",
        currency: (str(fd, "currency") || "BDT").toUpperCase().slice(0, 8),
        timezone: str(fd, "timezone") || "Asia/Dhaka",
        taxName: str(fd, "taxName") || "VAT",
        taxRate: numVal(fd, "taxRate", 0),
        invoicePrefix: str(fd, "invoicePrefix") || "INV-",
        quotePrefix: str(fd, "quotePrefix") || "QT-",
        invoiceFooter: str(fd, "invoiceFooter") || null,
        paymentInfo: str(fd, "paymentInfo") || null,
        portalWelcome: str(fd, "portalWelcome") || null,
      },
    });
    refresh();
    return "Settings saved.";
  });
}

export async function inviteMemberAction(_p: ActionState, fd: FormData): Promise<ActionState> {
  return run(async () => {
    const s = await requirePermission("team");
    await assertLimit(s.workspaceId, "users");
    const email = required(str(fd, "email").toLowerCase(), "Email");
    const name = required(str(fd, "name"), "Name");
    const password = str(fd, "password");
    if (password.length < 8) throw new Error("Password must be at least 8 characters.");
    if (await db.user.findUnique({ where: { email } })) throw new Error("That email already has an account.");
    let role = oneOf(str(fd, "role"), ["OWNER", "ADMIN", "MANAGER", "MEMBER"] as const, "MEMBER");
    if (role === "OWNER" && s.user.role !== "OWNER") role = "ADMIN";
    const count = await db.user.count({ where: { workspaceId: s.workspaceId } });
    const u = await db.user.create({
      data: {
        email,
        name,
        title: str(fd, "title") || null,
        role,
        kind: "STAFF",
        workspaceId: s.workspaceId,
        passwordHash: await hashPassword(password),
        avatarColor: COLORS[count % COLORS.length],
        capacity: numVal(fd, "capacity", 8),
        hourlyRate: optNum(fd, "hourlyRate"),
      },
    });
    await logActivity({ workspaceId: s.workspaceId, userId: s.user.id, action: "team.invite", entityType: "user", entityId: u.id, message: `added ${name} to the team` });
    await sendMail({
      to: email,
      subject: `You were added to ${s.workspace.name} on ClientOS`,
      text: `Hi ${name},\n\n${s.user.name} added you to ${s.workspace.name}.\nSign in: ${appUrl("/login")}\nEmail: ${email}\nPassword: the one ${s.user.name} shared with you. Please change it after signing in.`,
    });
    refresh();
    return "Team member added.";
  });
}

export async function updateMemberAction(_p: ActionState, fd: FormData): Promise<ActionState> {
  return run(async () => {
    const s = await requirePermission("team");
    const id = str(fd, "id");
    const m = await db.user.findFirst({ where: { id, workspaceId: s.workspaceId, kind: "STAFF" } });
    if (!m) throw new Error("Member not found");
    let role = oneOf(str(fd, "role"), ["OWNER", "ADMIN", "MANAGER", "MEMBER"] as const, m.role ?? "MEMBER");
    if (m.role === "OWNER" && s.user.role !== "OWNER") throw new Error("Only an owner can change another owner.");
    if (role === "OWNER" && s.user.role !== "OWNER") role = m.role ?? "MEMBER";
    if (m.role === "OWNER" && role !== "OWNER") {
      const owners = await db.user.count({ where: { workspaceId: s.workspaceId, role: "OWNER", isActive: true } });
      if (owners <= 1) throw new Error("The workspace needs at least one owner.");
    }
    const pw = str(fd, "password");
    await db.user.update({
      where: { id },
      data: {
        name: str(fd, "name") || m.name,
        title: str(fd, "title") || null,
        role,
        capacity: numVal(fd, "capacity", m.capacity),
        hourlyRate: optNum(fd, "hourlyRate"),
        isActive: str(fd, "isActive") ? str(fd, "isActive") === "true" : m.isActive,
        ...(pw ? { passwordHash: await hashPassword(pw) } : {}),
      },
    });
    if (pw || str(fd, "isActive") === "false") await db.session.deleteMany({ where: { userId: id } });
    refresh();
    return "Member updated.";
  });
}

export async function removeMemberAction(_p: ActionState, fd: FormData): Promise<ActionState> {
  return run(async () => {
    const s = await requirePermission("team");
    const id = str(fd, "id");
    if (id === s.user.id) throw new Error("You can't remove yourself.");
    const m = await db.user.findFirst({ where: { id, workspaceId: s.workspaceId, kind: "STAFF" } });
    if (!m) throw new Error("Member not found");
    if (m.role === "OWNER" && s.user.role !== "OWNER") throw new Error("Only an owner can remove an owner.");
    await db.user.delete({ where: { id } });
    refresh();
  });
}

export async function markNotificationsReadAction(): Promise<ActionState> {
  return run(async () => {
    const { getSession } = await import("@/lib/auth");
    const s = await getSession();
    if (!s) return;
    await db.notification.updateMany({ where: { userId: s.user.id, readAt: null }, data: { readAt: new Date() } });
    refresh();
  });
}

/** Staff "view portal as this client user". */
export async function viewAsClientAction(_p: ActionState, fd: FormData): Promise<ActionState> {
  const res = await run(async () => {
    const s = await requirePermission("clients.manage");
    if (s.impersonatorId) throw new Error("Leave the current view first.");
    const u = await db.user.findFirst({ where: { id: str(fd, "userId"), workspaceId: s.workspaceId, kind: "CLIENT" } });
    if (!u) throw new Error("Portal user not found");
    await logActivity({ workspaceId: s.workspaceId, userId: s.user.id, action: "client.view_as", entityType: "client", entityId: u.clientId, message: `opened the client portal as ${u.name}` });
    await destroySession();
    await createSession(u.id, s.user.id);
  });
  if (res?.ok) {
    refresh();
    redirect("/portal");
  }
  return res;
}
