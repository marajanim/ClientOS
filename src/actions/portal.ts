"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { requireClient } from "@/lib/auth";
import { run, str, required, oneOf, type ActionState } from "@/lib/action";
import { logActivity, notify, staffIds } from "@/lib/events";
import { filesFrom, saveUploads } from "@/lib/storage";

const refresh = () => revalidatePath("/", "layout");

async function readOnlyGuard(s: Awaited<ReturnType<typeof requireClient>>) {
  if (s.impersonatorId) throw new Error("You are viewing the portal as this client (read-only). Leave the view to make changes.");
}

async function clientProject(s: Awaited<ReturnType<typeof requireClient>>, id: string) {
  const p = await db.project.findFirst({ where: { id, workspaceId: s.workspaceId, clientId: s.clientId } });
  if (!p) throw new Error("Project not found");
  return p;
}

async function teamFor(workspaceId: string, projectOwner?: string | null, manager?: string | null) {
  const ids = [projectOwner, manager].filter((x): x is string => !!x);
  return ids.length ? ids : staffIds(workspaceId, ["OWNER", "ADMIN"]);
}

export async function clientSaveBriefAction(_p: ActionState, fd: FormData): Promise<ActionState> {
  return run(async () => {
    const s = await requireClient();
    await readOnlyGuard(s);
    const p = await clientProject(s, str(fd, "projectId"));
    await db.project.update({ where: { id: p.id }, data: { brief: str(fd, "brief") || null, ...(p.status === "WAITING_CLIENT" ? { status: "IN_PROGRESS" } : {}) } });
    await saveUploads(filesFrom(fd), { workspaceId: s.workspaceId, uploadedById: s.user.id, projectId: p.id, clientId: s.clientId, visibleToClient: true });
    await notify({ userIds: await teamFor(s.workspaceId, p.ownerId, s.user.client?.accountManagerId), workspaceId: s.workspaceId, title: `${s.user.name} updated the brief for ${p.name}`, link: `/app/projects/${p.id}?tab=brief`, email: true });
    refresh();
    return "Thanks! Your requirements were saved.";
  });
}

export async function respondDeliveryAction(_p: ActionState, fd: FormData): Promise<ActionState> {
  return run(async () => {
    const s = await requireClient();
    await readOnlyGuard(s);
    const d = await db.delivery.findFirst({ where: { id: str(fd, "deliveryId"), project: { workspaceId: s.workspaceId, clientId: s.clientId } }, include: { project: true } });
    if (!d) throw new Error("Delivery not found");
    if (d.status !== "PENDING") throw new Error("You already answered this delivery.");
    const decision = oneOf(str(fd, "decision"), ["APPROVED", "REVISION_REQUESTED"] as const, "APPROVED");
    const feedback = str(fd, "feedback");
    if (decision === "REVISION_REQUESTED" && !feedback) throw new Error("Tell us what to change.");
    await db.delivery.update({ where: { id: d.id }, data: { status: decision, clientFeedback: feedback || null, respondedAt: new Date() } });
    if (d.milestoneId) await db.milestone.update({ where: { id: d.milestoneId }, data: { status: decision === "APPROVED" ? "APPROVED" : "REVISION" } });
    let projectStatus: "COMPLETED" | "IN_PROGRESS" | "IN_REVISION" = decision === "APPROVED" ? "COMPLETED" : "IN_REVISION";
    if (decision === "APPROVED") {
      const open = await db.milestone.count({ where: { projectId: d.projectId, status: { not: "APPROVED" } } });
      if (open > 0) projectStatus = "IN_PROGRESS";
    }
    await db.project.update({ where: { id: d.projectId }, data: { status: projectStatus, completedAt: projectStatus === "COMPLETED" ? new Date() : null } });
    if (decision === "REVISION_REQUESTED") {
      await db.task.create({
        data: { workspaceId: s.workspaceId, projectId: d.projectId, title: `Revision: ${d.project.name}`, description: feedback, priority: "HIGH", assigneeId: d.project.ownerId, status: "TODO" },
      });
    }
    await logActivity({ workspaceId: s.workspaceId, userId: s.user.id, action: "delivery.respond", entityType: "project", entityId: d.projectId, message: `${decision === "APPROVED" ? "approved" : "asked for a revision on"} the delivery for ${d.project.name}` });
    await notify({
      userIds: await teamFor(s.workspaceId, d.project.ownerId, s.user.client?.accountManagerId),
      workspaceId: s.workspaceId,
      title: decision === "APPROVED" ? `${s.user.name} approved ${d.project.name} 🎉` : `Revision requested on ${d.project.name}`,
      body: feedback.slice(0, 300),
      link: `/app/projects/${d.projectId}?tab=deliveries`,
      email: true,
    });
    refresh();
    return decision === "APPROVED" ? "Approved. Thank you!" : "Revision request sent to the team.";
  });
}

