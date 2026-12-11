import Link from "next/link";
import { notFound } from "next/navigation";
import { requireClient } from "@/lib/auth";
import { db } from "@/lib/db";
import { fmtDate, money } from "@/lib/format";
import { Card } from "@/components/ui";
import { ActionForm, SubmitButton } from "@/components/forms";
import { InvoiceDocument } from "@/components/invoice-document";
import { PrintButton } from "@/components/print-button";
import { respondQuoteAction } from "@/actions/portal";

export const metadata = { title: "Invoice" };

export default async function PortalInvoice({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const s = await requireClient();
  const inv = await db.invoice.findFirst({
    where: { id, workspaceId: s.workspaceId, clientId: s.clientId, status: { not: "DRAFT" } },
    include: { client: true, items: { orderBy: { position: "asc" } }, workspace: true, payments: { orderBy: { paidAt: "desc" } } },
  });
  if (!inv) notFound();
  const isQuote = inv.type === "QUOTE";
  return (
    <div className="space-y-4">
      <div className="no-print flex flex-wrap items-center justify-between gap-2">
        <Link href="/portal/invoices" className="text-sm text-slate-500 hover:underline">
          ← All invoices
        </Link>
        <PrintButton />
      </div>
      {isQuote && inv.status === "SENT" && (
        <Card title="Do you accept this quote?" className="no-print">
          <div className="flex flex-wrap gap-2">
            <ActionForm action={respondQuoteAction} showSuccess confirm={`Accept quote ${inv.number}?`}>
              <input type="hidden" name="id" value={inv.id} />
              <input type="hidden" name="decision" value="ACCEPTED" />
              <SubmitButton>Accept quote</SubmitButton>
            </ActionForm>
            <ActionForm action={respondQuoteAction} showSuccess confirm="Decline this quote?">
              <input type="hidden" name="id" value={inv.id} />
              <input type="hidden" name="decision" value="DECLINED" />
              <SubmitButton variant="secondary">Decline</SubmitButton>
            </ActionForm>
          </div>
        </Card>
      )}
      {!isQuote && inv.payments.length > 0 && (
        <Card title="Payments received" className="no-print">
          <ul className="space-y-1 text-sm">
            {inv.payments.map((p) => (
              <li key={p.id} className="flex justify-between gap-2">
                <span>
                  {fmtDate(p.paidAt)} · {p.method.toLowerCase()}
                  {p.reference && ` · ${p.reference}`}
                </span>
                <b className="font-medium">{money(p.amount, inv.currency)}</b>
              </li>
            ))}
          </ul>
        </Card>
      )}
      <InvoiceDocument inv={inv} ws={inv.workspace} />
    </div>
  );
}
