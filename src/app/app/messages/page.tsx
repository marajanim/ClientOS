import Link from "next/link";
import clsx from "clsx";
import { Hash, Plus } from "lucide-react";
import { requireStaff } from "@/lib/auth";
import { db } from "@/lib/db";
import { timeAgo } from "@/lib/format";
import { Card, Field, PageHeader } from "@/components/ui";
import { ActionForm, Modal, SubmitButton } from "@/components/forms";
import { MessageComposer } from "@/components/entity-forms";
import { MessageList } from "@/components/lists";
import { createTeamChannelAction } from "@/actions/support";

export const metadata = { title: "Messages" };

export default async function MessagesPage({ searchParams }: { searchParams: Promise<{ c?: string }> }) {
  const sp = await searchParams;
  const s = await requireStaff();
  let convs = await db.conversation.findMany({
    where: { workspaceId: s.workspaceId },
    include: {
      client: { select: { name: true } },
      project: { select: { name: true } },
      reads: { where: { userId: s.user.id } },
      messages: { orderBy: { createdAt: "desc" }, take: 1, include: { user: { select: { name: true } } } },
    },
    orderBy: { lastMessageAt: "desc" },
    take: 200,
  });
  if (!convs.some((c) => c.type === "TEAM")) {
    await db.conversation.create({ data: { workspaceId: s.workspaceId, type: "TEAM", title: "general" } });
    convs = await db.conversation.findMany({
      where: { workspaceId: s.workspaceId },
      include: { client: { select: { name: true } }, project: { select: { name: true } }, reads: { where: { userId: s.user.id } }, messages: { orderBy: { createdAt: "desc" }, take: 1, include: { user: { select: { name: true } } } } },
      orderBy: { lastMessageAt: "desc" },
      take: 200,
    });
  }
  const active = convs.find((c) => c.id === sp.c) ?? convs[0];
  const messages = active
    ? await db.message.findMany({
        where: { conversationId: active.id },
        include: { user: { select: { id: true, name: true, avatarColor: true, kind: true } }, files: { select: { id: true, name: true, size: true } } },
        orderBy: { createdAt: "asc" },
        take: 300,
      })
    : [];
  if (active) {
    await db.conversationRead.upsert({
      where: { conversationId_userId: { conversationId: active.id, userId: s.user.id } },
      create: { conversationId: active.id, userId: s.user.id, lastReadAt: new Date() },
      update: { lastReadAt: new Date() },
    });
  }
  const groups: [string, typeof convs][] = [
    ["Team channels", convs.filter((c) => c.type === "TEAM")],
    ["Clients", convs.filter((c) => c.type === "CLIENT")],
    ["Projects", convs.filter((c) => c.type === "PROJECT")],
  ];
  return (
    <div>
      <PageHeader
        title="Messages"
        subtitle="Chat with clients (they reply from their portal), per project, and with your team."
        actions={
          <Modal trigger={<><Plus size={16} /> New team channel</>} title="New team channel">
            <ActionForm action={createTeamChannelAction} className="space-y-3">
              <Field label="Channel name">
                <input name="title" required placeholder="design-team" className="input" />
              </Field>
              <SubmitButton>Create</SubmitButton>
            </ActionForm>
          </Modal>
        }
      />
      <div className="grid gap-4 lg:grid-cols-[300px_1fr]">
        <Card pad={false} className="max-h-[75vh] overflow-y-auto">
          {groups.map(([title, list]) =>
            list.length ? (
              <div key={title} className="py-2">
                <p className="px-4 py-1 text-[11px] font-semibold uppercase tracking-wider text-slate-500">{title}</p>
                {list.map((c) => {
                  const last = c.messages[0];
                  const unread = last && last.userId !== s.user.id && (!c.reads[0] || c.reads[0].lastReadAt < last.createdAt);
                  return (
                    <Link key={c.id} href={`/app/messages?c=${c.id}`} className={clsx("block px-4 py-2 text-sm hover:bg-slate-50 dark:hover:bg-slate-800/50", active?.id === c.id && "bg-brand-50 dark:bg-brand-600/10")}>
                      <div className="flex items-center gap-1.5">
                        {c.type === "TEAM" && <Hash size={13} className="text-slate-400" />}
                        <span className={clsx("flex-1 truncate", unread ? "font-semibold" : "font-medium")}>{c.type === "PROJECT" ? c.project?.name ?? c.title : c.type === "CLIENT" ? c.client?.name ?? c.title : c.title}</span>
                        {unread && <span className="h-2 w-2 rounded-full bg-brand-600" />}
                      </div>
                      {last && (
                        <p className="truncate text-xs text-slate-500">
                          {last.user.name}: {last.body || "📎 file"} · {timeAgo(last.createdAt)}
                        </p>
                      )}
                    </Link>
                  );
                })}
              </div>
            ) : null,
          )}
        </Card>
        {active ? (
          <Card
            pad={false}
            title={
              <span className="flex items-center gap-1.5">
                {active.type === "TEAM" && <Hash size={15} />}
                {active.type === "PROJECT" ? active.project?.name : active.type === "CLIENT" ? active.client?.name : active.title}
              </span>
            }
            actions={<span className="text-xs text-slate-500">{active.type === "TEAM" ? "Team only" : "The client sees this conversation"}</span>}
          >
            <div className="max-h-[60vh] min-h-[40vh] overflow-y-auto">
              <MessageList messages={messages} meId={s.user.id} />
            </div>
            <MessageComposer conversationId={active.id} />
          </Card>
        ) : (
          <Card>
            <p className="text-sm text-slate-500">No conversations yet.</p>
          </Card>
        )}
      </div>
    </div>
  );
}
