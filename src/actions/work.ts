"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { can, requirePermission, requireStaff } from "@/lib/auth";
import { run, str, required, numVal, optNum, oneOf, bool, dateVal, type ActionState } from "@/lib/action";
import { assertLimit } from "@/lib/limits";
import { clientUserIds, logActivity, notify } from "@/lib/events";
import { deleteStored, filesFrom, saveUploads } from "@/lib/storage";

const refresh = () => revalidatePath("/", "layout");
const PROJECT_STATUS = ["NOT_STARTED", "IN_PROGRESS", "WAITING_CLIENT", "DELIVERED", "IN_REVISION", "COMPLETED", "CANCELLED"] as const;
const PRIORITY = ["LOW", "NORMAL", "HIGH", "URGENT"] as const;
const TASK_STATUS = ["TODO", "IN_PROGRESS", "REVIEW", "DONE"] as const;

async function wsProject(workspaceId: string, id: string) {
  const p = await db.project.findFirst({ where: { id, workspaceId } });
  if (!p) throw new Error("Project not found");
  return p;
}
async function wsUser(workspaceId: string, id: string | null) {
  if (!id) return null;
  const u = await db.user.findFirst({ where: { id, workspaceId, kind: "STAFF" } });
  if (!u) throw new Error("Team member not found");
  return u;
}
async function wsClient(workspaceId: string, id: string | null) {
  if (!id) return null;
  const c = await db.client.findFirst({ where: { id, workspaceId } });
  if (!c) throw new Error("Client not found");
  return c;
}

// ---------------------------------------------------------------- projects
export async function saveProjectAction(_p: ActionState, fd: FormData): Promise<ActionState> {
  let newId = "";
  const res = await run(async () => {
    const s = await requirePermission("projects.manage");
    const id = str(fd, "id");
    const clientId = str(fd, "clientId") || null;
    await wsClient(s.workspaceId, clientId);
    const ownerId = str(fd, "ownerId") || null;
    await wsUser(s.workspaceId, ownerId);
    const serviceId = str(fd, "serviceId") || null;
    if (serviceId && !(await db.service.findFirst({ where: { id: serviceId, workspaceId: s.workspaceId } }))) throw new Error("Service not found");
    const status = oneOf(str(fd, "status"), PROJECT_STATUS, "NOT_STARTED");
    const data = {
      name: required(str(fd, "name"), "Project name"),
      description: str(fd, "description") || null,
      clientId,
      ownerId,
      serviceId,
      status,
      priority: oneOf(str(fd, "priority"), PRIORITY, "NORMAL"),
      startDate: dateVal(fd, "startDate"),
      dueDate: dateVal(fd, "dueDate"),
      budget: numVal(fd, "budget", 0),
      billingType: oneOf(str(fd, "billingType"), ["FIXED", "HOURLY", "NONE"] as const, "FIXED"),
      hourlyRate: optNum(fd, "hourlyRate"),
      tags: str(fd, "tags") || null,
      color: /^#[0-9a-fA-F]{6}$/.test(str(fd, "color")) ? str(fd, "color") : "#6366f1",
      completedAt: status === "COMPLETED" ? new Date() : null,
    };
    const memberIds = fd.getAll("memberIds").map(String).filter(Boolean);
    const validMembers = await db.user.findMany({ where: { id: { in: memberIds }, workspaceId: s.workspaceId, kind: "STAFF" }, select: { id: true } });
    if (id) {
      const p = await wsProject(s.workspaceId, id);
      await db.project.update({
        where: { id },
        data: { ...data, completedAt: status === "COMPLETED" ? (p.completedAt ?? new Date()) : null },
      });
      if (fd.has("membersSubmitted")) {
        await db.projectMember.deleteMany({ where: { projectId: id } });
        if (validMembers.length) await db.projectMember.createMany({ data: validMembers.map((m) => ({ projectId: id, userId: m.id })) });
      }
      if (p.status !== status) {
        await logActivity({ workspaceId: s.workspaceId, userId: s.user.id, action: "project.status", entityType: "project", entityId: id, message: `moved ${data.name} to ${status.replace("_", " ").toLowerCase()}` });
        await notify({ userIds: await clientUserIds(data.clientId), workspaceId: s.workspaceId, title: `Project update: ${data.name}`, body: `Status is now ${status.replace("_", " ").toLowerCase()}.`, link: `/portal/projects/${id}`, email: true });
      }
      refresh();
      return "Project saved.";
    }
    await assertLimit(s.workspaceId, "projects");
    const p = await db.project.create({
      data: { ...data, workspaceId: s.workspaceId, members: { create: validMembers.map((m) => ({ userId: m.id })) } },
    });
    await db.conversation.create({ data: { workspaceId: s.workspaceId, type: "PROJECT", title: p.name, projectId: p.id, clientId } });
    await logActivity({ workspaceId: s.workspaceId, userId: s.user.id, action: "project.create", entityType: "project", entityId: p.id, message: `created project ${p.name}` });
    await notify({ userIds: [ownerId, ...validMembers.map((m) => m.id)], actorId: s.user.id, workspaceId: s.workspaceId, title: `You were added to ${p.name}`, link: `/app/projects/${p.id}` });
    newId = p.id;
  });
  if (res?.ok && newId) {
    refresh();
    redirect(`/app/projects/${newId}`);
  }
  return res;
}

