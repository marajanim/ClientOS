import { redirect } from "next/navigation";
import { can, requireStaff } from "@/lib/auth";
import { clientOptions, projectOptions, serviceOptions } from "@/lib/queries";
import { num, toInputDate, nowMs } from "@/lib/format";
import { PageHeader } from "@/components/ui";
import { InvoiceEditor } from "@/components/invoice-editor";
import { saveInvoiceAction } from "@/actions/billing";
import { db } from "@/lib/db";

export const metadata = { title: "New invoice" };

export default async function NewInvoicePage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const s = await requireStaff();
  if (!can(s.user.role, "finance")) redirect("/app?denied=1");
  const type = sp.type === "QUOTE" ? "QUOTE" : "INVOICE";
  const [clients, projects, services] = await Promise.all([clientOptions(s.workspaceId), projectOptions(s.workspaceId), serviceOptions(s.workspaceId)]);
  // Prefill from project: budget as one line
  let items: { description: string; quantity: number; unitPrice: number; serviceId?: string | null }[] | undefined;
  if (sp.project) {
    const p = await db.project.findFirst({ where: { id: sp.project, workspaceId: s.workspaceId }, include: { service: true } });
    if (p && num(p.budget) > 0) items = [{ description: p.service ? `${p.service.name}: ${p.name}` : p.name, quantity: 1, unitPrice: num(p.budget), serviceId: p.serviceId }];
  }
  const due = new Date(nowMs() + 7 * 86400000);
  return (
    <div>
      <PageHeader title={type === "QUOTE" ? "New quote" : "New invoice"} subtitle="Saved as a draft. Send it when it's ready; the client sees it in their portal and by email." />
      <InvoiceEditor
        action={saveInvoiceAction}
        type={type}
        clients={clients}
        projects={projects}
        services={services}
        currency={s.workspace.currency}
        defaultTaxRate={num(s.workspace.taxRate)}
        initial={{ clientId: sp.client, projectId: sp.project ?? null, dueDate: toInputDate(due), items }}
      />
    </div>
  );
}
