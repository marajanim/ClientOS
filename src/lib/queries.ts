import "server-only";
import { db } from "./db";
import { num } from "./format";

export async function staffOptions(workspaceId: string) {
  return db.user.findMany({ where: { workspaceId, kind: "STAFF", isActive: true }, select: { id: true, name: true, avatarColor: true, capacity: true }, orderBy: { name: "asc" } });
}
export async function clientOptions(workspaceId: string) {
  return db.client.findMany({ where: { workspaceId }, select: { id: true, name: true }, orderBy: { name: "asc" } });
}
export async function projectOptions(workspaceId: string, openOnly = false) {
  return db.project.findMany({
    where: { workspaceId, ...(openOnly ? { status: { notIn: ["COMPLETED", "CANCELLED"] } } : {}) },
    select: { id: true, name: true, clientId: true },
    orderBy: { name: "asc" },
  });
}
export async function serviceOptions(workspaceId: string) {
  const rows = await db.service.findMany({ where: { workspaceId, isActive: true }, select: { id: true, name: true, price: true, description: true }, orderBy: { name: "asc" } });
  return rows.map((r) => ({ ...r, price: num(r.price) }));
}

export type Opt = { id: string; name: string };
