"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { requireStaff } from "@/lib/auth";
import { run, str, required, oneOf, bool, type ActionState } from "@/lib/action";
import { clientUserIds, logActivity, notify, staffIds } from "@/lib/events";
import { filesFrom, saveUploads } from "@/lib/storage";

const refresh = () => revalidatePath("/", "layout");
const PRIORITY = ["LOW", "NORMAL", "HIGH", "URGENT"] as const;

export async function createTicketStaffAction(_p: ActionState, fd: FormData): Promise<ActionState> {
  let dest = "";
  const res = await run(async () => {
    const s = await requireStaff();
    const clientId = str(fd, "clientId") || null;
    if (clientId && !(await db.client.findFirst({ where: { id: clientId, workspaceId: s.workspaceId } }))) throw new Error("Client not found");
    const projectId = str(fd, "projectId") || null;
    if (projectId && !(await db.project.findFirst({ where: { id: projectId, workspaceId: s.workspaceId } }))) throw new Error("Project not found");
    const assigneeId = str(fd, "assigneeId") || null;
    if (assigneeId && !(await db.user.findFirst({ where: { id: assigneeId, workspaceId: s.workspaceId, kind: "STAFF" } }))) throw new Error("Assignee not found");
    const t = await db.$transaction(async (tx) => {
      const ws = await tx.workspace.update({ where: { id: s.workspaceId }, data: { nextTicketNumber: { increment: 1 } } });
      return tx.ticket.create({
        data: {
          workspaceId: s.workspaceId,
          number: ws.nextTicketNumber - 1,
          clientId,
          projectId,
          assigneeId,
          subject: required(str(fd, "subject"), "Subject"),
          priority: oneOf(str(fd, "priority"), PRIORITY, "NORMAL"),
          createdById: s.user.id,
          lastReplyAt: new Date(),
          replies: { create: { userId: s.user.id, body: required(str(fd, "body"), "Message") } },
        },
      });
    });
    await saveUploads(filesFrom(fd), { workspaceId: s.workspaceId, uploadedById: s.user.id, ticketId: t.id, clientId, visibleToClient: true });
    await notify({ userIds: [assigneeId, ...(await clientUserIds(clientId))], actorId: s.user.id, workspaceId: s.workspaceId, title: `Ticket #${t.number}: ${t.subject}`, link: `/app/tickets/${t.id}`, email: true });
    dest = `/app/tickets/${t.id}`;
  });
  if (res?.ok && dest) {
    refresh();
    redirect(dest);
  }
  return res;
}

export async function replyTicketStaffAction(_p: ActionState, fd: FormData): Promise<ActionState> {
  return run(async () => {
    const s = await requireStaff();
    const t = await db.ticket.findFirst({ where: { id: str(fd, "ticketId"), workspaceId: s.workspaceId } });
    if (!t) throw new Error("Ticket not found");
    const internal = bool(fd, "isInternal");
    const body = required(str(fd, "body"), "Reply");
    await db.ticketReply.create({ data: { ticketId: t.id, userId: s.user.id, body, isInternal: internal } });
    await saveUploads(filesFrom(fd), { workspaceId: s.workspaceId, uploadedById: s.user.id, ticketId: t.id, clientId: t.clientId, visibleToClient: !internal });
    const newStatus = oneOf(str(fd, "status"), ["OPEN", "PENDING", "CLOSED"] as const, internal ? t.status : "PENDING");
    await db.ticket.update({
      where: { id: t.id },
      data: {
        status: newStatus,
        closedAt: newStatus === "CLOSED" ? new Date() : null,
        ...(internal ? {} : { lastReplyAt: new Date(), firstResponseAt: t.firstResponseAt ?? new Date() }),
      },
    });
    if (!internal) {
      await notify({ userIds: await clientUserIds(t.clientId), workspaceId: s.workspaceId, title: `Reply on ticket #${t.number}: ${t.subject}`, body: body.slice(0, 200), link: `/portal/tickets/${t.id}`, email: true });
    }
    await notify({ userIds: [t.assigneeId], actorId: s.user.id, workspaceId: s.workspaceId, title: `${s.user.name} replied on #${t.number}`, link: `/app/tickets/${t.id}` });
    refresh();
  });
}

