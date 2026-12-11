"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { hashPassword, requirePermission, requireStaff } from "@/lib/auth";
import { run, str, required, numVal, optNum, oneOf, bool, dateVal, type ActionState } from "@/lib/action";
import { assertLimit } from "@/lib/limits";
import { logActivity } from "@/lib/events";
import { sendMail, appUrl } from "@/lib/mail";

const refresh = () => revalidatePath("/", "layout");
const CLIENT_STATUS = ["LEAD", "ACTIVE", "VIP", "INACTIVE", "CHURNED"] as const;
const LEAD_STATUS = ["NEW", "CONTACTED", "QUALIFIED", "PROPOSAL", "WON", "LOST"] as const;

// ---------------------------------------------------------------- clients
export async function saveClientAction(_p: ActionState, fd: FormData): Promise<ActionState> {
  let newId = "";
  const res = await run(async () => {
    const s = await requirePermission("clients.manage");
    const id = str(fd, "id");
    const managerId = str(fd, "accountManagerId");
    if (managerId && !(await db.user.findFirst({ where: { id: managerId, workspaceId: s.workspaceId, kind: "STAFF" } }))) throw new Error("Bad account manager");
    const data = {
      name: required(str(fd, "name"), "Client / company name"),
      contactName: str(fd, "contactName") || null,
      email: str(fd, "email").toLowerCase() || null,
      phone: str(fd, "phone") || null,
      website: str(fd, "website") || null,
      address: str(fd, "address") || null,
      status: oneOf(str(fd, "status"), CLIENT_STATUS, "ACTIVE"),
      tags: str(fd, "tags") || null,
      notes: str(fd, "notes") || null,
      accountManagerId: managerId || null,
    };
    if (id) {
      const c = await db.client.findFirst({ where: { id, workspaceId: s.workspaceId } });
      if (!c) throw new Error("Client not found");
      await db.client.update({ where: { id }, data });
      refresh();
      return "Client saved.";
    }
    await assertLimit(s.workspaceId, "clients");
    const c = await db.client.create({ data: { ...data, workspaceId: s.workspaceId } });
    await db.conversation.create({ data: { workspaceId: s.workspaceId, type: "CLIENT", title: c.name, clientId: c.id } });
    await logActivity({ workspaceId: s.workspaceId, userId: s.user.id, action: "client.create", entityType: "client", entityId: c.id, message: `added client ${c.name}` });
    newId = c.id;
  });
  if (res?.ok && newId) {
    refresh();
    redirect(`/app/clients/${newId}`);
  }
  return res;
}

export async function deleteClientAction(_p: ActionState, fd: FormData): Promise<ActionState> {
  const res = await run(async () => {
    const s = await requirePermission("delete");
    const c = await db.client.findFirst({ where: { id: str(fd, "id"), workspaceId: s.workspaceId } });
    if (!c) throw new Error("Client not found");
    await db.client.delete({ where: { id: c.id } });
    await logActivity({ workspaceId: s.workspaceId, userId: s.user.id, action: "client.delete", entityType: "client", message: `deleted client ${c.name}` });
  });
  if (res?.ok) {
    refresh();
    redirect("/app/clients");
  }
  return res;
}

export async function addPortalUserAction(_p: ActionState, fd: FormData): Promise<ActionState> {
  return run(async () => {
    const s = await requirePermission("clients.manage");
    const client = await db.client.findFirst({ where: { id: str(fd, "clientId"), workspaceId: s.workspaceId } });
    if (!client) throw new Error("Client not found");
    const email = required(str(fd, "email").toLowerCase(), "Email");
    const name = required(str(fd, "name"), "Name");
    const pw = str(fd, "password");
    if (pw.length < 8) throw new Error("Password must be at least 8 characters.");
    if (await db.user.findUnique({ where: { email } })) throw new Error("That email already has an account.");
    await db.user.create({
      data: { email, name, kind: "CLIENT", workspaceId: s.workspaceId, clientId: client.id, passwordHash: await hashPassword(pw), avatarColor: "#0ea5e9" },
    });
    const sent = await sendMail({
      to: email,
      subject: `Your client portal at ${s.workspace.name}`,
      text: `Hi ${name},\n\n${s.workspace.name} has opened a client portal for you. You can follow your projects, files, invoices and support tickets there.\n\nSign in: ${appUrl("/login")}\nEmail: ${email}\nPassword: ${pw}\n\nPlease change the password after your first sign in.`,
    });
    await logActivity({ workspaceId: s.workspaceId, userId: s.user.id, action: "client.portal_user", entityType: "client", entityId: client.id, message: `gave portal access to ${name} (${client.name})` });
    refresh();
    return sent ? "Portal user added and emailed." : "Portal user added. Share the login details with them (email is not set up).";
  });
}

export async function removePortalUserAction(_p: ActionState, fd: FormData): Promise<ActionState> {
  return run(async () => {
    const s = await requirePermission("clients.manage");
    const u = await db.user.findFirst({ where: { id: str(fd, "userId"), workspaceId: s.workspaceId, kind: "CLIENT" } });
    if (!u) throw new Error("User not found");
    await db.user.delete({ where: { id: u.id } });
    refresh();
  });
}

export async function resetPortalPasswordAction(_p: ActionState, fd: FormData): Promise<ActionState> {
  return run(async () => {
    const s = await requirePermission("clients.manage");
    const u = await db.user.findFirst({ where: { id: str(fd, "userId"), workspaceId: s.workspaceId, kind: "CLIENT" } });
    if (!u) throw new Error("User not found");
    const pw = str(fd, "password");
    if (pw.length < 8) throw new Error("Password must be at least 8 characters.");
    await db.user.update({ where: { id: u.id }, data: { passwordHash: await hashPassword(pw) } });
    await db.session.deleteMany({ where: { userId: u.id } });
    return "Password reset.";
  });
}