export async function setProjectStatusAction(_p: ActionState, fd: FormData): Promise<ActionState> {
  return run(async () => {
    const s = await requirePermission("projects.manage");
    const p = await wsProject(s.workspaceId, str(fd, "id"));
    const status = oneOf(str(fd, "status"), PROJECT_STATUS, p.status);
    await db.project.update({ where: { id: p.id }, data: { status, completedAt: status === "COMPLETED" ? new Date() : null } });
    await logActivity({ workspaceId: s.workspaceId, userId: s.user.id, action: "project.status", entityType: "project", entityId: p.id, message: `moved ${p.name} to ${status.replace("_", " ").toLowerCase()}` });
    refresh();
  });
}

export async function deleteProjectAction(_p: ActionState, fd: FormData): Promise<ActionState> {
  const res = await run(async () => {
    const s = await requirePermission("delete");
    const p = await wsProject(s.workspaceId, str(fd, "id"));
    const files = await db.fileAsset.findMany({ where: { projectId: p.id } });
    await db.project.delete({ where: { id: p.id } });
    await Promise.all(files.map((f) => deleteStored(f.storageKey)));
    await logActivity({ workspaceId: s.workspaceId, userId: s.user.id, action: "project.delete", entityType: "project", message: `deleted project ${p.name}` });
  });
  if (res?.ok) {
    refresh();
    redirect("/app/projects");
  }
  return res;
}

export async function saveBriefAction(_p: ActionState, fd: FormData): Promise<ActionState> {
  return run(async () => {
    const s = await requireStaff();
    const p = await wsProject(s.workspaceId, str(fd, "id"));
    await db.project.update({ where: { id: p.id }, data: { brief: str(fd, "brief") || null } });
    refresh();
    return "Brief saved.";
  });
}

// ---------------------------------------------------------------- milestones & deliveries
export async function saveMilestoneAction(_p: ActionState, fd: FormData): Promise<ActionState> {
  return run(async () => {
    const s = await requirePermission("projects.manage");
    const p = await wsProject(s.workspaceId, str(fd, "projectId"));
    const id = str(fd, "id");
    const data = {
      title: required(str(fd, "title"), "Title"),
      description: str(fd, "description") || null,
      dueDate: dateVal(fd, "dueDate"),
      amount: optNum(fd, "amount"),
    };
    if (id) {
      await db.milestone.updateMany({ where: { id, projectId: p.id }, data });
    } else {
      const count = await db.milestone.count({ where: { projectId: p.id } });
      await db.milestone.create({ data: { ...data, projectId: p.id, position: count } });
    }
    refresh();
    return "Milestone saved.";
  });
}

