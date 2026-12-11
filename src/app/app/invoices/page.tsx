import Link from "next/link";
import clsx from "clsx";
import { Plus } from "lucide-react";
import { redirect } from "next/navigation";
import { can, requireStaff } from "@/lib/auth";
import { db } from "@/lib/db";
import type { Prisma } from "@/generated/prisma/client";
import { fmtDate, money, num } from "@/lib/format";
import { displayStatus, isOverdue } from "@/lib/billing-shared";
import { Card, EmptyState, PageHeader, Stat, StatusBadge } from "@/components/ui";

export const metadata = { title: "Invoices" };

export default async function InvoicesPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const s = await requireStaff();
  if (!can(s.user.role, "finance")) redirect("/app?denied=1");
  const type = sp.type === "QUOTE" ? "QUOTE" : "INVOICE";
  const status = sp.status ?? "all";
  const where: Prisma.InvoiceWhereInput = { workspaceId: s.workspaceId, type };
  if (status === "unpaid") where.status = { in: ["SENT", "PARTIAL"] };
  else if (status === "overdue") Object.assign(where, { status: { in: ["SENT", "PARTIAL"] }, dueDate: { lt: new Date() } });
  else if (status !== "all") where.status = status as Prisma.InvoiceWhereInput["status"];
  if (sp.q) where.OR = [{ number: { contains: sp.q } }, { client: { name: { contains: sp.q } } }];

  const [rows, all] = await Promise.all([
    db.invoice.findMany({ where, include: { client: { select: { id: true, name: true } }, project: { select: { name: true } } }, orderBy: [{ issueDate: "desc" }, { number: "desc" }], take: 300 }),
    db.invoice.findMany({ where: { workspaceId: s.workspaceId, type: "INVOICE", status: { notIn: ["VOID", "DRAFT"] } }, select: { total: true, amountPaid: true, dueDate: true, status: true, type: true, issueDate: true } }),
  ]);
  const cur = s.workspace.currency;
  const unpaid = all.filter((i) => ["SENT", "PARTIAL"].includes(i.status));
  const yearStart = new Date(new Date().getFullYear(), 0, 1);
  const filters = type === "INVOICE" ? ["all", "DRAFT", "unpaid", "overdue", "PAID", "VOID"] : ["all", "DRAFT", "SENT", "ACCEPTED", "DECLINED", "CONVERTED"];
  const qs = (patch: Record<string, string | undefined>) => {
    const p = new URLSearchParams();
    for (const [k, v] of Object.entries({ ...sp, ...patch })) if (v) p.set(k, v);
    return `/app/invoices?${p.toString()}`;
  };
  return (
    <div>
      <PageHeader
        title={type === "QUOTE" ? "Quotes" : "Invoices"}
        subtitle="Payments are recorded manually (bank, bKash, Nagad, cash…). Clients see and print invoices from their portal or a public link."
        actions={
          <Link href={`/app/invoices/new?type=${type}`} className="btn btn-primary">
            <Plus size={16} /> New {type === "QUOTE" ? "quote" : "invoice"}
          </Link>
        }
      />
      {type === "INVOICE" && (
        <div className="mb-6 grid grid-cols-2 gap-4 lg:grid-cols-4">
          <Stat label="Outstanding" value={money(unpaid.reduce((a, i) => a + num(i.total) - num(i.amountPaid), 0), cur)} />
          <Stat label="Overdue" value={money(unpaid.filter((i) => isOverdue(i)).reduce((a, i) => a + num(i.total) - num(i.amountPaid), 0), cur)} tone="red" />
          <Stat label="Invoiced this year" value={money(all.filter((i) => i.issueDate >= yearStart).reduce((a, i) => a + num(i.total), 0), cur)} />
          <Stat label="Collected this year" value={money(all.filter((i) => i.issueDate >= yearStart).reduce((a, i) => a + num(i.amountPaid), 0), cur)} tone="green" />
        </div>
      )}
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <div className="flex rounded-lg border border-slate-200 p-0.5 dark:border-slate-800">
          {(["INVOICE", "QUOTE"] as const).map((t) => (
            <Link key={t} href={`/app/invoices?type=${t}`} className={clsx("rounded-md px-3 py-1 text-sm", t === type ? "bg-brand-600 text-white" : "text-slate-600 dark:text-slate-400")}>
              {t === "INVOICE" ? "Invoices" : "Quotes"}
            </Link>
          ))}
        </div>
        {filters.map((f) => (
          <Link key={f} href={qs({ status: f })} className={clsx("rounded-full px-3 py-1 text-sm capitalize", f === status ? "bg-slate-800 text-white dark:bg-slate-200 dark:text-slate-900" : "bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300")}>
            {f.toLowerCase()}
          </Link>
        ))}
        <form className="ml-auto">
          <input type="hidden" name="type" value={type} />
          <input name="q" defaultValue={sp.q} placeholder="Number or client…" className="input !py-1.5" />
        </form>
      </div>
      {rows.length === 0 ? (
        <EmptyState title={`No ${type === "QUOTE" ? "quotes" : "invoices"} here.`} />
      ) : (
        <Card pad={false}>
          <div className="overflow-x-auto">
            <table className="table">
              <thead>
                <tr>
                  <th>Number</th>
                  <th>Client</th>
                  <th>Issued</th>
                  <th>{type === "QUOTE" ? "Valid until" : "Due"}</th>
                  <th className="text-right">Total</th>
                  {type === "INVOICE" && <th className="text-right">Balance</th>}
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((i) => (
                  <tr key={i.id}>
                    <td>
                      <Link href={`/app/invoices/${i.id}`} className="font-medium hover:underline">
                        {i.number}
                      </Link>
                      {i.project && <p className="text-xs text-slate-500">{i.project.name}</p>}
                    </td>
                    <td>
                      <Link href={`/app/clients/${i.client.id}`} className="hover:underline">
                        {i.client.name}
                      </Link>
                    </td>
                    <td>{fmtDate(i.issueDate)}</td>
                    <td>{fmtDate(i.dueDate)}</td>
                    <td className="text-right tabular-nums">{money(i.total, i.currency)}</td>
                    {type === "INVOICE" && <td className="text-right tabular-nums">{money(num(i.total) - num(i.amountPaid), i.currency)}</td>}
                    <td>
                      <StatusBadge status={displayStatus(i)} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}
    </div>
  );
}
