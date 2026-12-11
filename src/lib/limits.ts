import "server-only";
import { db } from "./db";

/** Throws a friendly error when a workspace would go over its plan limit. */
export async function assertLimit(workspaceId: string, kind: "users" | "clients" | "projects") {
  const ws = await db.workspace.findUnique({ where: { id: workspaceId }, include: { plan: true } });
  if (!ws) throw new Error("Workspace not found");
  if (!ws.plan) return;
  if (kind === "users") {
    const n = await db.user.count({ where: { workspaceId, kind: "STAFF" } });
    if (n >= ws.plan.maxUsers) throw new Error(`Your plan allows ${ws.plan.maxUsers} team members. Ask the platform admin to upgrade.`);
  } else if (kind === "clients") {
    const n = await db.client.count({ where: { workspaceId } });
    if (n >= ws.plan.maxClients) throw new Error(`Your plan allows ${ws.plan.maxClients} clients. Ask the platform admin to upgrade.`);
  } else {
    const n = await db.project.count({ where: { workspaceId } });
    if (n >= ws.plan.maxProjects) throw new Error(`Your plan allows ${ws.plan.maxProjects} projects. Ask the platform admin to upgrade.`);
  }
}
