import Link from "next/link";
import { Plus } from "lucide-react";
import { redirect } from "next/navigation";
import { can, requireStaff } from "@/lib/auth";
import { db } from "@/lib/db";
import { clientOptions, serviceOptions } from "@/lib/queries";
import { fmtDate, money, num } from "@/lib/format";
import { Card, EmptyState, PageHeader, Stat, StatusBadge } from "@/components/ui";
import { ActionButton, Modal } from "@/components/forms";
import { SubscriptionForm } from "@/components/entity-forms";
import { deleteSubscriptionAction, runRenewalsAction } from "@/actions/billing";

export const metadata = { title: "Retainers" };
const PER_MONTH: Record<string, number> = { MONTHLY: 1, QUARTERLY: 1 / 3, YEARLY: 1 / 12 };

export default async function SubscriptionsPage() {
  const s = await requireStaff();
  if (!can(s.user.role, "finance")) redirect("/app?denied=1");
  const [subs, clients, services] = await Promise.all([
    db.subscription.findMany({ where: { workspaceId: s.workspaceId }, include: { client: { select: { id: true, name: true } }, _count: { select: { invoices: true } } }, orderBy: [{ status: "asc" }, { nextBillingDate: "asc" }] }),
    clientOptions(s.workspaceId),
    serviceOptions(s.workspaceId),
  ]);
  const active = subs.filter((x) => x.status === "ACTIVE");
  const mrr = active.reduce((a, x) => a + num(x.amount) * PER_MONTH[x.interval], 0);
  const cur = s.workspace.currency;
  const dueNow = active.filter((x) => x.nextBillingDate <= new Date()).length;
  return (
    <div>
      <PageHeader
        title="Retainers & recurring billing"
        subtitle="Monthly maintenance, SEO, hosting… An invoice is created automatically on each billing date."
        actions={
          <>
            <ActionButton action={runRenewalsAction} variant="secondary">
              Create due invoices now
            </ActionButton>
            <Modal trigger={<><Plus size={16} /> New retainer</>} title="New retainer" wide>
              <SubscriptionForm clients={clients} services={services} />
            </Modal>
          </>
        }
      />
      <div className="mb-6 grid grid-cols-2 gap-4 lg:grid-cols-3">
        <Stat label="Monthly recurring revenue" value={money(mrr, cur)} tone="green" />
        <Stat label="Active retainers" value={active.length} />
        <Stat label="Due for invoicing" value={dueNow} hint="Created by the daily cron job, or the button above" />
      </div>
      {subs.length === 0 ? (
        <EmptyState title="No retainers yet." hint="Set up recurring billing for clients who pay every month, quarter or year." />
      ) : (
        <Card pad={false}>
          <div className="overflow-x-auto">
            <table className="table">
              <thead>
                <tr>
                  <th>Retainer</th>
                  <th>Client</th>
                  <th className="text-right">Amount</th>
                  <th>Every</th>
                  <th>Next invoice</th>
                  <th>Invoices</th>
                  <th>Status</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {subs.map((x) => (
                  <tr key={x.id}>
                    <td className="font-medium">
                      {x.name}
                      {x.autoSend && <span className="block text-xs font-normal text-slate-500">auto-sends to client</span>}
                    </td>
                    <td>
                      <Link href={`/app/clients/${x.client.id}`} className="hover:underline">
                        {x.client.name}
                      </Link>
                    </td>
                    <td className="text-right tabular-nums">{money(x.amount, x.currency)}</td>
                    <td>{x.interval.toLowerCase().replace("ly", "")}</td>
                    <td>{x.status === "ACTIVE" ? fmtDate(x.nextBillingDate) : "—"}</td>
                    <td>
                      <Link href={`/app/clients/${x.client.id}?tab=invoices`} className="hover:underline">
                        {x._count.invoices}
                      </Link>
                    </td>
                    <td>
                      <StatusBadge status={x.status} />
                    </td>
                    <td className="whitespace-nowrap text-right">
                      <Modal trigger="Edit" title="Edit retainer" wide triggerClass="btn btn-ghost btn-sm">
                        <SubscriptionForm sub={x} clients={clients} services={services} />
                      </Modal>
                      <ActionButton action={deleteSubscriptionAction} fields={{ id: x.id }} variant="ghost" confirm="Delete this retainer? Invoices already created are kept.">
                        Delete
                      </ActionButton>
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
