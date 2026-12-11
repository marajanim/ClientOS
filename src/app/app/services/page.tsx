import { Plus } from "lucide-react";
import { can, requireStaff } from "@/lib/auth";
import { db } from "@/lib/db";
import { money } from "@/lib/format";
import { Badge, Card, EmptyState, PageHeader } from "@/components/ui";
import { ActionButton, Modal } from "@/components/forms";
import { ServiceForm } from "@/components/entity-forms";
import { deleteServiceAction } from "@/actions/crm";

export const metadata = { title: "Services" };
const UNIT: Record<string, string> = { FIXED: "", HOURLY: " / hour", MONTHLY: " / month", QUOTE: "" };

export default async function ServicesPage() {
  const s = await requireStaff();
  const manage = can(s.user.role, "services.manage");
  const services = await db.service.findMany({ where: { workspaceId: s.workspaceId }, include: { _count: { select: { projects: true } } }, orderBy: [{ isActive: "desc" }, { category: "asc" }, { name: "asc" }] });
  return (
    <div>
      <PageHeader
        title="Services"
        subtitle="Your service catalogue. Use it on projects and invoices; clients can request services from their portal."
        actions={
          manage && (
            <Modal trigger={<><Plus size={16} /> New service</>} title="New service" wide>
              <ServiceForm />
            </Modal>
          )
        }
      />
      {services.length === 0 ? (
        <EmptyState title="No services yet." hint="Add what you sell, like Website design, SEO retainer, App development." />
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {services.map((sv) => (
            <Card key={sv.id} className={sv.isActive ? "" : "opacity-60"}>
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="font-semibold">{sv.name}</p>
                  <p className="text-xs text-slate-500">{sv.category ?? "Uncategorised"}</p>
                </div>
                <p className="whitespace-nowrap font-semibold">{sv.pricingType === "QUOTE" ? "On quote" : `${money(sv.price, s.workspace.currency)}${UNIT[sv.pricingType]}`}</p>
              </div>
              {sv.description && <p className="mt-2 line-clamp-3 text-sm text-slate-600 dark:text-slate-400">{sv.description}</p>}
              <div className="mt-3 flex flex-wrap items-center gap-1">
                {!sv.isActive && <Badge tone="gray">inactive</Badge>}
                {sv.showInPortal && sv.isActive && <Badge tone="blue">in portal</Badge>}
                {sv.deliveryDays ? <Badge>{sv.deliveryDays} days</Badge> : null}
                <Badge>{sv._count.projects} projects</Badge>
              </div>
              {manage && (
                <div className="mt-3 flex gap-1">
                  <Modal trigger="Edit" title="Edit service" wide triggerClass="btn btn-secondary btn-sm">
                    <ServiceForm service={sv} />
                  </Modal>
                  <ActionButton action={deleteServiceAction} fields={{ id: sv.id }} variant="ghost" confirm="Delete this service? Projects and invoices that used it keep their data.">
                    Delete
                  </ActionButton>
                </div>
              )}
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