// ---------------------------------------------------------------- leads
export async function saveLeadAction(_p: ActionState, fd: FormData): Promise<ActionState> {
  return run(async () => {
    const s = await requirePermission("leads");
    const id = str(fd, "id");
    const data = {
      name: required(str(fd, "name"), "Name"),
      company: str(fd, "company") || null,
      email: str(fd, "email") || null,
      phone: str(fd, "phone") || null,
      source: str(fd, "source") || null,
      status: oneOf(str(fd, "status"), LEAD_STATUS, "NEW"),
      value: numVal(fd, "value", 0),
      ownerId: str(fd, "ownerId") || null,
      notes: str(fd, "notes") || null,
      nextFollowUp: dateVal(fd, "nextFollowUp"),
    };
    if (data.ownerId && !(await db.user.findFirst({ where: { id: data.ownerId, workspaceId: s.workspaceId } }))) throw new Error("Bad owner");
    if (id) {
      const l = await db.lead.findFirst({ where: { id, workspaceId: s.workspaceId } });
      if (!l) throw new Error("Lead not found");
      await db.lead.update({ where: { id }, data });
    } else {
      await db.lead.create({ data: { ...data, workspaceId: s.workspaceId } });
      await logActivity({ workspaceId: s.workspaceId, userId: s.user.id, action: "lead.create", entityType: "lead", message: `added lead ${data.name}` });
    }
    refresh();
    return "Lead saved.";
  });
}

export async function moveLeadAction(id: string, status: string, index: number) {
  const s = await requireStaff();
  const l = await db.lead.findFirst({ where: { id, workspaceId: s.workspaceId } });
  if (!l) return;
  const st = oneOf(status, LEAD_STATUS, l.status);
  const siblings = await db.lead.findMany({ where: { workspaceId: s.workspaceId, status: st, NOT: { id } }, orderBy: [{ position: "asc" }, { createdAt: "asc" }], select: { id: true } });
  siblings.splice(Math.max(0, Math.min(index, siblings.length)), 0, { id });
  await db.$transaction(siblings.map((x, i) => db.lead.update({ where: { id: x.id }, data: { position: i, ...(x.id === id ? { status: st } : {}) } })));
  refresh();
}

export async function deleteLeadAction(_p: ActionState, fd: FormData): Promise<ActionState> {
  return run(async () => {
    const s = await requirePermission("leads");
    await db.lead.deleteMany({ where: { id: str(fd, "id"), workspaceId: s.workspaceId } });
    refresh();
  });
}

export async function convertLeadAction(_p: ActionState, fd: FormData): Promise<ActionState> {
  let clientId = "";
  const res = await run(async () => {
    const s = await requirePermission("clients.manage");
    const l = await db.lead.findFirst({ where: { id: str(fd, "id"), workspaceId: s.workspaceId } });
    if (!l) throw new Error("Lead not found");
    if (l.clientId) {
      clientId = l.clientId;
      return;
    }
    await assertLimit(s.workspaceId, "clients");
    const c = await db.client.create({
      data: { workspaceId: s.workspaceId, name: l.company || l.name, contactName: l.name, email: l.email, phone: l.phone, status: "ACTIVE", notes: l.notes, accountManagerId: l.ownerId },
    });
    await db.conversation.create({ data: { workspaceId: s.workspaceId, type: "CLIENT", title: c.name, clientId: c.id } });
    await db.lead.update({ where: { id: l.id }, data: { clientId: c.id, status: "WON" } });
    await logActivity({ workspaceId: s.workspaceId, userId: s.user.id, action: "lead.convert", entityType: "client", entityId: c.id, message: `won lead ${l.name} and made them a client` });
    clientId = c.id;
  });
  if (res?.ok && clientId) {
    refresh();
    redirect(`/app/clients/${clientId}`);
  }
  return res;
}

// ---------------------------------------------------------------- services
export async function saveServiceAction(_p: ActionState, fd: FormData): Promise<ActionState> {
  return run(async () => {
    const s = await requirePermission("services.manage");
    const id = str(fd, "id");
    const data = {
      name: required(str(fd, "name"), "Service name"),
      category: str(fd, "category") || null,
      description: str(fd, "description") || null,
      pricingType: oneOf(str(fd, "pricingType"), ["FIXED", "HOURLY", "MONTHLY", "QUOTE"] as const, "FIXED"),
      price: numVal(fd, "price", 0),
      deliveryDays: optNum(fd, "deliveryDays"),
      isActive: bool(fd, "isActive"),
      showInPortal: bool(fd, "showInPortal"),
    };
    if (id) {
      const x = await db.service.findFirst({ where: { id, workspaceId: s.workspaceId } });
      if (!x) throw new Error("Service not found");
      await db.service.update({ where: { id }, data });
    } else {
      await db.service.create({ data: { ...data, workspaceId: s.workspaceId } });
    }
    refresh();
    return "Service saved.";
  });
}

export async function deleteServiceAction(_p: ActionState, fd: FormData): Promise<ActionState> {
  return run(async () => {
    const s = await requirePermission("services.manage");
    await db.service.deleteMany({ where: { id: str(fd, "id"), workspaceId: s.workspaceId } });
    refresh();
  });
}
