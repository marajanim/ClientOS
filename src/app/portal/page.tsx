import Link from "next/link";
import { requireClient } from "@/lib/auth";
import { db } from "@/lib/db";
import { fmtDate, money, num, timeAgo } from "@/lib/format";
import { displayStatus } from "@/lib/billing-shared";
import { progressFor } from "@/lib/portal";
import { Card, DueText, EmptyState, PageHeader, Progress, Stat, StatusBadge } from "@/components/ui";

export const metadata = { title: "Dashboard" };

export default async function PortalHome() {
  const s = await requireClient();
  const where = { workspaceId: s.workspaceId, clientId: s.clientId };
  const [projects, deliveries, invoices, tickets, notes] = await Promise.all([
    db.project.findMany({ where: { ...where, status: { not: "CANCELLED" } }, orderBy: { updatedAt: "desc" } }),
    db.delivery.findMany({ where: { status: "PENDING", project: where }, include: { project: { select: { id: true, name: true } } }, orderBy: { createdAt: "desc" } }),
    db.invoice.findMany({ where: { ...where, status: { not: "DRAFT" } }, orderBy: { issueDate: "desc" } }),
    db.ticket.findMany({ where: { ...where, status: { not: "CLOSED" } }, orderBy: { lastReplyAt: "desc" }, take: 5 }),
    db.notification.findMany({ where: { userId: s.user.id }, orderBy: { createdAt: "desc" }, take: 6 }),
  ]);
  const progress = await progressFor(projects.map((p) => p.id));
  const unpaid = invoices.filter((i) => i.type === "INVOICE" && ["SENT", "PARTIAL"].includes(i.status));
  const due = unpaid.reduce((a, i) => a + num(i.total) - num(i.amountPaid), 0);
  const quotes = invoices.filter((i) => i.type === "QUOTE" && i.status === "SENT");
  const active = projects.filter((p) => !["COMPLETED"].includes(p.status));
  const cur = s.workspace.currency;
  return (
    <div className="space-y-6">
      <PageHeader title={`Hi ${s.user.name.split(" ")[0]} 👋`} subtitle={`Welcome to your ${s.workspace.name} client portal.`} />
      {s.workspace.portalWelcome && <div className="card prose-plain p-4 text-sm">{s.workspace.portalWelcome}</div>}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Stat label="Active projects" value={active.length} />
        <Stat label="Waiting for your review" value={deliveries.length} tone={deliveries.length ? "amber" : undefined} />
        <Stat label="Amount due" value={money(due, cur)} tone={due > 0 ? "red" : undefined} hint={`${unpaid.length} unpaid invoice${unpaid.length === 1 ? "" : "s"}`} />
        <Stat label="Open tickets" value={tickets.length} />
      </div>

      {(deliveries.length > 0 || quotes.length > 0) && (
        <Card title="Needs your attention">
          <ul className="divide-y divide-slate-100 dark:divide-slate-800">
            {deliveries.map((d) => (
              <li key={d.id} className="flex items-center justify-between gap-3 py-2 text-sm">
                <span>
                  New delivery on <b className="font-medium">{d.project.name}</b> · {timeAgo(d.createdAt)}
                </span>
                <Link href={`/portal/projects/${d.project.id}?tab=deliveries`} className="btn btn-primary btn-sm">
                  Review
                </Link>
              </li>
            ))}
            {quotes.map((q) => (
              <li key={q.id} className="flex items-center justify-between gap-3 py-2 text-sm">
                <span>
                  Quote <b className="font-medium">{q.number}</b> for {money(q.total, q.currency)} is waiting for your answer
                </span>
                <Link href={`/portal/invoices/${q.id}`} className="btn btn-primary btn-sm">
                  View quote
                </Link>
              </li>
            ))}
          </ul>
        </Card>
      )}

      <div className="grid gap-6 lg:grid-cols-3">
        <Card title="Your projects" className="lg:col-span-2" actions={<Link href="/portal/projects" className="text-sm text-brand-600 hover:underline">All projects</Link>}>
          {active.length === 0 ? (
            <EmptyState title="No active projects." action={<Link href="/portal/services" className="btn btn-secondary btn-sm">Order a service</Link>} />
          ) : (
            <ul className="space-y-4">
              {active.slice(0, 6).map((p) => (
                <li key={p.id}>
                  <div className="mb-1 flex items-center justify-between gap-2 text-sm">
                    <Link href={`/portal/projects/${p.id}`} className="font-medium hover:underline">
                      {p.name}
                    </Link>
                    <div className="flex items-center gap-2">
                      <DueText due={p.dueDate} done={p.status === "COMPLETED"} />
                      <StatusBadge status={p.status} />
                    </div>
                  </div>
                  <Progress value={progress.get(p.id) ?? 0} />
                </li>
              ))}
            </ul>
          )}
        </Card>
        <div className="space-y-6">
          <Card title="Unpaid invoices" actions={<Link href="/portal/invoices" className="text-sm text-brand-600 hover:underline">All</Link>}>
            {unpaid.length === 0 ? (
              <p className="text-sm text-slate-500">You are all paid up. Thank you!</p>
            ) : (
              <ul className="space-y-2 text-sm">
                {unpaid.slice(0, 5).map((i) => (
                  <li key={i.id} className="flex items-center justify-between gap-2">
                    <Link href={`/portal/invoices/${i.id}`} className="hover:underline">
                      {i.number} <span className="text-slate-500">· due {fmtDate(i.dueDate)}</span>
                    </Link>
                    <span className="flex items-center gap-2">
                      {money(num(i.total) - num(i.amountPaid), i.currency)}
                      <StatusBadge status={displayStatus(i)} />
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </Card>
          <Card title="Open tickets" actions={<Link href="/portal/tickets/new" className="text-sm text-brand-600 hover:underline">New ticket</Link>}>
            {tickets.length === 0 ? (
              <p className="text-sm text-slate-500">No open tickets.</p>
            ) : (
              <ul className="space-y-2 text-sm">
                {tickets.map((t) => (
                  <li key={t.id} className="flex items-center justify-between gap-2">
                    <Link href={`/portal/tickets/${t.id}`} className="truncate hover:underline">
                      #{t.number} {t.subject}
                    </Link>
                    <StatusBadge status={t.status} />
                  </li>
                ))}
              </ul>
            )}
          </Card>
          <Card title="Latest updates">
            {notes.length === 0 ? (
              <p className="text-sm text-slate-500">Nothing new.</p>
            ) : (
              <ul className="space-y-2 text-sm">
                {notes.map((n) => (
                  <li key={n.id}>
                    {n.link ? (
                      <Link href={n.link} className="hover:underline">
                        {n.title}
                      </Link>
                    ) : (
                      n.title
                    )}
                    <span className="block text-xs text-slate-500">{timeAgo(n.createdAt)}</span>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>
      </div>
    </div>
  );
}
