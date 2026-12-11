import Link from "next/link";
import { can, requireStaff } from "@/lib/auth";
import { db } from "@/lib/db";
import { money, num, minutesToHours, nowMs } from "@/lib/format";
import { Avatar, BarChart, Card, DueText, PageHeader, Progress, Stat, StatusBadge } from "@/components/ui";
import { ActivityFeed, TaskTable } from "@/components/lists";
import { isOverdue } from "@/lib/billing-shared";

export const metadata = { title: "Dashboard" };

function monthStart(d = new Date(), offset = 0) {
  return new Date(d.getFullYear(), d.getMonth() + offset, 1);
}

export default async function Dashboard({ searchParams }: { searchParams: Promise<{ denied?: string }> }) {
  const sp = await searchParams;
  const s = await requireStaff();
  const ws = s.workspaceId;
  const finance = can(s.user.role, "finance");
  const now = new Date();
  const weekAhead = new Date(nowMs() + 7 * 86400000);
  const sixAgo = monthStart(now, -5);

  const [payments, openProjects, myTasks, openInvoices, openTickets, lateProjects, staff, activity, expensesMonth, weekMinutes] = await Promise.all([
    finance ? db.payment.findMany({ where: { workspaceId: ws, paidAt: { gte: sixAgo } }, select: { amount: true, paidAt: true } }) : Promise.resolve([]),
    db.project.findMany({
      where: { workspaceId: ws, status: { notIn: ["COMPLETED", "CANCELLED"] } },
      include: { client: { select: { name: true } }, _count: { select: { tasks: true } }, tasks: { select: { status: true } } },
      orderBy: { dueDate: "asc" },
    }),
    db.task.findMany({
      where: { workspaceId: ws, assigneeId: s.user.id, status: { not: "DONE" } },
      include: { project: { select: { id: true, name: true, color: true } }, assignee: { select: { name: true, avatarColor: true } } },
      orderBy: [{ dueDate: "asc" }, { createdAt: "asc" }],
      take: 8,
    }),
    finance ? db.invoice.findMany({ where: { workspaceId: ws, type: "INVOICE", status: { in: ["SENT", "PARTIAL"] } }, select: { total: true, amountPaid: true, dueDate: true, status: true, type: true } }) : Promise.resolve([]),
    db.ticket.count({ where: { workspaceId: ws, status: { in: ["OPEN", "PENDING"] } } }),
    db.project.count({ where: { workspaceId: ws, status: { notIn: ["COMPLETED", "CANCELLED", "DELIVERED"] }, dueDate: { lt: now } } }),
    db.user.findMany({
      where: { workspaceId: ws, kind: "STAFF", isActive: true },
      select: { id: true, name: true, avatarColor: true, capacity: true, assignedTasks: { where: { status: { not: "DONE" } }, select: { estimateHours: true, dueDate: true } } },
    }),
    db.activity.findMany({ where: { workspaceId: ws }, include: { user: { select: { name: true, avatarColor: true } } }, orderBy: { createdAt: "desc" }, take: 10 }),
    finance ? db.expense.aggregate({ where: { workspaceId: ws, date: { gte: monthStart() } }, _sum: { amount: true } }) : Promise.resolve(null),
    db.timeEntry.aggregate({ where: { workspaceId: ws, userId: s.user.id, startedAt: { gte: new Date(nowMs() - 7 * 86400000) } }, _sum: { minutes: true } }),
  ]);

  const cur = s.workspace.currency;
  const months = Array.from({ length: 6 }, (_, i) => monthStart(now, i - 5));
  const revenue = months.map((m, i) => {
    const next = months[i + 1] ?? monthStart(now, 1);
    const v = payments.filter((p) => p.paidAt >= m && p.paidAt < next).reduce((a, p) => a + num(p.amount), 0);
    return { label: m.toLocaleDateString("en-GB", { month: "short" }), value: v };
  });
  const thisMonth = revenue[5]?.value ?? 0;
  const outstanding = openInvoices.reduce((a, i) => a + num(i.total) - num(i.amountPaid), 0);
  const overdue = openInvoices.filter((i) => isOverdue(i)).length;
  const dueSoon = openProjects.filter((p) => p.dueDate && p.dueDate <= weekAhead);

  return (
    <div className="space-y-6">
      {sp.denied && <p className="rounded-lg bg-amber-50 px-4 py-2 text-sm text-amber-800 dark:bg-amber-950/40 dark:text-amber-300">You don&apos;t have access to that page. Ask an owner or admin.</p>}
      <PageHeader title={`Hi ${s.user.name.split(" ")[0]} 👋`} subtitle="Here's where your agency stands today." />
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {finance ? (
          <Stat label="Collected this month" value={money(thisMonth, cur)} hint={expensesMonth ? `Expenses ${money(num(expensesMonth._sum.amount), cur)}` : undefined} tone="green" />
        ) : (
          <Stat label="My open tasks" value={myTasks.length} />
        )}
        <Stat label="Active projects" value={openProjects.length} hint={lateProjects ? `${lateProjects} past due` : "All on schedule"} tone={lateProjects ? "red" : undefined} />
        {finance ? <Stat label="Outstanding" value={money(outstanding, cur)} hint={`${overdue} overdue invoice${overdue === 1 ? "" : "s"}`} tone={overdue ? "red" : undefined} /> : <Stat label="My time, last 7 days" value={minutesToHours(num(weekMinutes._sum.minutes))} />}
        <Stat label="Open tickets" value={openTickets} />
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          {finance && (
            <Card title="Revenue collected (last 6 months)">
              <BarChart data={revenue} format={(n) => money(n, cur)} />
            </Card>
          )}
          <Card title="My tasks" actions={<Link href="/app/tasks" className="link text-sm">All tasks →</Link>} pad={false}>
            <TaskTable tasks={myTasks} empty="Nothing assigned to you. Nice!" />
          </Card>
          <Card title="Projects due in the next 7 days" pad={false}>
            {dueSoon.length === 0 ? (
              <p className="p-4 text-sm text-slate-500">No project deadlines this week.</p>
            ) : (
              <table className="table">
                <tbody>
                  {dueSoon.map((p) => {
                    const done = p.tasks.filter((t) => t.status === "DONE").length;
                    return (
                      <tr key={p.id}>
                        <td>
                          <Link href={`/app/projects/${p.id}`} className="font-medium hover:underline">
                            {p.name}
                          </Link>
                          <p className="text-xs text-slate-500">{p.client?.name ?? "Internal"}</p>
                        </td>
                        <td className="w-40">
                          <Progress value={p.tasks.length ? (done / p.tasks.length) * 100 : 0} />
                        </td>
                        <td>
                          <DueText due={p.dueDate} />
                        </td>
                        <td>
                          <StatusBadge status={p.status} />
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </Card>
        </div>
        <div className="space-y-6">
          <Card title="Team workload" actions={<Link href="/app/tasks?view=workload" className="link text-sm">Details →</Link>}>
            <ul className="space-y-3">
              {staff.map((u) => {
                const hours = u.assignedTasks.filter((t) => !t.dueDate || t.dueDate <= weekAhead).reduce((a, t) => a + (num(t.estimateHours) || 1), 0);
                const pct = u.capacity ? (hours / u.capacity) * 100 : 0;
                return (
                  <li key={u.id} className="text-sm">
                    <div className="mb-1 flex items-center gap-2">
                      <Avatar name={u.name} color={u.avatarColor} size={22} />
                      <span className="flex-1 truncate">{u.name}</span>
                      <span className={pct > 100 ? "font-medium text-rose-600" : "text-slate-500"}>
                        {hours.toFixed(0)}h / {u.capacity}h
                      </span>
                    </div>
                    <Progress value={pct} />
                  </li>
                );
              })}
            </ul>
          </Card>
          <Card title="Recent activity" actions={<Link href="/app/activity" className="link text-sm">All →</Link>}>
            <ActivityFeed items={activity} />
          </Card>
        </div>
      </div>
    </div>
  );
}