export async function deleteMilestoneAction(_p: ActionState, fd: FormData): Promise<ActionState> {
  return run(async () => {
    const s = await requirePermission("projects.manage");
    const m = await db.milestone.findFirst({ where: { id: str(fd, "id"), project: { workspaceId: s.workspaceId } } });
    if (!m) throw new Error("Milestone not found");
    await db.milestone.delete({ where: { id: m.id } });
    refresh();
  });
}

export async function deliverAction(_p: ActionState, fd: FormData): Promise<ActionState> {
  return run(async () => {
    const s = await requireStaff();
    const p = await wsProject(s.workspaceId, str(fd, "projectId"));
    const milestoneId = str(fd, "milestoneId") || null;
    if (milestoneId && !(await db.milestone.findFirst({ where: { id: milestoneId, projectId: p.id } }))) throw new Error("Milestone not found");
    const d = await db.delivery.create({
      data: { projectId: p.id, milestoneId, message: required(str(fd, "message"), "Delivery message"), createdById: s.user.id },
    });
    await saveUploads(filesFrom(fd), { workspaceId: s.workspaceId, uploadedById: s.user.id, projectId: p.id, clientId: p.clientId, deliveryId: d.id, visibleToClient: true });
    if (milestoneId) await db.milestone.update({ where: { id: milestoneId }, data: { status: "DELIVERED" } });
    await db.project.update({ where: { id: p.id }, data: { status: "DELIVERED" } });
    await logActivity({ workspaceId: s.workspaceId, userId: s.user.id, action: "project.deliver", entityType: "project", entityId: p.id, message: `delivered work on ${p.name}` });
    await notify({ userIds: await clientUserIds(p.clientId), workspaceId: s.workspaceId, title: `New delivery: ${p.name}`, body: "Please review the delivery and approve it or ask for changes.", link: `/portal/projects/${p.id}?tab=deliveries`, email: true });
    refresh();
    return "Delivered. The client can now approve or ask for a revision.";
  });
}

// ---------------------------------------------------------------- tasks
export async function saveTaskAction(_p: ActionState, fd: FormData): Promise<ActionState> {
  return run(async () => {
    const s = await requireStaff();
    const id = str(fd, "id");
    const projectId = str(fd, "projectId") || null;
    if (projectId) await wsProject(s.workspaceId, projectId);
    const assigneeId = str(fd, "assigneeId") || null;
    await wsUser(s.workspaceId, assigneeId);
    const status = oneOf(str(fd, "status"), TASK_STATUS, "TODO");
    const data = {
      title: required(str(fd, "title"), "Task title"),
      description: str(fd, "description") || null,
      projectId,
      assigneeId,
      status,
      priority: oneOf(str(fd, "priority"), PRIORITY, "NORMAL"),
      startDate: dateVal(fd, "startDate"),
      dueDate: dateVal(fd, "dueDate"),
      estimateHours: optNum(fd, "estimateHours"),
      visibleToClient: bool(fd, "visibleToClient"),
    };
    if (id) {
      const t = await db.task.findFirst({ where: { id, workspaceId: s.workspaceId } });
      if (!t) throw new Error("Task not found");
      await db.task.update({ where: { id }, data: { ...data, completedAt: status === "DONE" ? (t.completedAt ?? new Date()) : null } });
      if (assigneeId && assigneeId !== t.assigneeId) {
        await notify({ userIds: [assigneeId], actorId: s.user.id, workspaceId: s.workspaceId, title: `Task assigned: ${data.title}`, link: `/app/tasks/${id}`, email: true });
      }
      refresh();
      return "Task saved.";
    }
    const parentId = str(fd, "parentId") || null;
    if (parentId && !(await db.task.findFirst({ where: { id: parentId, workspaceId: s.workspaceId } }))) throw new Error("Parent task not found");
    const pos = await db.task.count({ where: { workspaceId: s.workspaceId, status } });
    const t = await db.task.create({
      data: { ...data, parentId, workspaceId: s.workspaceId, createdById: s.user.id, position: pos, completedAt: status === "DONE" ? new Date() : null },
    });
    await notify({ userIds: [assigneeId], actorId: s.user.id, workspaceId: s.workspaceId, title: `Task assigned: ${t.title}`, link: `/app/tasks/${t.id}`, email: true });
    refresh();
    return "Task added.";
  });
}

