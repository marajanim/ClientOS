import "server-only";
import { db } from "./db";
import { sendMail, appUrl } from "./mail";

export async function logActivity(opts: {
  workspaceId: string;
  userId?: string | null;
  action: string;
  entityType: string;
  entityId?: string | null;
  message: string;
}) {
  try {
    await db.activity.create({ data: { ...opts, userId: opts.userId ?? null, entityId: opts.entityId ?? null } });
  } catch (e) {
    console.error("[activity]", e);
  }
}

/** In-app notification (+ optional email) for a list of users. Skips the actor. */
export async function notify(opts: {
  userIds: (string | null | undefined)[];
  actorId?: string | null;
  workspaceId?: string | null;
  title: string;
  body?: string;
  link?: string;
  email?: boolean;
}) {
  const ids = [...new Set(opts.userIds.filter((x): x is string => !!x && x !== opts.actorId))];
  if (!ids.length) return;
  try {
    await db.notification.createMany({
      data: ids.map((userId) => ({
        userId,
        workspaceId: opts.workspaceId ?? null,
        title: opts.title,
        body: opts.body ?? null,
        link: opts.link ?? null,
      })),
    });
    if (opts.email) {
      const users = await db.user.findMany({ where: { id: { in: ids }, isActive: true }, select: { email: true } });
      await Promise.all(
        users.map((u) =>
          sendMail({
            to: u.email,
            subject: opts.title,
            text: `${opts.body ?? ""}\n\n${opts.link ? appUrl(opts.link) : appUrl()}`,
          }),
        ),
      );
    }
  } catch (e) {
    console.error("[notify]", e);
  }
}

/** All active staff with one of the given roles in a workspace (for notifications). */
export async function staffIds(workspaceId: string, roles?: ("OWNER" | "ADMIN" | "MANAGER" | "MEMBER")[]) {
  const users = await db.user.findMany({
    where: { workspaceId, kind: "STAFF", isActive: true, ...(roles ? { role: { in: roles } } : {}) },
    select: { id: true },
  });
  return users.map((u) => u.id);
}

export async function clientUserIds(clientId: string | null | undefined) {
  if (!clientId) return [];
  const users = await db.user.findMany({ where: { clientId, kind: "CLIENT", isActive: true }, select: { id: true } });
  return users.map((u) => u.id);
}
