import { db } from "@/lib/db";

/** Task-based progress for a project, 0-100. */
export async function progressFor(projectIds: string[]) {
  if (!projectIds.length) return new Map<string, number>();
  const rows = await db.task.groupBy({ by: ["projectId", "status"], where: { projectId: { in: projectIds }, parentId: null }, _count: { _all: true } });
  const tot = new Map<string, [number, number]>();
  for (const r of rows) {
    if (!r.projectId) continue;
    const t = tot.get(r.projectId) ?? [0, 0];
    t[1] += r._count._all;
    if (r.status === "DONE") t[0] += r._count._all;
    tot.set(r.projectId, t);
  }
  return new Map([...tot].map(([k, [d, a]]) => [k, a ? Math.round((d / a) * 100) : 0]));
}

/** The client's conversation, created on first visit. */
export async function clientConversation(workspaceId: string, clientId: string, clientName: string) {
  let c = await db.conversation.findFirst({ where: { workspaceId, clientId, type: "CLIENT" } });
  if (!c) c = await db.conversation.create({ data: { workspaceId, clientId, type: "CLIENT", title: clientName } });
  return c;
}

export async function projectConversation(workspaceId: string, project: { id: string; name: string; clientId: string | null }) {
  let c = await db.conversation.findFirst({ where: { workspaceId, projectId: project.id, type: "PROJECT" } });
  if (!c) c = await db.conversation.create({ data: { workspaceId, projectId: project.id, clientId: project.clientId, type: "PROJECT", title: project.name } });
  return c;
}

export const visibleInvoice = { status: { not: "DRAFT" as const } };
