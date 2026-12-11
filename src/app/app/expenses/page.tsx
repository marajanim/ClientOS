import Link from "next/link";
import { Plus } from "lucide-react";
import { redirect } from "next/navigation";
import { can, requireStaff } from "@/lib/auth";
import { db } from "@/lib/db";
import { projectOptions } from "@/lib/queries";
import { fmtDate, money, num, toInputDate } from "@/lib/format";
import { Card, EmptyState, PageHeader, Stat } from "@/components/ui";
import { ActionButton, Modal } from "@/components/forms";
import { ExpenseForm } from "@/components/entity-forms";
import { deleteExpenseAction } from "@/actions/billing";

export const metadata = { title: "Expenses" };

export default async function ExpensesPage({ searchParams }: { searchParams: Promise<{ month?: string }> }) {
  const sp = await searchParams;
  const s = await requireStaff();
  if (!can(s.user.role, "finance")) redirect("/app?denied=1");
  const month = /^\d{4}-\d{2}$/.test(sp.month ?? "") ? sp.month! : toInputDate(new Date()).slice(0, 7);
  const [y, m] = month.split("-").map(Number);
  const from = new Date(Date.UTC(y, m - 1, 1) - 6 * 3600000);
  const to = new Date(Date.UTC(y, m, 1) - 6 * 3600000);
  const [rows, projects] = await Promise.all([
    db.expense.findMany({ where: { workspaceId: s.workspaceId, date: { gte: from, lt: to } }, include: { project: { select: { id: true, name: true } }, files: { select: { id: true, name: true } }, createdBy: { select: { name: true } } }, orderBy: { date: "desc" } }),
    projectOptions(s.workspaceId),
  ]);
  const cur = s.workspace.currency;
  const total = rows.reduce((a, e) => a + num(e.amount), 0);
  const byCat = new Map<string, number>();
  for (const e of rows) byCat.set(e.category, (byCat.get(e.category) ?? 0) + num(e.amount));
  const prev = new Date(Date.UTC(y, m - 2, 1)).toISOString().slice(0, 7);
  const next = new Date(Date.UTC(y, m, 1)).toISOString().slice(0, 7);
  return (
    <div>
      <PageHeader
        title="Expenses"
        subtitle="Track what you spend so reports show real profit."
        actions={
          <Modal trigger={<><Plus size={16} /> Add expense</>} title="Add expense" wide>
            <ExpenseForm projects={projects} />
          </Modal>
        }
      />
      <div className="mb-4 flex items-center gap-2">
        <Link href={`/app/expenses?month=${prev}`} className="btn btn-secondary btn-sm">
          ←
        </Link>
        <span className="font-medium">{new Date(Date.UTC(y, m - 1, 1)).toLocaleDateString("en-GB", { month: "long", year: "numeric", timeZone: "UTC" })}</span>
        <Link href={`/app/expenses?month=${next}`} className="btn btn-secondary btn-sm">
          →
        </Link>
      </div>
      <div className="mb-6 grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Stat label="Total this month" value={money(total, cur)} />
        {[...byCat.entries()]
          .sort((a, b) => b[1] - a[1])
          .slice(0, 3)
          .map(([c, v]) => (
            <Stat key={c} label={c} value={money(v, cur)} />
          ))}
      </div>
      {rows.length === 0 ? (
        <EmptyState title="No expenses this month." />
      ) : (
        <Card pad={false}>
          <table className="table">
            <thead>
              <tr>
                <th>Date</th>
                <th>Category</th>
                <th>Paid to</th>
                <th>Project</th>
                <th className="text-right">Amount</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {rows.map((e) => (
                <tr key={e.id}>
                  <td>{fmtDate(e.date)}</td>
                  <td>
                    {e.category}
                    {e.note && <span className="block text-xs text-slate-500">{e.note}</span>}
                  </td>
                  <td>{e.payee ?? "—"}</td>
                  <td>{e.project ? <Link href={`/app/projects/${e.project.id}`} className="hover:underline">{e.project.name}</Link> : "—"}</td>
                  <td className="text-right tabular-nums">{money(e.amount, e.currency)}</td>
                  <td className="whitespace-nowrap text-right">
                    {e.files[0] && (
                      <a href={`/api/files/${e.files[0].id}?inline=1`} target="_blank" rel="noreferrer" className="btn btn-ghost btn-sm">
                        Receipt
                      </a>
                    )}
                    <Modal trigger="Edit" title="Edit expense" wide triggerClass="btn btn-ghost btn-sm">
                      <ExpenseForm expense={e} projects={projects} />
                    </Modal>
                    <ActionButton action={deleteExpenseAction} fields={{ id: e.id }} variant="ghost" confirm="Delete this expense?">
                      Delete
                    </ActionButton>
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