export async function setTaskStatusAction(_p: ActionState, fd: FormData): Promise<ActionState> {
  return run(async () => {
    const s = await requireStaff();
    const t = await db.task.findFirst({ where: { id: str(fd, "id"), workspaceId: s.workspaceId } });
    if (!t) throw new Error("Task not found");
    const status = oneOf(str(fd, "status"), TASK_STATUS, "TODO");
    await db.task.update({ where: { id: t.id }, data: { status, completedAt: status === "DONE" ? (t.completedAt ?? new Date()) : null } });
    if (status === "DONE" && t.status !== "DONE") {
      await logActivity({ workspaceId: s.workspaceId, userId: s.user.id, action: "task.done", entityType: "task", entityId: t.id, message: `completed ${t.title}` });
    }
    refresh();
  });
}

export async function moveTaskAction(id: string, status: string, index: number) {
  const s = await requireStaff();
  const t = await db.task.findFirst({ where: { id, workspaceId: s.workspaceId } });
  if (!t) return;
  const st = oneOf(status, TASK_STATUS, t.status);
  const siblings = await db.task.findMany({
    where: { workspaceId: s.workspaceId, status: st, parentId: null, NOT: { id } },
    orderBy: [{ position: "asc" }, { createdAt: "asc" }],
    select: { id: true },
  });
  siblings.splice(Math.max(0, Math.min(index, siblings.length)), 0, { id });
  await db.$transaction(
    siblings.map((x, i) =>
      db.task.update({ where: { id: x.id }, data: { position: i, ...(x.id === id ? { status: st, completedAt: st === "DONE" ? (t.completedAt ?? new Date()) : null } : {}) } }),
    ),
  );
  if (st !== t.status && st === "DONE" && t.createdById && t.createdById !== s.user.id) {
    await notify({ userIds: [t.createdById], actorId: s.user.id, workspaceId: s.workspaceId, title: `Task done: ${t.title}`, link: `/app/tasks/${t.id}` });
  }
  refresh();
}

export async function toggleTaskDoneAction(_p: ActionState, fd: FormData): Promise<ActionState> {
  return run(async () => {
    const s = await requireStaff();
    const t = await db.task.findFirst({ where: { id: str(fd, "id"), workspaceId: s.workspaceId } });
    if (!t) throw new Error("Task not found");
    const done = t.status !== "DONE";
    await db.task.update({ where: { id: t.id }, data: { status: done ? "DONE" : "TODO", completedAt: done ? new Date() : null } });
    refresh();
  });
}

export async function deleteTaskAction(_p: ActionState, fd: FormData): Promise<ActionState> {
  const back = str(fd, "back");
  const res = await run(async () => {
    const s = await requireStaff();
    const t = await db.task.findFirst({ where: { id: str(fd, "id"), workspaceId: s.workspaceId } });
    if (!t) throw new Error("Task not found");
    if (!can(s.user.role, "delete") && t.createdById !== s.user.id) throw new Error("Only the creator or an admin can delete this task.");
    await db.task.delete({ where: { id: t.id } });
  });
  if (res?.ok && back) {
    refresh();
    redirect(back.startsWith("/app") ? back : "/app/tasks");
  }
  refresh();
  return res;
}

