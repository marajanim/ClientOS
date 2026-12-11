import Link from "next/link";
import clsx from "clsx";
import { Plus } from "lucide-react";
import { requireStaff } from "@/lib/auth";
import { db } from "@/lib/db";
import type { Prisma } from "@/generated/prisma/client";
import { clientOptions, projectOptions, staffOptions } from "@/lib/queries";
import { timeAgo } from "@/lib/format";
import { Avatar, Badge, Card, EmptyState, PageHeader, StatusBadge } from "@/components/ui";
import { Modal } from "@/components/forms";
import { StaffTicketForm } from "@/components/entity-forms";

export const metadata = { title: "Tickets" };

export default async function TicketsPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const s = await requireStaff();
  const status = sp.status ?? "open";
  const where: Prisma.TicketWhereInput = { workspaceId: s.workspaceId };
  if (status === "open") where.status = { in: ["OPEN", "PENDING"] };
  else if (status !== "all") where.status = status as Prisma.TicketWhereInput["status"];
  if (sp.mine) where.assigneeId = s.user.id;
  const [tickets, clients, projects, staff] = await Promise.all([
    db.ticket.findMany({
      where,
      include: { client: { select: { name: true } }, assignee: { select: { name: true, avatarColor: true } }, _count: { select: { replies: true } } },
      orderBy: [{ status: "asc" }, { lastReplyAt: "desc" }, { createdAt: "desc" }],
      take: 300,
    }),
    clientOptions(s.workspaceId),
    projectOptions(s.workspaceId, true),
    staffOptions(s.workspaceId),
  ]);
  return (
    <div>
      <PageHeader
        title="Support tickets"
        subtitle="Requests from clients (via the portal) and your team. Internal notes stay hidden from clients."
        actions={
          <Modal trigger={<><Plus size={16} /> New ticket</>} title="New ticket" wide>
            <StaffTicketForm clients={clients} projects={projects} staff={staff} />
          </Modal>
        }
      />
      <div className="mb-4 flex flex-wrap gap-2">
        {[
          ["open", "Open & pending"],
          ["OPEN", "Waiting on us"],
          ["PENDING", "Waiting on client"],
          ["CLOSED", "Closed"],
          ["all", "All"],
        ].map(([k, l]) => (
          <Link key={k} href={`/app/tickets?status=${k}${sp.mine ? "&mine=1" : ""}`} className={clsx("rounded-full px-3 py-1 text-sm", k === status ? "bg-brand-600 text-white" : "bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300")}>
            {l}
          </Link>
        ))}
        <Link href={`/app/tickets?status=${status}${sp.mine ? "" : "&mine=1"}`} className="ml-auto text-sm text-slate-500 hover:underline">
          {sp.mine ? "Show everyone's" : "Only assigned to me"}
        </Link>
      </div>
      {tickets.length === 0 ? (
        <EmptyState title="No tickets here. 🎉" />
      ) : (
        <Card pad={false}>
          <table className="table">
            <thead>
              <tr>
                <th>#</th>
                <th>Subject</th>
                <th>Client</th>
                <th>Assignee</th>
                <th>Updated</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {tickets.map((t) => (
                <tr key={t.id}>
                  <td className="text-slate-500">#{t.number}</td>
                  <td>
                    <Link href={`/app/tickets/${t.id}`} className="font-medium hover:underline">
                      {t.subject}
                    </Link>
                    {(t.priority === "HIGH" || t.priority === "URGENT") && (
                      <Badge tone={t.priority === "URGENT" ? "red" : "amber"} className="ml-2">
                        {t.priority.toLowerCase()}
                      </Badge>
                    )}
                    <span className="ml-2 text-xs text-slate-500">{t._count.replies} replies</span>
                  </td>
                  <td>{t.client?.name ?? "—"}</td>
                  <td>{t.assignee ? <span className="flex items-center gap-1.5"><Avatar name={t.assignee.name} color={t.assignee.avatarColor} size={20} />{t.assignee.name}</span> : <span className="text-slate-400">unassigned</span>}</td>
                  <td className="text-slate-500">{timeAgo(t.lastReplyAt ?? t.createdAt)}</td>
                  <td>
                    <StatusBadge status={t.status} label={t.status === "OPEN" ? "open" : t.status === "PENDING" ? "waiting on client" : "closed"} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}
    </div>
  );
}
