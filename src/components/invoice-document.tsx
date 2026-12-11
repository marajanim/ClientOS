import { fmtDate, money, num } from "@/lib/format";
import { StatusBadge } from "./ui";
import { isOverdue } from "@/lib/billing-shared";

type Inv = {
  type: string;
  number: string;
  status: string;
  issueDate: Date;
  dueDate: Date | null;
  currency: string;
  subtotal: unknown;
  discount: unknown;
  taxRate: unknown;
  taxAmount: unknown;
  total: unknown;
  amountPaid: unknown;
  notes: string | null;
  terms: string | null;
  client: { name: string; contactName: string | null; email: string | null; phone: string | null; address: string | null };
  items: { id: string; description: string; quantity: unknown; unitPrice: unknown; amount: unknown }[];
};
type Ws = { name: string; email: string | null; phone: string | null; address: string | null; website: string | null; logoUrl: string | null; brandColor: string; taxName: string; invoiceFooter: string | null; paymentInfo: string | null; timezone: string };

export function InvoiceDocument({ inv, ws }: { inv: Inv; ws: Ws }) {
  const due = num(inv.total) - num(inv.amountPaid);
  const overdue = isOverdue(inv);
  const label = inv.type === "QUOTE" ? "Quote" : "Invoice";
  return (
    <div className="card mx-auto max-w-3xl overflow-hidden bg-white text-slate-800 print:border-0 print:shadow-none dark:bg-white dark:text-slate-800">
      <div className="h-1.5" style={{ background: ws.brandColor }} />
      <div className="p-8 sm:p-10">
        <div className="flex flex-wrap items-start justify-between gap-6">
          <div>
            {ws.logoUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={ws.logoUrl} alt={ws.name} className="mb-3 h-12 w-auto object-contain" />
            ) : (
              <p className="mb-2 text-xl font-bold" style={{ color: ws.brandColor }}>
                {ws.name}
              </p>
            )}
            <div className="text-sm leading-relaxed text-slate-600">
              {ws.logoUrl && <p className="font-semibold text-slate-800">{ws.name}</p>}
              {ws.address && <p className="whitespace-pre-line">{ws.address}</p>}
              {ws.email && <p>{ws.email}</p>}
              {ws.phone && <p>{ws.phone}</p>}
              {ws.website && <p>{ws.website}</p>}
            </div>
          </div>
          <div className="text-right">
            <p className="text-3xl font-light uppercase tracking-widest text-slate-400">{label}</p>
            <p className="mt-1 text-lg font-semibold">{inv.number}</p>
            <div className="mt-2">{overdue ? <StatusBadge status="OVERDUE" /> : <StatusBadge status={inv.status} />}</div>
          </div>
        </div>

        <div className="mt-8 grid gap-6 sm:grid-cols-2">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">Bill to</p>
            <p className="mt-1 font-semibold">{inv.client.name}</p>
            <div className="text-sm text-slate-600">
              {inv.client.contactName && <p>{inv.client.contactName}</p>}
              {inv.client.address && <p className="whitespace-pre-line">{inv.client.address}</p>}
              {inv.client.email && <p>{inv.client.email}</p>}
              {inv.client.phone && <p>{inv.client.phone}</p>}
            </div>
          </div>
          <div className="text-sm sm:text-right">
            <p>
              <span className="text-slate-500">Issue date:</span> {fmtDate(inv.issueDate, ws.timezone)}
            </p>
            <p>
              <span className="text-slate-500">{inv.type === "QUOTE" ? "Valid until" : "Due date"}:</span> {fmtDate(inv.dueDate, ws.timezone)}
            </p>
          </div>
        </div>

        <table className="mt-8 w-full text-sm">
          <thead>
            <tr className="border-b-2 border-slate-200 text-left text-xs uppercase tracking-wide text-slate-500">
              <th className="py-2">Description</th>
              <th className="py-2 text-right">Qty</th>
              <th className="py-2 text-right">Price</th>
              <th className="py-2 text-right">Amount</th>
            </tr>
          </thead>
          <tbody>
            {inv.items.map((i) => (
              <tr key={i.id} className="border-b border-slate-100 align-top">
                <td className="whitespace-pre-line py-3 pr-4">{i.description}</td>
                <td className="py-3 text-right tabular-nums">{num(i.quantity)}</td>
                <td className="py-3 text-right tabular-nums">{money(i.unitPrice, inv.currency)}</td>
                <td className="py-3 text-right tabular-nums">{money(i.amount, inv.currency)}</td>
              </tr>
            ))}
          </tbody>
        </table>

        <div className="mt-6 ml-auto w-full max-w-xs space-y-1.5 text-sm">
          <Row k="Subtotal" v={money(inv.subtotal, inv.currency)} />
          {num(inv.discount) > 0 && <Row k="Discount" v={`- ${money(inv.discount, inv.currency)}`} />}
          {num(inv.taxRate) > 0 && <Row k={`${ws.taxName} (${num(inv.taxRate)}%)`} v={money(inv.taxAmount, inv.currency)} />}
          <div className="flex justify-between border-t border-slate-200 pt-2 text-base font-semibold">
            <span>Total</span>
            <span className="tabular-nums">{money(inv.total, inv.currency)}</span>
          </div>
          {inv.type === "INVOICE" && num(inv.amountPaid) > 0 && <Row k="Paid" v={`- ${money(inv.amountPaid, inv.currency)}`} />}
          {inv.type === "INVOICE" && (
            <div className="flex justify-between rounded-lg px-3 py-2 font-semibold" style={{ background: `${ws.brandColor}14`, color: ws.brandColor }}>
              <span>Balance due</span>
              <span className="tabular-nums">{money(Math.max(0, due), inv.currency)}</span>
            </div>
          )}
        </div>

        {(inv.notes || inv.terms || (inv.type === "INVOICE" && ws.paymentInfo)) && (
          <div className="mt-10 grid gap-6 text-sm sm:grid-cols-2">
            {inv.type === "INVOICE" && ws.paymentInfo && (
              <div>
                <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">How to pay</p>
                <p className="mt-1 whitespace-pre-line text-slate-600">{ws.paymentInfo}</p>
              </div>
            )}
            {inv.notes && (
              <div>
                <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">Notes</p>
                <p className="mt-1 whitespace-pre-line text-slate-600">{inv.notes}</p>
              </div>
            )}
            {inv.terms && (
              <div>
                <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">Terms</p>
                <p className="mt-1 whitespace-pre-line text-slate-600">{inv.terms}</p>
              </div>
            )}
          </div>
        )}
        {ws.invoiceFooter && <p className="mt-10 border-t border-slate-100 pt-4 text-center text-xs text-slate-500">{ws.invoiceFooter}</p>}
      </div>
    </div>
  );
}

function Row({ k, v }: { k: string; v: string }) {
  return (
    <div className="flex justify-between text-slate-600">
      <span>{k}</span>
      <span className="tabular-nums">{v}</span>
    </div>
  );
}