export async function addTaskCommentAction(_p: ActionState, fd: FormData): Promise<ActionState> {
  return run(async () => {
    const s = await requireStaff();
    const t = await db.task.findFirst({ where: { id: str(fd, "taskId"), workspaceId: s.workspaceId } });
    if (!t) throw new Error("Task not found");
    const body = required(str(fd, "body"), "Comment");
    await db.taskComment.create({ data: { taskId: t.id, userId: s.user.id, body } });
    await saveUploads(filesFrom(fd), { workspaceId: s.workspaceId, uploadedById: s.user.id, taskId: t.id, projectId: t.projectId });
    await notify({ userIds: [t.assigneeId, t.createdById], actorId: s.user.id, workspaceId: s.workspaceId, title: `${s.user.name} commented on ${t.title}`, body: body.slice(0, 200), link: `/app/tasks/${t.id}` });
    refresh();
  });
}

// ---------------------------------------------------------------- time tracking
export async function startTimerAction(_p: ActionState, fd: FormData): Promise<ActionState> {
  return run(async () => {
    const s = await requireStaff();
    await stopRunning(s.user.id);
    const taskId = str(fd, "taskId") || null;
    let projectId = str(fd, "projectId") || null;
    if (taskId) {
      const t = await db.task.findFirst({ where: { id: taskId, workspaceId: s.workspaceId } });
      if (!t) throw new Error("Task not found");
      projectId = t.projectId;
    } else if (projectId) await wsProject(s.workspaceId, projectId);
    await db.timeEntry.create({
      data: { workspaceId: s.workspaceId, userId: s.user.id, taskId, projectId, description: str(fd, "description") || null, startedAt: new Date() },
    });
    refresh();
  });
}

async function stopRunning(userId: string) {
  const running = await db.timeEntry.findMany({ where: { userId, endedAt: null } });
  for (const r of running) {
    const end = new Date();
    await db.timeEntry.update({ where: { id: r.id }, data: { endedAt: end, minutes: Math.max(1, Math.round((end.getTime() - r.startedAt.getTime()) / 60000)) } });
  }
}

export async function stopTimerAction(): Promise<ActionState> {
  return run(async () => {
    const s = await requireStaff();
    await stopRunning(s.user.id);
    refresh();
  });
}

export async function addTimeEntryAction(_p: ActionState, fd: FormData): Promise<ActionState> {
  return run(async () => {
    const s = await requireStaff();
    const minutes = Math.round(numVal(fd, "hours", 0) * 60 + numVal(fd, "minutes", 0));
    if (minutes <= 0) throw new Error("Enter the time spent.");
    const taskId = str(fd, "taskId") || null;
    let projectId = str(fd, "projectId") || null;
    if (taskId) {
      const t = await db.task.findFirst({ where: { id: taskId, workspaceId: s.workspaceId } });
      if (!t) throw new Error("Task not found");
      projectId = t.projectId ?? projectId;
    }
    if (projectId) await wsProject(s.workspaceId, projectId);
    const date = dateVal(fd, "date") ?? new Date();
    await db.timeEntry.create({
      data: {
        workspaceId: s.workspaceId,
        userId: s.user.id,
        taskId,
        projectId,
        description: str(fd, "description") || null,
        startedAt: date,
        endedAt: new Date(date.getTime() + minutes * 60000),
        minutes,
        billable: bool(fd, "billable"),
      },
    });
    refresh();
    return "Time logged.";
  });
}

export async function deleteTimeEntryAction(_p: ActionState, fd: FormData): Promise<ActionState> {
  return run(async () => {
    const s = await requireStaff();
    const e = await db.timeEntry.findFirst({ where: { id: str(fd, "id"), workspaceId: s.workspaceId } });
    if (!e) throw new Error("Entry not found");
    if (e.userId !== s.user.id && !can(s.user.role, "delete")) throw new Error("You can only delete your own time.");
    await db.timeEntry.delete({ where: { id: e.id } });
    refresh();
  });
}

