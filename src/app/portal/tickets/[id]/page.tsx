import Link from "next/link";
import { notFound } from "next/navigation";
import clsx from "clsx";
import { requireClient } from "@/lib/auth";
import { db } from "@/lib/db";
import { fmtDateTime } from "@/lib/format";
import { Avatar, Card, PageHeader, StatusBadge } from "@/components/ui";
import { ActionButton, ActionForm, SubmitButton } from "@/components/forms";
import { FileList } from "@/components/lists";
import { clientCloseTicketAction, clientReplyTicketAction } from "@/actions/portal";

export const metadata = { title: "Ticket" };

export default async function PortalTicket({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const s = await requireClient();
  const t = await db.ticket.findFirst({
    where: { id, workspaceId: s.workspaceId, clientId: s.clientId },
    include: {
      project: { select: { id: true, name: true } },
      replies: { where: { isInternal: false }, include: { user: { select: { id: true, name: true, avatarColor: true, kind: true } } }, orderBy: { createdAt: "asc" } },
      files: { where: { OR: [{ visibleToClient: true }, { uploadedById: s.user.id }] }, orderBy: { createdAt: "asc" } },
    },
  });
  if (!t) notFound();
  return (
    <div className="space-y-4">
      <Link href="/portal/tickets" className="text-sm text-slate-500 hover:underline">
        ← All tickets
      </Link>
      <PageHeader
        title={`#${t.number} ${t.subject}`}
        subtitle={t.project ? `Project: ${t.project.name}` : undefined}
        actions={
          <div className="flex items-center gap-2">
            <StatusBadge status={t.status} />
            {t.status !== "CLOSED" && (
              <ActionButton action={clientCloseTicketAction} fields={{ ticketId: t.id }} variant="secondary" size="sm" confirm="Close this ticket? You can reopen it by replying.">
                Mark solved
              </ActionButton>
            )}
          </div>
        }
      />
      <div className="space-y-3">
        {t.replies.map((r) => {
          const mine = r.user.id === s.user.id;
          return (
            <div key={r.id} className={clsx("card flex gap-3 p-4", !mine && "border-l-4 border-l-brand-500")}>
              <Avatar name={r.user.name} color={r.user.avatarColor} size={32} />
              <div className="min-w-0 flex-1">
                <p className="mb-1 text-sm">
                  <b className="font-medium">{r.user.name}</b> {r.user.kind !== "CLIENT" && <span className="text-xs text-brand-600">· support team</span>} <span className="text-xs text-slate-500">· {fmtDateTime(r.createdAt)}</span>
                </p>
                <p className="prose-plain text-sm">{r.body}</p>
              </div>
            </div>
          );
        })}
      </div>
      {t.files.length > 0 && (
        <Card title="Attachments">
          <FileList files={t.files} />
        </Card>
      )}
      <Card title={t.status === "CLOSED" ? "Reply to reopen" : "Reply"}>
        <ActionForm action={clientReplyTicketAction} resetOnSuccess className="space-y-3">
          <input type="hidden" name="ticketId" value={t.id} />
          <textarea name="body" rows={4} required className="input" placeholder="Write your reply…" />
          <div className="flex flex-wrap items-center gap-3">
            <input type="file" name="files" multiple className="text-sm" />
            <SubmitButton pendingText="Sending…">Send reply</SubmitButton>
          </div>
        </ActionForm>
      </Card>
    </div>
  );
}
