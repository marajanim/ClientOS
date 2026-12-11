import { requireStaff, can } from "@/lib/auth";
import { db } from "@/lib/db";
import { toInputDate } from "@/lib/format";
import { PageHeader } from "@/components/ui";
import { MonthCalendar, type CalEvent } from "@/components/calendar";

export const metadata = { title: "Calendar" };

export default async function CalendarPage({ searchParams }: { searchParams: Promise<{ month?: string }> }) {
  const sp = await searchParams;
  const s = await requireStaff();
  const month = /^\d{4}-\d{2}$/.test(sp.month ?? "") ? sp.month! : toInputDate(new Date()).slice(0, 7);
  const [y, m] = month.split("-").map(Number);
  const from = new Date(Date.UTC(y, m - 1, 1) - 6 * 3600000 - 86400000);
  const to = new Date(Date.UTC(y, m, 1) + 86400000);
  const range = { gte: from, lt: to };
  const finance = can(s.user.role, "finance");
  const [tasks, projects, milestones, invoices, leads, subs] = await Promise.all([
    db.task.findMany({ where: { workspaceId: s.workspaceId, dueDate: range }, select: { id: true, title: true, dueDate: true, status: true, project: { select: { color: true } } } }),
    db.project.findMany({ where: { workspaceId: s.workspaceId, dueDate: range }, select: { id: true, name: true, dueDate: true, status: true } }),
    db.milestone.findMany({ where: { project: { workspaceId: s.workspaceId }, dueDate: range }, select: { id: true, title: true, dueDate: true, status: true, projectId: true } }),
    finance ? db.invoice.findMany({ where: { workspaceId: s.workspaceId, type: "INVOICE", status: { in: ["SENT", "PARTIAL"] }, dueDate: range }, select: { id: true, number: true, dueDate: true } }) : Promise.resolve([]),
    can(s.user.role, "leads") ? db.lead.findMany({ where: { workspaceId: s.workspaceId, nextFollowUp: range, status: { notIn: ["WON", "LOST"] } }, select: { id: true, name: true, nextFollowUp: true } }) : Promise.resolve([]),
    finance ? db.subscription.findMany({ where: { workspaceId: s.workspaceId, status: "ACTIVE", nextBillingDate: range }, select: { id: true, name: true, nextBillingDate: true } }) : Promise.resolve([]),
  ]);
  const events: CalEvent[] = [
    ...projects.map((p) => ({ id: `p${p.id}`, date: p.dueDate!, label: `🚩 ${p.name}`, href: `/app/projects/${p.id}`, color: "#0f172a", done: p.status === "COMPLETED" })),
    ...milestones.map((x) => ({ id: `m${x.id}`, date: x.dueDate!, label: `◆ ${x.title}`, href: `/app/projects/${x.projectId}?tab=deliveries`, color: "#7c3aed", done: x.status === "APPROVED" })),
    ...tasks.map((t) => ({ id: `t${t.id}`, date: t.dueDate!, label: t.title, href: `/app/tasks/${t.id}`, color: t.project?.color ?? "#6366f1", done: t.status === "DONE" })),
    ...invoices.map((i) => ({ id: `i${i.id}`, date: i.dueDate!, label: `৳ ${i.number} due`, href: `/app/invoices/${i.id}`, color: "#e11d48" })),
    ...subs.map((x) => ({ id: `s${x.id}`, date: x.nextBillingDate, label: `↻ ${x.name}`, href: `/app/subscriptions`, color: "#059669" })),
    ...leads.map((l) => ({ id: `l${l.id}`, date: l.nextFollowUp!, label: `☎ ${l.name}`, href: `/app/leads`, color: "#d97706" })),
  ];
  return (
    <div>
      <PageHeader title="Calendar" subtitle="Task, project and milestone deadlines, invoice due dates, retainer billing and lead follow-ups." />
      <MonthCalendar month={month} events={events} hrefFor={(mm) => `/app/calendar?month=${mm}`} />
    </div>
  );
}
