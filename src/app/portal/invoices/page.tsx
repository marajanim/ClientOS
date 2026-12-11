import Link from "next/link";
import { requireClient } from "@/lib/auth";
import { db } from "@/lib/db";
import { fmtDate, money, num } from "@/lib/format";
import { displayStatus } from "@/lib/billing-shared";
import { EmptyState, PageHeader, Stat, StatusBadge } from "@/components/ui";

export const metadata = { title: "Invoices & quotes" };

export default async function PortalInvoices() {
  const s = await requireClient();
  const list = await db.invoice.findMany({ where: { workspaceId: s.workspaceId, clientId: s.clientId, status: { not: "DRAFT" } }, orderBy: { issueDate: "desc" } });
  const invoices = list.filter((i) => i.type === "INVOICE" && i.status !== "VOID");
  const paid = invoices.reduce((a, i) => a + num(i.amountPaid), 0);
  const due = invoices.filter((i) => ["SENT", "PARTIAL"].includes(i.status)).reduce((a, i) => a + num(i.total) - num(i.amountPaid), 0);
  const cur = s.workspace.currency;
  return (
    <div>
      <PageHeader title="Invoices & quotes" />
      <div className="mb-6 grid grid-cols-2 gap-4 lg:grid-cols-3">
        <Stat label="Outstanding" value={money(due, cur)} tone={due > 0 ? "red" : undefined} />
        <Stat label="Paid so far" value={money(paid, cur)} tone="green" />
        <Stat label="Documents" value={list.length} />
      </div>
      {list.length === 0 ? (
        <EmptyState title="No invoices or quotes yet." />
      ) : (
        <div className="card overflow-x-auto">
          <table className="table">
            <thead>
              <tr>
                <th>Number</th>
                <th>Type</th>
                <th>Date</th>
                <th>Due</th>
                <th className="text-right">Total</th>
                <th className="text-right">Balance</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {list.map((i) => (
                <tr key={i.id}>
                  <td>
                    <Link href={`/portal/invoices/${i.id}`} className="font-medium hover:underline">
                      {i.number}
                    </Link>
                  </td>
                  <td>{i.type === "QUOTE" ? "Quote" : "Invoice"}</td>
                  <td>{fmtDate(i.issueDate)}</td>
                  <td>{fmtDate(i.dueDate)}</td>
                  <td className="text-right">{money(i.total, i.currency)}</td>
                  <td className="text-right">{i.type === "INVOICE" ? money(num(i.total) - num(i.amountPaid), i.currency) : "—"}</td>
                  <td>
                    <StatusBadge status={displayStatus(i)} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