// ---------------------------------------------------------------- notes (docs)
export async function saveNoteAction(_p: ActionState, fd: FormData): Promise<ActionState> {
  let newId = "";
  const res = await run(async () => {
    const s = await requireStaff();
    const id = str(fd, "id");
    const projectId = str(fd, "projectId") || null;
    if (projectId) await wsProject(s.workspaceId, projectId);
    const clientId = str(fd, "clientId") || null;
    await wsClient(s.workspaceId, clientId);
    const data = {
      title: required(str(fd, "title"), "Title"),
      content: str(fd, "content"),
      projectId,
      clientId,
      pinned: bool(fd, "pinned"),
      visibleToClient: bool(fd, "visibleToClient"),
    };
    if (id) {
      const n = await db.note.findFirst({ where: { id, workspaceId: s.workspaceId } });
      if (!n) throw new Error("Doc not found");
      await db.note.update({ where: { id }, data });
      refresh();
      return "Saved.";
    }
    const n = await db.note.create({ data: { ...data, workspaceId: s.workspaceId, createdById: s.user.id } });
    newId = n.id;
  });
  if (res?.ok && newId) {
    refresh();
    redirect(`/app/notes/${newId}`);
  }
  return res;
}

export async function deleteNoteAction(_p: ActionState, fd: FormData): Promise<ActionState> {
  const res = await run(async () => {
    const s = await requireStaff();
    await db.note.deleteMany({ where: { id: str(fd, "id"), workspaceId: s.workspaceId } });
  });
  if (res?.ok) {
    refresh();
    redirect("/app/notes");
  }
  return res;
}

// ---------------------------------------------------------------- files
export async function uploadFilesAction(_p: ActionState, fd: FormData): Promise<ActionState> {
  return run(async () => {
    const s = await requireStaff();
    const projectId = str(fd, "projectId") || null;
    let clientId = str(fd, "clientId") || null;
    if (projectId) {
      const p = await wsProject(s.workspaceId, projectId);
      clientId = p.clientId ?? clientId;
    }
    await wsClient(s.workspaceId, clientId);
    const files = filesFrom(fd);
    if (!files.filter((f) => f.size > 0).length) throw new Error("Choose at least one file.");
    const visible = bool(fd, "visibleToClient");
    const saved = await saveUploads(files, { workspaceId: s.workspaceId, uploadedById: s.user.id, projectId, clientId, visibleToClient: visible });
    if (visible && clientId) {
      await notify({ userIds: await clientUserIds(clientId), workspaceId: s.workspaceId, title: `New file${saved.length > 1 ? "s" : ""} shared with you`, body: saved.map((f) => f.name).join(", "), link: "/portal/files" });
    }
    refresh();
    return `${saved.length} file(s) uploaded.`;
  });
}

export async function deleteFileAction(_p: ActionState, fd: FormData): Promise<ActionState> {
  return run(async () => {
    const s = await requireStaff();
    const f = await db.fileAsset.findFirst({ where: { id: str(fd, "id"), workspaceId: s.workspaceId } });
    if (!f) throw new Error("File not found");
    if (f.uploadedById !== s.user.id && !can(s.user.role, "delete")) throw new Error("Only the uploader or an admin can delete this file.");
    await db.fileAsset.delete({ where: { id: f.id } });
    await deleteStored(f.storageKey);
    refresh();
  });
}

export async function toggleFileVisibilityAction(_p: ActionState, fd: FormData): Promise<ActionState> {
  return run(async () => {
    const s = await requireStaff();
    const f = await db.fileAsset.findFirst({ where: { id: str(fd, "id"), workspaceId: s.workspaceId } });
    if (!f) throw new Error("File not found");
    await db.fileAsset.update({ where: { id: f.id }, data: { visibleToClient: !f.visibleToClient } });
    refresh();
  });
}
