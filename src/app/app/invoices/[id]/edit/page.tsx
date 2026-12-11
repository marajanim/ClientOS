import { notFound, redirect } from "next/navigation";
import { can, requireStaff } from "@/lib/auth";
import { db } from "@/lib/db";
import { clientOptions, projectOptions, serviceOptions } from "@/lib/queries";
import { num, toInputDate } from "@/lib/format";
import { PageHeader } from "@/components/ui";
import { InvoiceEditor } from "@/components/invoice-editor";
import { saveInvoiceAction } from "@/actions/billing";

export const metadata = { title: "Edit invoice" };

export default async function EditInvoicePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const s = await requireStaff();
  if (!can(s.user.role, "finance")) redirect("/app?denied=1");
  const inv = await db.invoice.findFirst({ where: { id, workspaceId: s.workspaceId }, include: { items: { orderBy: { position: "asc" } } } });
  if (!inv) notFound();
  const [clients, projects, services] = await Promise.all([clientOptions(s.workspaceId), projectOptions(s.workspaceId), serviceOptions(s.workspaceId)]);
  return (
    <div>
      <PageHeader title={`Edit ${inv.number}`} subtitle={inv.status !== "DRAFT" ? "This was already sent. Changes show on the client's copy right away." : undefined} />
      <InvoiceEditor
        action={saveInvoiceAction}
        type={inv.type}
        clients={clients}
        projects={projects}
        services={services}
        currency={inv.currency}
        defaultTaxRate={num(inv.taxRate)}
        initial={{
          id: inv.id,
          clientId: inv.clientId,
          projectId: inv.projectId,
          issueDate: toInputDate(inv.issueDate),
          dueDate: toInputDate(inv.dueDate),
          discount: num(inv.discount),
          taxRate: num(inv.taxRate),
          notes: inv.notes,
          terms: inv.terms,
          items: inv.items.map((i) => ({ description: i.description, quantity: num(i.quantity), unitPrice: num(i.unitPrice), serviceId: i.serviceId })),
        }}
      />
    </div>
  );
}