export async function clientCreateTicketAction(_p: ActionState, fd: FormData): Promise<ActionState> {
  let dest = "";
  const res = await run(async () => {
    const s = await requireClient();
    await readOnlyGuard(s);
    const projectId = str(fd, "projectId") || null;
    if (projectId) await clientProject(s, projectId);
    const t = await db.$transaction(async (tx) => {
      const ws = await tx.workspace.update({ where: { id: s.workspaceId }, data: { nextTicketNumber: { increment: 1 } } });
      return tx.ticket.create({
        data: {
          workspaceId: s.workspaceId,
          number: ws.nextTicketNumber - 1,
          clientId: s.clientId,
          projectId,
          subject: required(str(fd, "subject"), "Subject"),
          priority: oneOf(str(fd, "priority"), ["LOW", "NORMAL", "HIGH", "URGENT"] as const, "NORMAL"),
          createdById: s.user.id,
          assigneeId: s.user.client?.accountManagerId ?? null,
          lastReplyAt: new Date(),
          replies: { create: { userId: s.user.id, body: required(str(fd, "body"), "Message") } },
        },
      });
    });
    await saveUploads(filesFrom(fd), { workspaceId: s.workspaceId, uploadedById: s.user.id, ticketId: t.id, clientId: s.clientId, visibleToClient: true });
    await notify({ userIds: t.assigneeId ? [t.assigneeId] : await staffIds(s.workspaceId, ["OWNER", "ADMIN", "MANAGER"]), workspaceId: s.workspaceId, title: `New ticket #${t.number} from ${s.user.name}`, body: t.subject, link: `/app/tickets/${t.id}`, email: true });
    dest = `/portal/tickets/${t.id}`;
  });
  if (res?.ok && dest) {
    refresh();
    redirect(dest);
  }
  return res;
}

export async function clientReplyTicketAction(_p: ActionState, fd: FormData): Promise<ActionState> {
  return run(async () => {
    const s = await requireClient();
    await readOnlyGuard(s);
    const t = await db.ticket.findFirst({ where: { id: str(fd, "ticketId"), workspaceId: s.workspaceId, clientId: s.clientId } });
    if (!t) throw new Error("Ticket not found");
    const body = required(str(fd, "body"), "Reply");
    await db.ticketReply.create({ data: { ticketId: t.id, userId: s.user.id, body } });
    await saveUploads(filesFrom(fd), { workspaceId: s.workspaceId, uploadedById: s.user.id, ticketId: t.id, clientId: s.clientId, visibleToClient: true });
    // A client reply re-opens the ticket.
    await db.ticket.update({ where: { id: t.id }, data: { status: "OPEN", closedAt: null, lastReplyAt: new Date() } });
    await notify({ userIds: t.assigneeId ? [t.assigneeId] : await staffIds(s.workspaceId, ["OWNER", "ADMIN", "MANAGER"]), workspaceId: s.workspaceId, title: `${s.user.name} replied on #${t.number}`, body: body.slice(0, 200), link: `/app/tickets/${t.id}`, email: true });
    refresh();
  });
}

export async function clientCloseTicketAction(_p: ActionState, fd: FormData): Promise<ActionState> {
  return run(async () => {
    const s = await requireClient();
    await readOnlyGuard(s);
    await db.ticket.updateMany({ where: { id: str(fd, "ticketId"), workspaceId: s.workspaceId, clientId: s.clientId }, data: { status: "CLOSED", closedAt: new Date() } });
    refresh();
  });
}

export async function clientSendMessageAction(_p: ActionState, fd: FormData): Promise<ActionState> {
  return run(async () => {
    const s = await requireClient();
    await readOnlyGuard(s);
    const c = await db.conversation.findFirst({
      where: {
        id: str(fd, "conversationId"),
        workspaceId: s.workspaceId,
        type: { in: ["CLIENT", "PROJECT"] },
        OR: [{ clientId: s.clientId }, { project: { clientId: s.clientId } }],
      },
      include: { project: true },
    });
    if (!c) throw new Error("Conversation not found");
    const body = str(fd, "body");
    const files = filesFrom(fd).filter((f) => f.size > 0);
    if (!body && !files.length) throw new Error("Write a message or attach a file.");
    const m = await db.message.create({ data: { conversationId: c.id, userId: s.user.id, body } });
    await saveUploads(files, { workspaceId: s.workspaceId, uploadedById: s.user.id, messageId: m.id, clientId: s.clientId, projectId: c.projectId, visibleToClient: true });
    await db.conversation.update({ where: { id: c.id }, data: { lastMessageAt: new Date() } });
    await db.conversationRead.upsert({
      where: { conversationId_userId: { conversationId: c.id, userId: s.user.id } },
      create: { conversationId: c.id, userId: s.user.id, lastReadAt: new Date() },
      update: { lastReadAt: new Date() },
    });
    const team = c.project ? await teamFor(s.workspaceId, c.project.ownerId, s.user.client?.accountManagerId) : await teamFor(s.workspaceId, null, s.user.client?.accountManagerId);
    await notify({ userIds: team, workspaceId: s.workspaceId, title: `New message from ${s.user.name}`, body: body.slice(0, 200), link: `/app/messages?c=${c.id}`, email: true });
    refresh();
  });
}

