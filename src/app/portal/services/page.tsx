import { requireClient } from "@/lib/auth";
import { db } from "@/lib/db";
import { money } from "@/lib/format";
import { EmptyState, PageHeader } from "@/components/ui";
import { ActionForm, Modal, SubmitButton } from "@/components/forms";
import { clientRequestServiceAction } from "@/actions/portal";

export const metadata = { title: "Order a service" };

export default async function PortalServices() {
  const s = await requireClient();
  const services = await db.service.findMany({ where: { workspaceId: s.workspaceId, isActive: true, showInPortal: true }, orderBy: [{ category: "asc" }, { name: "asc" }] });
  return (
    <div>
      <PageHeader title="Order a service" subtitle="Pick what you need and tell us a bit about it. The team replies with next steps." />
      {services.length === 0 ? (
        <EmptyState title="No services listed yet." />
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {services.map((svc) => (
            <div key={svc.id} className="card flex flex-col p-4">
              {svc.category && <p className="text-xs uppercase tracking-wide text-slate-500">{svc.category}</p>}
              <h3 className="font-semibold">{svc.name}</h3>
              <p className="mt-1 flex-1 text-sm text-slate-600 dark:text-slate-400">{svc.description}</p>
              <div className="mt-3 flex items-center justify-between">
                <span className="font-semibold">
                  {money(svc.price, s.workspace.currency)}
                  <span className="text-xs font-normal text-slate-500">{svc.pricingType === "HOURLY" ? " / hour" : svc.pricingType === "MONTHLY" ? " / month" : ""}</span>
                </span>
                <Modal trigger="Request" title={`Request: ${svc.name}`} triggerClass="btn btn-primary btn-sm">
                  <ActionForm action={clientRequestServiceAction} className="space-y-3">
                    <input type="hidden" name="serviceId" value={svc.id} />
                    <textarea name="details" rows={5} className="input" placeholder="Tell us what you need, deadlines, links…" />
                    <SubmitButton pendingText="Sending…">Send request</SubmitButton>
                  </ActionForm>
                </Modal>
              </div>
              {svc.deliveryDays && <p className="mt-1 text-xs text-slate-500">Usually delivered in {svc.deliveryDays} days</p>}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
