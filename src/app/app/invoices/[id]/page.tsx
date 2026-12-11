import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ExternalLink, Pencil, Send, Trash2 } from "lucide-react";
import { can, requireStaff } from "@/lib/auth";
import { db } from "@/lib/db";
import { appUrl, mailEnabled } from "@/lib/mail";
import { fmtDate, fmtDateTime, money, num } from "@/lib/format";
import { Card, PageHeader } from "@/components/ui";
import { ActionButton, Modal } from "@/components/forms";
import { PaymentForm } from "@/components/entity-forms";
import { InvoiceDocument } from "@/components/invoice-document";
import { PrintButton } from "@/components/print-button";
import { convertQuoteAction, deleteInvoiceAction, deletePaymentAction, sendInvoiceAction, setInvoiceStatusAction } from "@/actions/billing";

export const metadata = { title: "Invoice" };
const METHOD: Record<string, string> = { BANK: "Bank", CASH: "Cash", BKASH: "bKash", NAGAD: "Nagad", ROCKET: "Rocket", CARD: "Card", PAYPAL: "PayPal", OTHER: "Other" };

export default async function InvoicePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const s = await requireStaff();
  if (!can(s.user.role, "finance")) redirect("/app?denied=1");
  const inv = await db.invoice.findFirst({
    where: { id, workspaceId: s.workspaceId },
    include: { client: true, items: { orderBy: { position: "asc" } }, payments: { orderBy: { paidAt: "desc" } }, project: { select: { id: true, name: true } }, subscription: { select: { id: true, name: true } } },
  });
  if (!inv) notFound();
  const converted = inv.convertedToId ? await db.invoice.findUnique({ where: { id: inv.convertedToId }, select: { id: true, number: true } }) : null;
  const balance = num(inv.total) - num(inv.amountPaid);
  const isQuote = inv.type === "QUOTE";
  const publicLink = appUrl(`/i/${inv.publicToken}`);

  return (
    <div>
      <PageHeader
        title={`${isQuote ? "Quote" : "Invoice"} ${inv.number}`}
        subtitle={
          <>
            <Link href={`/app/clients/${inv.client.id}`} className="link">
              {inv.client.name}
            </Link>
            {inv.project && (
              <>
                {" · "}
                <Link href={`/app/projects/${inv.project.id}`} className="link">
                  {inv.project.name}
                </Link>
              </>
            )}
            {inv.subscription && <> · from retainer “{inv.subscription.name}”</>}
            {inv.sentAt && <> · sent {fmtDateTime(inv.sentAt)}</>}
          </>
        }
        actions={
          <>
            {inv.status !== "VOID" && inv.status !== "CONVERTED" && (
              <ActionButton action={sendInvoiceAction} fields={{ id: inv.id }} variant="primary" confirm={mailEnabled() ? `Email this ${isQuote ? "quote" : "invoice"} to the client's portal users / email?` : undefined}>
                <Send size={14} /> {inv.status === "DRAFT" ? "Send" : "Send again"}
              </ActionButton>
            )}
            <Link href={`/app/invoices/${inv.id}/edit`} className="btn btn-secondary btn-sm">
              <Pencil size={14} /> Edit
            </Link>
            {inv.status !== "DRAFT" && (
              <a href={publicLink} target="_blank" rel="noreferrer" className="btn btn-secondary btn-sm">
                <ExternalLink size={14} /> Public link
              </a>
            )}
            <PrintButton />
            {isQuote && ["SENT", "ACCEPTED", "DRAFT"].includes(inv.status) && (
              <ActionButton action={convertQuoteAction} fields={{ id: inv.id }} confirm="Create an invoice from this quote?">
                Convert to invoice
              </ActionButton>
            )}
            {!isQuote && inv.status !== "VOID" && inv.status !== "PAID" && (
              <ActionButton action={setInvoiceStatusAction} fields={{ id: inv.id, status: "VOID" }} variant="ghost" confirm="Void this invoice? It stays in your records but won't count as owed.">
                Void
              </ActionButton>
            )}
            {isQuote && inv.status === "SENT" && (
              <>
                <ActionButton action={setInvoiceStatusAction} fields={{ id: inv.id, status: "ACCEPTED" }} variant="ghost">
                  Mark accepted
                </ActionButton>
                <ActionButton action={setInvoiceStatusAction} fields={{ id: inv.id, status: "DECLINED" }} variant="ghost">
                  Mark declined
                </ActionButton>
              </>
            )}
            {can(s.user.role, "delete") && (
              <ActionButton action={deleteInvoiceAction} fields={{ id: inv.id }} variant="ghost" confirm={`Delete ${inv.number} and its payments? This can't be undone.`}>
                <Trash2 size={15} className="text-rose-500" />
              </ActionButton>
            )}
          </>
        }
      />
      {inv.status === "DRAFT" && <p className="no-print mb-4 rounded-lg bg-slate-100 px-4 py-2 text-sm text-slate-600 dark:bg-slate-800 dark:text-slate-300">Draft: the client can&apos;t see it yet. Press Send to share it{mailEnabled() ? " by email and" : ""} in their portal.</p>}
      {converted && (
        <p className="no-print mb-4 rounded-lg bg-indigo-50 px-4 py-2 text-sm text-indigo-700 dark:bg-indigo-950/40 dark:text-indigo-300">
          Converted to invoice{" "}
          <Link href={`/app/invoices/${converted.id}`} className="font-medium underline">
            {converted.number}
          </Link>
          .
        </p>
      )}
      <div className="grid gap-6 xl:grid-cols-[1fr_340px]">
        <InvoiceDocument inv={inv} ws={s.workspace} />
        {!isQuote && (
          <div className="no-print space-y-6">
            <Card
              title="Payments"
              actions={
                inv.status !== "VOID" &&
                balance > 0.005 && (
                  <Modal trigger="Record payment" title={`Record payment · ${inv.number}`} triggerClass="btn btn-primary btn-sm">
                    <PaymentForm invoiceId={inv.id} balance={balance} />
                  </Modal>
                )
              }
            >
              <p className="mb-3 text-sm">
                Balance due: <b className={balance > 0.005 ? "text-rose-600" : "text-emerald-600"}>{money(balance, inv.currency)}</b>
              </p>
              {inv.payments.length === 0 ? (
                <p className="text-sm text-slate-500">No payments recorded.</p>
              ) : (
                <ul className="space-y-2 text-sm">
                  {inv.payments.map((p) => (
                    <li key={p.id} className="flex items-center justify-between gap-2 rounded-lg border border-slate-100 p-2 dark:border-slate-800">
                      <div>
                        <p className="font-medium">{money(p.amount, inv.currency)}</p>
                        <p className="text-xs text-slate-500">
                          {fmtDate(p.paidAt)} · {METHOD[p.method]}
                          {p.reference && ` · ${p.reference}`}
                        </p>
                        {p.note && <p className="text-xs text-slate-500">{p.note}</p>}
                      </div>
                      <ActionButton action={deletePaymentAction} fields={{ id: p.id }} variant="ghost" confirm="Delete this payment?">
                        <Trash2 size={13} />
                      </ActionButton>
                    </li>
                  ))}
                </ul>
              )}
            </Card>
            {inv.status !== "DRAFT" && (
              <Card title="Share">
                <p className="mb-2 text-xs text-slate-500">Anyone with this link can view and print the invoice:</p>
                <input readOnly value={publicLink} className="input text-xs" />
              </Card>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
