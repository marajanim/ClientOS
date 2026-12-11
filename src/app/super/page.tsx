import Link from "next/link";
import { db } from "@/lib/db";
import { requireSuper } from "@/lib/auth";
import { fmtDate, money, num, nowMs } from "@/lib/format";
import { Card, PageHeader, Stat, StatusBadge } from "@/components/ui";
import { ActionButton } from "@/components/forms";
import { runAllRenewalsAction } from "@/actions/super";

export const metadata = { title: "Super admin" };

export default async function SuperHome() {
  await requireSuper();
  const soon = new Date(nowMs() + 7 * 86400000);
  const [workspaces, users, clients, projects] = await Promise.all([
    db.workspace.findMany({ include: { plan: true, _count: { select: { users: true, clients: true, projects: true } } }, orderBy: { createdAt: "desc" } }),
    db.user.count({ where: { kind: "STAFF" } }),
    db.user.count({ where: { kind: "CLIENT" } }),
    db.project.count(),
  ]);
  const active = workspaces.filter((w) => w.status === "ACTIVE");
  const mrr = active.reduce((a, w) => a + num(w.plan?.priceMonthly), 0);
  const attention = workspaces.filter((w) => (w.status === "TRIAL" && w.trialEndsAt && w.trialEndsAt < soon) || (w.status === "ACTIVE" && w.paidUntil && w.paidUntil < soon));
  return (
    <div className="space-y-6">
      <PageHeader
        title="Platform overview"
        subtitle="Every business (workspace) using your ClientOS."
        actions={
          <Link href="/super/workspaces?new=1" className="btn btn-primary">
            New workspace
          </Link>
        }
      />
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-5">
        <Stat label="Workspaces" value={workspaces.length} hint={`${active.length} active · ${workspaces.filter((w) => w.status === "TRIAL").length} trial`} />
        <Stat label="Monthly revenue (plans)" value={money(mrr, "BDT")} tone="green" />
        <Stat label="Team users" value={users} />
        <Stat label="Client logins" value={clients} />
        <Stat label="Projects" value={projects} />
      </div>
      <div className="grid gap-6 lg:grid-cols-3">
        <Card title="Recent workspaces" className="lg:col-span-2" pad={false}>
          <table className="table">
            <thead>
              <tr>
                <th>Workspace</th>
                <th>Plan</th>
                <th>Users</th>
                <th>Status</th>
                <th>Created</th>
              </tr>
            </thead>
            <tbody>
              {workspaces.slice(0, 10).map((w) => (
                <tr key={w.id}>
                  <td>
                    <Link href={`/super/workspaces/${w.id}`} className="font-medium hover:underline">
                      {w.name}
                    </Link>
                  </td>
                  <td>{w.plan?.name ?? "—"}</td>
                  <td>{w._count.users}</td>
                  <td>
                    <StatusBadge status={w.status} />
                  </td>
                  <td>{fmtDate(w.createdAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
        <div className="space-y-6">
          <Card title="Trials and payments ending within 7 days">
            {attention.length === 0 ? (
              <p className="text-sm text-slate-500">Nothing due.</p>
            ) : (
              <ul className="space-y-2 text-sm">
                {attention.map((w) => (
                  <li key={w.id} className="flex justify-between gap-2">
                    <Link href={`/super/workspaces/${w.id}`} className="hover:underline">
                      {w.name}
                    </Link>
                    <span className="text-slate-500">{w.status === "TRIAL" ? `trial ends ${fmtDate(w.trialEndsAt)}` : `paid until ${fmtDate(w.paidUntil)}`}</span>
                  </li>
                ))}
              </ul>
            )}
          </Card>
          <Card title="Retainer renewals">
            <p className="mb-3 text-sm text-slate-500">Creates due renewal invoices for every workspace. The cron URL does this automatically each day (see README).</p>
            <ActionButton action={runAllRenewalsAction} variant="secondary">
              Run renewals now
            </ActionButton>
          </Card>
        </div>
      </div>
    </div>
  );
}
