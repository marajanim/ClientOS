import Link from "next/link";
import { notFound } from "next/navigation";
import clsx from "clsx";
import { Trash2 } from "lucide-react";
import { can, requireStaff } from "@/lib/auth";
import { db } from "@/lib/db";
import { staffOptions } from "@/lib/queries";
import { fmtDateTime, timeAgo } from "@/lib/format";
import { Avatar, Card, KeyVal, PageHeader, StatusBadge } from "@/components/ui";
import { ActionButton, ActionForm, AutoSelect, SubmitButton } from "@/components/forms";
import { FileList } from "@/components/lists";
import { deleteTicketAction, replyTicketStaffAction, updateTicketAction } from "@/actions/support";

export const metadata = { title: "Ticket" };

export default async function TicketPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const s = await requireStaff();
  const t = await db.ticket.findFirst({
    where: { id, workspaceId: s.workspaceId },
    include: {
      client: { select: { id: true, name: true } },
      project: { select: { id: true, name: true } },
      createdBy: { select: { name: true, kind: true } },
      replies: { include: { user: { select: { name: true, avatarColor: true, kind: true } } }, orderBy: { createdAt: "asc" } },
      files: { include: { uploadedBy: { select: { name: true } } }, orderBy: { createdAt: "asc" } },
    },
  });
  if (!t) notFound();
  const staff = await staffOptions(s.workspaceId);
  return (
    <div>
      <PageHeader
        title={
          <span className="flex items-center gap-2">
            <span className="text-slate-400">#{t.number}</span> {t.subject}
          </span>
        }
        subtitle={
          <>
            {t.client ? <Link href={`/app/clients/${t.client.id}`} className="link">{t.client.name}</Link> : "No client"}
            {t.project && <> · <Link href={`/app/projects/${t.project.id}`} className="link">{t.project.name}</Link></>} · opened {timeAgo(t.createdAt)}
            {t.createdBy && ` by ${t.createdBy.name}`}
          </>
        }
        actions={
          can(s.user.role, "delete") && (
            <ActionButton action={deleteTicketAction} fields={{ id: t.id }} variant="ghost" confirm="Delete this ticket?">
              <Trash2 size={15} className="text-rose-500" />
            </ActionButton>
          )
        }
      />
      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-4 lg:col-span-2">
          {t.replies.map((r) => (
            <div key={r.id} className={clsx("card p-4", r.isInternal && "border-amber-300 bg-amber-50/70 dark:border-amber-900 dark:bg-amber-950/30", r.user.kind === "CLIENT" && "border-l-4 border-l-sky-400")}>
              <div className="mb-2 flex items-center gap-2 text-sm">
                <Avatar name={r.user.name} color={r.user.avatarColor} size={24} />
                <b className="font-medium">{r.user.name}</b>
                {r.user.kind === "CLIENT" && <span className="text-xs text-sky-600">client</span>}
                {r.isInternal && <span className="text-xs font-medium text-amber-700 dark:text-amber-400">internal note · client can&apos;t see</span>}
                <span className="ml-auto text-xs text-slate-500">{fmtDateTime(r.createdAt)}</span>
              </div>
              <p className="prose-plain text-sm">{r.body}</p>
            </div>
          ))}
          <Card title="Reply">
            <ActionForm action={replyTicketStaffAction} resetOnSuccess className="space-y-3">
              <input type="hidden" name="ticketId" value={t.id} />
              <textarea name="body" rows={5} required placeholder="Write your reply…" className="input" />
              <div className="flex flex-wrap items-center gap-3">
                <input type="file" name="files" multiple className="text-xs" />
                <label className="flex items-center gap-2 text-sm">
                  <input type="checkbox" name="isInternal" /> Internal note (hidden from client)
                </label>
                <select name="status" defaultValue="PENDING" className="input !w-auto !py-1 text-sm">
                  <option value="PENDING">Then: waiting on client</option>
                  <option value="OPEN">Then: keep open</option>
                  <option value="CLOSED">Then: close ticket</option>
                </select>
                <SubmitButton size="sm">Send reply</SubmitButton>
              </div>
            </ActionForm>
          </Card>
        </div>
        <div className="space-y-6">
          <Card title="Ticket">
            <ActionForm action={updateTicketAction} className="space-y-3">
              <input type="hidden" name="id" value={t.id} />
              <label className="block text-sm">
                <span className="label">Status</span>
                <AutoSelect name="status" defaultValue={t.status} className="!w-full" options={[{ value: "OPEN", label: "Open (waiting on us)" }, { value: "PENDING", label: "Waiting on client" }, { value: "CLOSED", label: "Closed" }]} />
              </label>
              <label className="block text-sm">
                <span className="label">Assignee</span>
                <AutoSelect name="assigneeId" defaultValue={t.assigneeId ?? ""} className="!w-full" options={[{ value: "", label: "Unassigned" }, ...staff.map((u) => ({ value: u.id, label: u.name }))]} />
              </label>
              <label className="block text-sm">
                <span className="label">Priority</span>
                <AutoSelect name="priority" defaultValue={t.priority} className="!w-full" options={["LOW", "NORMAL", "HIGH", "URGENT"].map((p) => ({ value: p, label: p.toLowerCase() }))} />
              </label>
            </ActionForm>
          </Card>
          <Card title="Timing">
            <KeyVal
              items={[
                ["Status", <StatusBadge key="s" status={t.status} />],
                ["Opened", fmtDateTime(t.createdAt)],
                ["First response", t.firstResponseAt ? fmtDateTime(t.firstResponseAt) : "—"],
                ["Last reply", t.lastReplyAt ? timeAgo(t.lastReplyAt) : "—"],
                ["Closed", t.closedAt ? fmtDateTime(t.closedAt) : "—"],
              ]}
            />
          </Card>
          <Card title="Attachments">
            <FileList files={t.files} manage empty="No attachments." />
          </Card>
        </div>
      </div>
    </div>
  );
}
