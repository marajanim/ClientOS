import { redirect } from "next/navigation";
import Link from "next/link";
import { can, requireStaff } from "@/lib/auth";
import { db } from "@/lib/db";
import { minutesToHours, money, num } from "@/lib/format";
import { BarChart, Card, PageHeader, Progress, Stat } from "@/components/ui";

export const metadata = { title: "Reports" };

export default async function ReportsPage({ searchParams }: { searchParams: Promise<{ year?: string }> }) {
  const sp = await searchParams;
  const s = await requireStaff();
  if (!can(s.user.role, "finance")) redirect("/app?denied=1");
  const year = Number(sp.year) || new Date().getFullYear();
  const from = new Date(Date.UTC(year, 0, 1) - 6 * 3600000);
  const to = new Date(Date.UTC(year + 1, 0, 1) - 6 * 3600000);
  const ws = s.workspaceId;
  const [payments, expenses, invoices, time, projects] = await Promise.all([
    db.payment.findMany({ where: { workspaceId: ws, paidAt: { gte: from, lt: to } }, include: { invoice: { select: { client: { select: { id: true, name: true } } } } } }),
    db.expense.findMany({ where: { workspaceId: ws, date: { gte: from, lt: to } }, select: { amount: true, date: true, category: true } }),
    db.invoice.findMany({ where: { workspaceId: ws, type: "INVOICE", status: { notIn: ["VOID", "DRAFT"] }, issueDate: { gte: from, lt: to } }, select: { total: true, issueDate: true } }),
    db.timeEntry.findMany({ where: { workspaceId: ws, startedAt: { gte: from, lt: to }, endedAt: { not: null } }, select: { minutes: true, billable: true, user: { select: { name: true } }, project: { select: { id: true, name: true } } } }),
    db.project.findMany({ where: { workspaceId: ws, OR: [{ invoices: { some: { issueDate: { gte: from, lt: to } } } }, { expenses: { some: { date: { gte: from, lt: to } } } }] }, select: { id: true, name: true, invoices: { where: { type: "INVOICE" }, select: { amountPaid: true } }, expenses: { select: { amount: true } }, timeEntries: { select: { minutes: true } } } }),
  ]);
  const cur = s.workspace.currency;
  const month = (d: Date) => new Date(d.getTime() + 6 * 3600000).getUTCMonth();
  const months = Array.from({ length: 12 }, (_, i) => ({ i, label: new Date(Date.UTC(year, i, 1)).toLocaleDateString("en-GB", { month: "short", timeZone: "UTC" }), income: 0, expense: 0, invoiced: 0 }));
  for (const p of payments) months[month(p.paidAt)].income += num(p.amount);
  for (const e of expenses) months[month(e.date)].expense += num(e.amount);
  for (const i of invoices) months[month(i.issueDate)].invoiced += num(i.total);
  const income = months.reduce((a, m) => a + m.income, 0);
  const spent = months.reduce((a, m) => a + m.expense, 0);
  const byClient = new Map<string, { name: string; id: string; v: number }>();
  for (const p of payments) {
    const c = p.invoice.client;
    const cur2 = byClient.get(c.id) ?? { name: c.name, id: c.id, v: 0 };
    cur2.v += num(p.amount);
    byClient.set(c.id, cur2);
  }
  const topClients = [...byClient.values()].sort((a, b) => b.v - a.v).slice(0, 8);
  const byCat = new Map<string, number>();
  for (const e of expenses) byCat.set(e.category, (byCat.get(e.category) ?? 0) + num(e.amount));
  const byUser = new Map<string, { total: number; billable: number }>();
  for (const t of time) {
    const u = byUser.get(t.user.name) ?? { total: 0, billable: 0 };
    u.total += t.minutes;
    if (t.billable) u.billable += t.minutes;
    byUser.set(t.user.name, u);
  }
  return (
    <div className="space-y-6">
      <PageHeader
        title="Reports"
        subtitle="Profit & loss on a cash basis (money actually received minus expenses)."
        actions={
          <span className="flex items-center gap-2">
            <Link href={`/app/reports?year=${year - 1}`} className="btn btn-secondary btn-sm">
              ← {year - 1}
            </Link>
            <span className="font-semibold">{year}</span>
            <Link href={`/app/reports?year=${year + 1}`} className="btn btn-secondary btn-sm">
              {year + 1} →
            </Link>
          </span>
        }
      />
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Stat label="Income received" value={money(income, cur)} tone="green" />
        <Stat label="Expenses" value={money(spent, cur)} />
        <Stat label="Net profit" value={money(income - spent, cur)} tone={income - spent < 0 ? "red" : "green"} />
        <Stat label="Margin" value={income ? `${Math.round(((income - spent) / income) * 100)}%` : "—"} />
      </div>
      <div className="grid gap-6 lg:grid-cols-2">
        <Card title="Income by month">
          <BarChart data={months.map((m) => ({ label: m.label, value: m.income }))} format={(n) => money(n, cur)} />
        </Card>
        <Card title="Expenses by month">
          <BarChart data={months.map((m) => ({ label: m.label, value: m.expense }))} format={(n) => money(n, cur)} />
        </Card>
      </div>
      <Card title="Profit & loss by month" pad={false}>
        <div className="overflow-x-auto">
          <table className="table">
            <thead>
              <tr>
                <th>Month</th>
                <th className="text-right">Invoiced</th>
                <th className="text-right">Received</th>
                <th className="text-right">Expenses</th>
                <th className="text-right">Profit</th>
              </tr>
            </thead>
            <tbody>
              {months.map((m) => (
                <tr key={m.i}>
                  <td>{m.label}</td>
                  <td className="text-right tabular-nums">{money(m.invoiced, cur)}</td>
                  <td className="text-right tabular-nums">{money(m.income, cur)}</td>
                  <td className="text-right tabular-nums">{money(m.expense, cur)}</td>
                  <td className={`text-right font-medium tabular-nums ${m.income - m.expense < 0 ? "text-rose-600" : ""}`}>{money(m.income - m.expense, cur)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
      <div className="grid gap-6 lg:grid-cols-3">
        <Card title="Top clients (received)">
          {topClients.length === 0 ? (
            <p className="text-sm text-slate-500">No payments this year.</p>
          ) : (
            <ul className="space-y-3">
              {topClients.map((c) => (
                <li key={c.id} className="text-sm">
                  <div className="mb-1 flex justify-between">
                    <Link href={`/app/clients/${c.id}`} className="hover:underline">
                      {c.name}
                    </Link>
                    <span className="tabular-nums">{money(c.v, cur)}</span>
                  </div>
                  <Progress value={(c.v / (topClients[0]?.v || 1)) * 100} />
                </li>
              ))}
            </ul>
          )}
        </Card>
        <Card title="Expenses by category">
          {byCat.size === 0 ? (
            <p className="text-sm text-slate-500">No expenses this year.</p>
          ) : (
            <ul className="space-y-2 text-sm">
              {[...byCat.entries()]
                .sort((a, b) => b[1] - a[1])
                .map(([c, v]) => (
                  <li key={c} className="flex justify-between">
                    <span>{c}</span>
                    <span className="tabular-nums">{money(v, cur)}</span>
                  </li>
                ))}
            </ul>
          )}
        </Card>
        <Card title="Hours by team member">
          {byUser.size === 0 ? (
            <p className="text-sm text-slate-500">No time logged this year.</p>
          ) : (
            <ul className="space-y-2 text-sm">
              {[...byUser.entries()]
                .sort((a, b) => b[1].total - a[1].total)
                .map(([n, v]) => (
                  <li key={n} className="flex justify-between">
                    <span>{n}</span>
                    <span className="tabular-nums">
                      {minutesToHours(v.total)} <span className="text-xs text-slate-500">({minutesToHours(v.billable)} billable)</span>
                    </span>
                  </li>
                ))}
            </ul>
          )}
        </Card>
      </div>
      <Card title="Project profitability" pad={false}>
        {projects.length === 0 ? (
          <p className="p-4 text-sm text-slate-500">No project income or expenses this year.</p>
        ) : (
          <table className="table">
            <thead>
              <tr>
                <th>Project</th>
                <th className="text-right">Received</th>
                <th className="text-right">Expenses</th>
                <th className="text-right">Hours</th>
                <th className="text-right">Profit</th>
                <th className="text-right">Per hour</th>
              </tr>
            </thead>
            <tbody>
              {projects.map((p) => {
                const inc = p.invoices.reduce((a, i) => a + num(i.amountPaid), 0);
                const exp = p.expenses.reduce((a, e) => a + num(e.amount), 0);
                const mins = p.timeEntries.reduce((a, t) => a + t.minutes, 0);
                return (
                  <tr key={p.id}>
                    <td>
                      <Link href={`/app/projects/${p.id}`} className="hover:underline">
                        {p.name}
                      </Link>
                    </td>
                    <td className="text-right tabular-nums">{money(inc, cur)}</td>
                    <td className="text-right tabular-nums">{money(exp, cur)}</td>
                    <td className="text-right tabular-nums">{minutesToHours(mins)}</td>
                    <td className="text-right tabular-nums">{money(inc - exp, cur)}</td>
                    <td className="text-right tabular-nums">{mins ? money(((inc - exp) / mins) * 60, cur) : "—"}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </Card>
    </div>
  );
}
