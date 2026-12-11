import Link from "next/link";
import clsx from "clsx";
import { requireClient } from "@/lib/auth";
import { db } from "@/lib/db";
import { clientConversation } from "@/lib/portal";
import { timeAgo } from "@/lib/format";
import { Card, PageHeader } from "@/components/ui";
import { MessageList } from "@/components/lists";
import { MessageComposer } from "@/components/entity-forms";
import { clientSendMessageAction } from "@/actions/portal";

export const metadata = { title: "Messages" };

export default async function PortalMessages({ searchParams }: { searchParams: Promise<{ c?: string }> }) {
  const sp = await searchParams;
  const s = await requireClient();
  const general = await clientConversation(s.workspaceId, s.clientId, s.user.client?.name ?? s.user.name);
  const convs = await db.conversation.findMany({
    where: { workspaceId: s.workspaceId, type: { in: ["CLIENT", "PROJECT"] }, OR: [{ clientId: s.clientId }, { project: { clientId: s.clientId } }] },
    include: { reads: { where: { userId: s.user.id } } },
    orderBy: { lastMessageAt: "desc" },
  });
  const active = convs.find((c) => c.id === sp.c) ?? convs.find((c) => c.id === general.id)!;
  const messages = await db.message.findMany({ where: { conversationId: active.id }, include: { user: { select: { id: true, name: true, avatarColor: true, kind: true } }, files: { select: { id: true, name: true, size: true } } }, orderBy: { createdAt: "asc" }, take: 200 });
  await db.conversationRead.upsert({ where: { conversationId_userId: { conversationId: active.id, userId: s.user.id } }, create: { conversationId: active.id, userId: s.user.id, lastReadAt: new Date() }, update: { lastReadAt: new Date() } });
  return (
    <div>
      <PageHeader title="Messages" subtitle="Chat with the team. Each project also has its own chat." />
      <div className="grid gap-4 lg:grid-cols-4">
        <Card pad={false} className="lg:col-span-1">
          <ul className="divide-y divide-slate-100 dark:divide-slate-800">
            {convs.map((c) => {
              const unread = c.id !== active.id && c.lastMessageAt > (c.reads[0]?.lastReadAt ?? new Date(0));
              return (
                <li key={c.id}>
                  <Link href={`/portal/messages?c=${c.id}`} className={clsx("flex items-center justify-between gap-2 px-4 py-3 text-sm", c.id === active.id ? "bg-brand-50 dark:bg-brand-950/40" : "hover:bg-slate-50 dark:hover:bg-slate-800/50")}>
                    <span className="min-w-0">
                      <span className="block truncate font-medium">{c.type === "CLIENT" ? "General" : c.title}</span>
                      <span className="text-xs text-slate-500">{c.type === "PROJECT" ? "Project chat · " : ""}{timeAgo(c.lastMessageAt)}</span>
                    </span>
                    {unread && <span className="h-2 w-2 shrink-0 rounded-full bg-brand-600" />}
                  </Link>
                </li>
              );
            })}
          </ul>
        </Card>
        <Card title={active.type === "CLIENT" ? "General" : active.title} pad={false} className="lg:col-span-3">
          <div className="max-h-[60vh] overflow-y-auto">
            <MessageList messages={messages} meId={s.user.id} />
          </div>
          <MessageComposer conversationId={active.id} action={clientSendMessageAction} />
        </Card>
      </div>
    </div>
  );
}
