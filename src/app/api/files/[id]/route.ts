import { db } from "@/lib/db";
import { getSession } from "@/lib/auth";
import { readStored } from "@/lib/storage";

export const dynamic = "force-dynamic";

export async function GET(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const s = await getSession();
  if (!s) return new Response("Unauthorized", { status: 401 });
  const f = await db.fileAsset.findUnique({
    where: { id },
    include: { project: { select: { clientId: true } }, ticket: { select: { clientId: true } }, message: { select: { conversation: { select: { clientId: true, type: true, project: { select: { clientId: true } } } } } } },
  });
  if (!f) return new Response("Not found", { status: 404 });

  const u = s.user;
  let allowed = false;
  if (u.kind === "SUPER_ADMIN") allowed = true;
  else if (u.kind === "STAFF") allowed = f.workspaceId === u.workspaceId;
  else if (u.kind === "CLIENT" && f.workspaceId === u.workspaceId && u.clientId) {
    const owner =
      f.clientId ?? f.project?.clientId ?? f.ticket?.clientId ?? f.message?.conversation.clientId ?? f.message?.conversation.project?.clientId ?? null;
    allowed = owner === u.clientId && (f.visibleToClient || f.uploadedById === u.id);
  }
  if (!allowed) return new Response("Not found", { status: 404 });

  let data: Buffer;
  try {
    data = await readStored(f.storageKey);
  } catch {
    return new Response("File missing on disk", { status: 410 });
  }
  const inline = new URL(req.url).searchParams.get("inline") === "1" && /^(image\/|application\/pdf|text\/plain)/.test(f.mimeType);
  return new Response(new Uint8Array(data), {
    headers: {
      "Content-Type": f.mimeType,
      "Content-Length": String(data.length),
      "Content-Disposition": `${inline ? "inline" : "attachment"}; filename*=UTF-8''${encodeURIComponent(f.name)}`,
      "Cache-Control": "private, max-age=0",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