export async function clientUploadAction(_p: ActionState, fd: FormData): Promise<ActionState> {
  return run(async () => {
    const s = await requireClient();
    await readOnlyGuard(s);
    const projectId = str(fd, "projectId") || null;
    if (projectId) await clientProject(s, projectId);
    const saved = await saveUploads(filesFrom(fd), { workspaceId: s.workspaceId, uploadedById: s.user.id, projectId, clientId: s.clientId, visibleToClient: true });
    if (!saved.length) throw new Error("Choose at least one file.");
    await notify({ userIds: await teamFor(s.workspaceId, null, s.user.client?.accountManagerId), workspaceId: s.workspaceId, title: `${s.user.name} uploaded ${saved.length} file(s)`, body: saved.map((f) => f.name).join(", "), link: projectId ? `/app/projects/${projectId}?tab=files` : `/app/clients/${s.clientId}?tab=files` });
    refresh();
    return "Uploaded.";
  });
}

export async function respondQuoteAction(_p: ActionState, fd: FormData): Promise<ActionState> {
  return run(async () => {
    const s = await requireClient();
    await readOnlyGuard(s);
    const q = await db.invoice.findFirst({ where: { id: str(fd, "id"), workspaceId: s.workspaceId, clientId: s.clientId, type: "QUOTE", status: { in: ["SENT", "DRAFT"] } } });
    if (!q) throw new Error("Quote not found or already answered.");
    const decision = oneOf(str(fd, "decision"), ["ACCEPTED", "DECLINED"] as const, "ACCEPTED");
    await db.invoice.update({ where: { id: q.id }, data: { status: decision } });
    await notify({ userIds: await staffIds(s.workspaceId, ["OWNER", "ADMIN"]), workspaceId: s.workspaceId, title: `Quote ${q.number} ${decision.toLowerCase()} by ${s.user.name}`, link: `/app/invoices/${q.id}`, email: true });
    await logActivity({ workspaceId: s.workspaceId, userId: s.user.id, action: "quote.respond", entityType: "invoice", entityId: q.id, message: `${decision.toLowerCase()} quote ${q.number}` });
    refresh();
    return decision === "ACCEPTED" ? "Quote accepted. We'll be in touch!" : "Quote declined.";
  });
}

export async function clientRequestServiceAction(_p: ActionState, fd: FormData): Promise<ActionState> {
  let dest = "";
  const res = await run(async () => {
    const s = await requireClient();
    await readOnlyGuard(s);
    const svc = await db.service.findFirst({ where: { id: str(fd, "serviceId"), workspaceId: s.workspaceId, isActive: true, showInPortal: true } });
    if (!svc) throw new Error("Service not found");
    const details = str(fd, "details");
    const t = await db.$transaction(async (tx) => {
      const ws = await tx.workspace.update({ where: { id: s.workspaceId }, data: { nextTicketNumber: { increment: 1 } } });
      return tx.ticket.create({
        data: {
          workspaceId: s.workspaceId,
          number: ws.nextTicketNumber - 1,
          clientId: s.clientId,
          subject: `Service request: ${svc.name}`,
          createdById: s.user.id,
          assigneeId: s.user.client?.accountManagerId ?? null,
          lastReplyAt: new Date(),
          replies: { create: { userId: s.user.id, body: details || `I'd like to order ${svc.name}.` } },
        },
      });
    });
    await notify({ userIds: await staffIds(s.workspaceId, ["OWNER", "ADMIN", "MANAGER"]), workspaceId: s.workspaceId, title: `${s.user.name} requested ${svc.name}`, link: `/app/tickets/${t.id}`, email: true });
    dest = `/portal/tickets/${t.id}`;
  });
  if (res?.ok && dest) {
    refresh();
    redirect(dest);
  }
  return res;
}
