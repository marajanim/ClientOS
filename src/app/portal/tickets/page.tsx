import Link from "next/link";
import { Plus } from "lucide-react";
import { requireClient } from "@/lib/auth";
import { db } from "@/lib/db";
import { timeAgo } from "@/lib/format";
import { EmptyState, PageHeader, StatusBadge } from "@/components/ui";

export const metadata = { title: "Support tickets" };

export default async function PortalTickets() {
  const s = await requireClient();
  const tickets = await db.ticket.findMany({ where: { workspaceId: s.workspaceId, clientId: s.clientId }, include: { project: { select: { name: true } }, _count: { select: { replies: { where: { isInternal: false } } } } }, orderBy: [{ status: "asc" }, { lastReplyAt: "desc" }] });
  return (
    <div>
      <PageHeader
        title="Support tickets"
        subtitle="Report a problem or ask for help. You'll get a reply here."
        actions={
          <Link href="/portal/tickets/new" className="btn btn-primary">
            <Plus size={16} /> New ticket
          </Link>
        }
      />
      {tickets.length === 0 ? (
        <EmptyState title="No tickets yet." />
      ) : (
        <div className="card divide-y divide-slate-100 dark:divide-slate-800">
          {tickets.map((t) => (
            <Link key={t.id} href={`/portal/tickets/${t.id}`} className="flex items-center justify-between gap-3 px-4 py-3 hover:bg-slate-50 dark:hover:bg-slate-800/50">
              <div className="min-w-0">
                <p className="truncate font-medium">
                  #{t.number} {t.subject}
                </p>
                <p className="text-xs text-slate-500">
                  {t.project?.name ? `${t.project.name} · ` : ""}
                  {t._count.replies} message{t._count.replies === 1 ? "" : "s"} · updated {timeAgo(t.lastReplyAt ?? t.createdAt)}
                </p>
              </div>
              <StatusBadge status={t.status} />
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
