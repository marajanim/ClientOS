import "server-only";
import { mkdir, writeFile, readFile, unlink, stat } from "node:fs/promises";
import path from "node:path";
import { randomBytes } from "node:crypto";
import { db } from "./db";

export function uploadRoot() {
  return path.resolve(/* turbopackIgnore: true */ process.cwd(), process.env.UPLOAD_DIR || "uploads");
}

export function maxUploadBytes() {
  return Number(process.env.MAX_UPLOAD_MB || 20) * 1024 * 1024;
}

function safeName(name: string) {
  const base = path.basename(name).replace(/[^\w.\- ]+/g, "_").slice(-120);
  return base || "file";
}

/** Total bytes used by a workspace. */
export async function workspaceStorageBytes(workspaceId: string) {
  const agg = await db.fileAsset.aggregate({ where: { workspaceId }, _sum: { size: true } });
  return agg._sum.size ?? 0;
}

/**
 * Save uploaded files to disk and create FileAsset rows.
 * `links` sets which record the file belongs to (project, task, ticket...).
 */
export async function saveUploads(
  files: File[],
  opts: {
    workspaceId: string;
    uploadedById: string;
    visibleToClient?: boolean;
    clientId?: string | null;
    projectId?: string | null;
    taskId?: string | null;
    ticketId?: string | null;
    messageId?: string | null;
    deliveryId?: string | null;
    expenseId?: string | null;
  },
) {
  const real = files.filter((f) => f && typeof f === "object" && f.size > 0 && f.name);
  if (!real.length) return [];
  const ws = await db.workspace.findUnique({ where: { id: opts.workspaceId }, include: { plan: true } });
  const limitMb = ws?.plan?.maxStorageMb ?? 1024;
  const used = await workspaceStorageBytes(opts.workspaceId);
  const incoming = real.reduce((a, f) => a + f.size, 0);
  if (used + incoming > limitMb * 1024 * 1024) {
    throw new Error(`Storage limit reached (${limitMb} MB on your plan).`);
  }
  const created = [];
  for (const f of real) {
    if (f.size > maxUploadBytes()) throw new Error(`${f.name} is larger than ${process.env.MAX_UPLOAD_MB || 20} MB.`);
    const now = new Date();
    const rel = path.join(
      opts.workspaceId,
      `${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, "0")}`,
      `${randomBytes(8).toString("hex")}-${safeName(f.name)}`,
    );
    const abs = path.join(uploadRoot(), rel);
    await mkdir(path.dirname(abs), { recursive: true });
    await writeFile(abs, Buffer.from(await f.arrayBuffer()));
    created.push(
      await db.fileAsset.create({
        data: {
          workspaceId: opts.workspaceId,
          name: safeName(f.name),
          storageKey: rel.split(path.sep).join("/"),
          size: f.size,
          mimeType: f.type || "application/octet-stream",
          uploadedById: opts.uploadedById,
          visibleToClient: opts.visibleToClient ?? false,
          clientId: opts.clientId ?? null,
          projectId: opts.projectId ?? null,
          taskId: opts.taskId ?? null,
          ticketId: opts.ticketId ?? null,
          messageId: opts.messageId ?? null,
          deliveryId: opts.deliveryId ?? null,
          expenseId: opts.expenseId ?? null,
        },
      }),
    );
  }
  return created;
}

function resolveKey(storageKey: string) {
  const root = uploadRoot();
  const abs = path.resolve(/* turbopackIgnore: true */ root, storageKey);
  if (!abs.startsWith(root + path.sep)) throw new Error("Bad path");
  return abs;
}

export async function readStored(storageKey: string) {
  return readFile(resolveKey(storageKey));
}

export async function deleteStored(storageKey: string) {
  try {
    const abs = resolveKey(storageKey);
    await stat(abs);
    await unlink(abs);
  } catch {
    /* already gone */
  }
}

export function filesFrom(fd: FormData, key = "files"): File[] {
  return fd.getAll(key).filter((v): v is File => typeof v === "object" && v !== null && "arrayBuffer" in v);
}
