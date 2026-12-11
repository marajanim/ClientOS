import Link from "next/link";
import clsx from "clsx";
import { Plus } from "lucide-react";
import { can, requireStaff } from "@/lib/auth";
import { db } from "@/lib/db";
import type { Prisma } from "@/generated/prisma/client";
import { staffOptions } from "@/lib/queries";
import { money, num, timeAgo } from "@/lib/format";
import { Avatar, Card, EmptyState, PageHeader, StatusBadge } from "@/components/ui";
import { Modal } from "@/components/forms";
import { ClientForm } from "@/components/entity-forms";

export const metadata = { title: "Clients" };

export default async function ClientsPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const s = await requireStaff();
  const where: Prisma.ClientWhereInput = { workspaceId: s.workspaceId };
  if (sp.status) where.status = sp.status as Prisma.ClientWhereInput["status"];
  if (sp.q) where.OR = [{ name: { contains: sp.q } }, { email: { contains: sp.q } }, { contactName: { contains: sp.q } }, { tags: { contains: sp.q } }];
  const [clients, staff] = await Promise.all([
    db.client.findMany({
      where,
      include: {
        accountManager: { select: { name: true, avatarColor: true } },
        _count: { select: { projects: { where: { status: { notIn: ["COMPLETED", "CANCELLED"] } } }, portalUsers: true, tickets: { where: { status: { not: "CLOSED" } } } } },
        invoices: { where: { type: "INVOICE", status: { not: "VOID" } }, select: { total: true, amountPaid: true } },
      },
      orderBy: { name: "asc" },
    }),
    staffOptions(s.workspaceId),
  ]);
  const finance = can(s.user.role, "finance");
  const manage = can(s.user.role, "clients.manage");
  const cur = s.workspace.currency;
  return (
    <div>
      <PageHeader
        title="Clients"
        subtitle={`${clients.length} client${clients.length === 1 ? "" : "s"}`}
        actions={
          manage && (
            <Modal trigger={<><Plus size={16} /> New client</>} title="New client" wide>
              <ClientForm staff={staff} />
            </Modal>
          )
        }
      />
      <form className="mb-4 flex flex-wrap gap-2">
        <input name="q" defaultValue={sp.q} placeholder="Search name, email, tag…" className="input max-w-xs" />
        <select name="status" defaultValue={sp.status ?? ""} className="input !w-auto">
          <option value="">Any status</option>
          {["LEAD", "ACTIVE", "VIP", "INACTIVE", "CHURNED"].map((v) => (
            <option key={v} value={v}>
              {v.toLowerCase()}
            </option>
          ))}
        </select>
        <button className="btn btn-secondary">Filter</button>
      </form>
      {clients.length === 0 ? (
        <EmptyState title="No clients found." hint={manage ? "Add your first client to start projects, invoices and give them a portal login." : undefined} />
      ) : (
        <Card pad={false}>
          <div className="overflow-x-auto">
            <table className="table">
              <thead>
                <tr>
                  <th>Client</th>
                  <th>Status</th>
                  <th>Active projects</th>
                  <th>Open tickets</th>
                  {finance && <th className="text-right">Billed</th>}
                  {finance && <th className="text-right">Unpaid</th>}
                  <th>Manager</th>
                  <th>Portal</th>
                </tr>
              </thead>
              <tbody>
                {clients.map((c) => {
                  const billed = c.invoices.reduce((a, i) => a + num(i.total), 0);
                  const unpaid = c.invoices.reduce((a, i) => a + num(i.total) - num(i.amountPaid), 0);
                  return (
                    <tr key={c.id}>
                      <td>
                        <Link href={`/app/clients/${c.id}`} className="font-medium hover:underline">
                          {c.name}
                        </Link>
                        <p className="text-xs text-slate-500">{[c.contactName, c.email].filter(Boolean).join(" · ") || `Added ${timeAgo(c.createdAt)}`}</p>
                      </td>
                      <td>
                        <StatusBadge status={c.status} label={c.status.toLowerCase()} />
                      </td>
                      <td>{c._count.projects}</td>
                      <td className={clsx(c._count.tickets > 0 && "font-medium text-amber-600")}>{c._count.tickets}</td>
                      {finance && <td className="text-right tabular-nums">{money(billed, cur)}</td>}
                      {finance && <td className={clsx("text-right tabular-nums", unpaid > 0.005 && "font-medium text-rose-600")}>{money(unpaid, cur)}</td>}
                      <td>{c.accountManager ? <span className="flex items-center gap-1.5"><Avatar name={c.accountManager.name} color={c.accountManager.avatarColor} size={20} />{c.accountManager.name}</span> : "—"}</td>
                      <td>{c._count.portalUsers ? `${c._count.portalUsers} login${c._count.portalUsers > 1 ? "s" : ""}` : <span className="text-slate-400">none</span>}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Card>
      )}
    </div>
  );
}
