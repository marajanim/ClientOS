"use client";

import { useMemo, useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import { ActionForm, SubmitButton, type FormAction } from "./forms";

type Line = { description: string; quantity: number; unitPrice: number; serviceId?: string | null };
type Opt = { id: string; name: string };

export function InvoiceEditor({
  action,
  type,
  clients,
  projects,
  services,
  initial,
  currency,
  defaultTaxRate,
}: {
  action: FormAction;
  type: "INVOICE" | "QUOTE";
  clients: Opt[];
  projects: (Opt & { clientId: string | null })[];
  services: (Opt & { price: number; description: string | null })[];
  currency: string;
  defaultTaxRate: number;
  initial?: {
    id?: string;
    clientId?: string;
    projectId?: string | null;
    issueDate?: string;
    dueDate?: string;
    discount?: number;
    taxRate?: number;
    notes?: string | null;
    terms?: string | null;
    items?: Line[];
  };
}) {
  const [clientId, setClientId] = useState(initial?.clientId ?? "");
  const [items, setItems] = useState<Line[]>(initial?.items?.length ? initial.items : [{ description: "", quantity: 1, unitPrice: 0 }]);
  const [discount, setDiscount] = useState(initial?.discount ?? 0);
  const [taxRate, setTaxRate] = useState(initial?.taxRate ?? defaultTaxRate);

  const totals = useMemo(() => {
    const subtotal = items.reduce((a, i) => a + (Number(i.quantity) || 0) * (Number(i.unitPrice) || 0), 0);
    const taxable = Math.max(0, subtotal - (Number(discount) || 0));
    const tax = (taxable * (Number(taxRate) || 0)) / 100;
    return { subtotal, tax, total: taxable + tax };
  }, [items, discount, taxRate]);

  const fmt = (n: number) => `${currency} ${n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  const update = (i: number, patch: Partial<Line>) => setItems((prev) => prev.map((l, j) => (j === i ? { ...l, ...patch } : l)));
  const today = new Date().toLocaleDateString("en-CA");

  return (
    <ActionForm action={action} className="space-y-5">
      {initial?.id && <input type="hidden" name="id" value={initial.id} />}
      <input type="hidden" name="type" value={type} />
      <input type="hidden" name="items" value={JSON.stringify(items)} />
      <div className="card grid gap-4 p-4 sm:grid-cols-2 lg:grid-cols-4">
        <label className="block">
          <span className="label">Client *</span>
          <select name="clientId" required className="input" value={clientId} onChange={(e) => setClientId(e.target.value)}>
            <option value="">Select client…</option>
            {clients.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </label>
        <label className="block">
          <span className="label">Project</span>
          <select name="projectId" className="input" defaultValue={initial?.projectId ?? ""}>
            <option value="">— None —</option>
            {projects
              .filter((p) => !clientId || p.clientId === clientId)
              .map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
          </select>
        </label>
        <label className="block">
          <span className="label">Issue date</span>
          <input type="date" name="issueDate" className="input" defaultValue={initial?.issueDate ?? today} required />
        </label>
        <label className="block">
          <span className="label">{type === "QUOTE" ? "Valid until" : "Due date"}</span>
          <input type="date" name="dueDate" className="input" defaultValue={initial?.dueDate ?? ""} />
        </label>
      </div>

      <div className="card overflow-x-auto">
        <table className="table min-w-[640px]">
          <thead>
            <tr>
              <th className="w-[50%]">Item</th>
              <th className="w-24">Qty</th>
              <th className="w-36">Price</th>
              <th className="w-36 text-right">Amount</th>
              <th className="w-10" />
            </tr>
          </thead>
          <tbody>
            {items.map((l, i) => (
              <tr key={i}>
                <td>
                  <textarea rows={1} className="input" placeholder="Description" value={l.description} onChange={(e) => update(i, { description: e.target.value })} />
                </td>
                <td>
                  <input type="number" step="0.01" min="0" className="input" value={l.quantity} onChange={(e) => update(i, { quantity: Number(e.target.value) })} />
                </td>
                <td>
                  <input type="number" step="0.01" min="0" className="input" value={l.unitPrice} onChange={(e) => update(i, { unitPrice: Number(e.target.value) })} />
                </td>
                <td className="text-right tabular-nums">{fmt((Number(l.quantity) || 0) * (Number(l.unitPrice) || 0))}</td>
                <td>
                  <button type="button" className="btn btn-ghost btn-sm" onClick={() => setItems(items.filter((_, j) => j !== i))} aria-label="Remove line">
                    <Trash2 size={14} />
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        <div className="flex flex-wrap items-center gap-2 border-t border-slate-100 p-3 dark:border-slate-800">
          <button type="button" className="btn btn-secondary btn-sm" onClick={() => setItems([...items, { description: "", quantity: 1, unitPrice: 0 }])}>
            <Plus size={14} /> Add line
          </button>
          {services.length > 0 && (
            <select
              className="input !w-auto !py-1 text-xs"
              value=""
              onChange={(e) => {
                const s = services.find((x) => x.id === e.target.value);
                if (s) setItems([...items.filter((x) => x.description || x.unitPrice), { description: s.name + (s.description ? ` — ${s.description}` : ""), quantity: 1, unitPrice: s.price, serviceId: s.id }]);
              }}
            >
              <option value="">+ Add from services…</option>
              {services.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name} ({s.price})
                </option>
              ))}
            </select>
          )}
        </div>
      </div>

      <div className="grid gap-5 lg:grid-cols-[1fr_320px]">
        <div className="card space-y-4 p-4">
          <label className="block">
            <span className="label">Notes (shown to client)</span>
            <textarea name="notes" rows={3} className="input" defaultValue={initial?.notes ?? ""} />
          </label>
          <label className="block">
            <span className="label">Terms</span>
            <textarea name="terms" rows={2} className="input" defaultValue={initial?.terms ?? ""} />
          </label>
        </div>
        <div className="card space-y-3 p-4 text-sm">
          <div className="flex justify-between">
            <span>Subtotal</span>
            <span className="tabular-nums">{fmt(totals.subtotal)}</span>
          </div>
          <label className="flex items-center justify-between gap-3">
            <span>Discount</span>
            <input name="discount" type="number" step="0.01" min="0" className="input !w-32 text-right" value={discount} onChange={(e) => setDiscount(Number(e.target.value))} />
          </label>
          <label className="flex items-center justify-between gap-3">
            <span>Tax %</span>
            <input name="taxRate" type="number" step="0.01" min="0" className="input !w-32 text-right" value={taxRate} onChange={(e) => setTaxRate(Number(e.target.value))} />
          </label>
          <div className="flex justify-between">
            <span>Tax</span>
            <span className="tabular-nums">{fmt(totals.tax)}</span>
          </div>
          <div className="flex justify-between border-t border-slate-200 pt-3 text-base font-semibold dark:border-slate-700">
            <span>Total</span>
            <span className="tabular-nums">{fmt(totals.total)}</span>
          </div>
          <SubmitButton className="w-full">{initial?.id ? "Save changes" : type === "QUOTE" ? "Create quote" : "Create invoice"}</SubmitButton>
        </div>
      </div>
    </ActionForm>
  );
}