export async function updateTicketAction(_p: ActionState, fd: FormData): Promise<ActionState> {
  return run(async () => {
    const s = await requireStaff();
    const t = await db.ticket.findFirst({ where: { id: str(fd, "id"), workspaceId: s.workspaceId } });
    if (!t) throw new Error("Ticket not found");
    const assigneeId = fd.has("assigneeId") ? str(fd, "assigneeId") || null : t.assigneeId;
    if (assigneeId && !(await db.user.findFirst({ where: { id: assigneeId, workspaceId: s.workspaceId, kind: "STAFF" } }))) throw new Error("Assignee not found");
    const status = fd.has("status") ? oneOf(str(fd, "status"), ["OPEN", "PENDING", "CLOSED"] as const, t.status) : t.status;
    await db.ticket.update({
      where: { id: t.id },
      data: {
        assigneeId,
        status,
        priority: fd.has("priority") ? oneOf(str(fd, "priority"), PRIORITY, t.priority) : t.priority,
        closedAt: status === "CLOSED" ? (t.closedAt ?? new Date()) : null,
      },
    });
    if (assigneeId && assigneeId !== t.assigneeId) {
      await notify({ userIds: [assigneeId], actorId: s.user.id, workspaceId: s.workspaceId, title: `Ticket #${t.number} assigned to you`, link: `/app/tickets/${t.id}`, email: true });
    }
    if (status !== t.status) {
      await logActivity({ workspaceId: s.workspaceId, userId: s.user.id, action: "ticket.status", entityType: "ticket", entityId: t.id, message: `set ticket #${t.number} to ${status.toLowerCase()}` });
    }
    refresh();
  });
}

export async function deleteTicketAction(_p: ActionState, fd: FormData): Promise<ActionState> {
  const res = await run(async () => {
    const s = await requireStaff();
    if (!["OWNER", "ADMIN"].includes(s.user.role ?? "")) throw new Error("Only admins can delete tickets.");
    await db.ticket.deleteMany({ where: { id: str(fd, "id"), workspaceId: s.workspaceId } });
  });
  if (res?.ok) {
    refresh();
    redirect("/app/tickets");
  }
  return res;
}

// ---------------------------------------------------------------- messages
export async function sendMessageStaffAction(_p: ActionState, fd: FormData): Promise<ActionState> {
  return run(async () => {
    const s = await requireStaff();
    const c = await db.conversation.findFirst({ where: { id: str(fd, "conversationId"), workspaceId: s.workspaceId } });
    if (!c) throw new Error("Conversation not found");
    const body = str(fd, "body");
    const files = filesFrom(fd).filter((f) => f.size > 0);
    if (!body && !files.length) throw new Error("Write a message or attach a file.");
    const m = await db.message.create({ data: { conversationId: c.id, userId: s.user.id, body } });
    await saveUploads(files, { workspaceId: s.workspaceId, uploadedById: s.user.id, messageId: m.id, clientId: c.clientId, projectId: c.projectId, visibleToClient: c.type !== "TEAM" });
    await db.conversation.update({ where: { id: c.id }, data: { lastMessageAt: new Date() } });
    await db.conversationRead.upsert({
      where: { conversationId_userId: { conversationId: c.id, userId: s.user.id } },
      create: { conversationId: c.id, userId: s.user.id, lastReadAt: new Date() },
      update: { lastReadAt: new Date() },
    });
    if (c.type !== "TEAM") {
      await notify({ userIds: await clientUserIds(c.clientId), workspaceId: s.workspaceId, title: `New message from ${s.workspace.name}`, body: body.slice(0, 200), link: `/portal/messages?c=${c.id}` });
    } else {
      await notify({ userIds: await staffIds(s.workspaceId), actorId: s.user.id, workspaceId: s.workspaceId, title: `${s.user.name} in #${c.title}`, body: body.slice(0, 200), link: `/app/messages?c=${c.id}` });
    }
    refresh();
  });
}

export async function createTeamChannelAction(_p: ActionState, fd: FormData): Promise<ActionState> {
  let dest = "";
  const res = await run(async () => {
    const s = await requireStaff();
    const c = await db.conversation.create({ data: { workspaceId: s.workspaceId, type: "TEAM", title: required(str(fd, "title"), "Channel name") } });
    dest = `/app/messages?c=${c.id}`;
  });
  if (res?.ok && dest) {
    refresh();
    redirect(dest);
  }
  return res;
}
