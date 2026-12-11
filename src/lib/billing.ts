import "server-only";
import { randomBytes } from "node:crypto";
import { db } from "./db";
import { num } from "./format";
import type { Prisma } from "@/generated/prisma/client";

export function publicToken() {
  return randomBytes(18).toString("base64url");
}

export type LineInput = { description: string; quantity: number; unitPrice: number; serviceId?: string | null };

export function computeTotals(items: LineInput[], discount: number, taxRate: number) {
  const subtotal = round2(items.reduce((a, i) => a + i.quantity * i.unitPrice, 0));
  const taxable = Math.max(0, subtotal - discount);
  const taxAmount = round2((taxable * taxRate) / 100);
  const total = round2(taxable + taxAmount);
  return { subtotal, taxAmount, total };
}

export function round2(n: number) {
  return Math.round(n * 100) / 100;
}

/** Reserve the next invoice/quote number for a workspace (atomic increment). */
export async function nextNumber(tx: Prisma.TransactionClient, workspaceId: string, type: "INVOICE" | "QUOTE") {
  const ws = await tx.workspace.update({
    where: { id: workspaceId },
    data: type === "INVOICE" ? { nextInvoiceNumber: { increment: 1 } } : { nextQuoteNumber: { increment: 1 } },
  });
  const n = type === "INVOICE" ? ws.nextInvoiceNumber - 1 : ws.nextQuoteNumber - 1;
  return `${type === "INVOICE" ? ws.invoicePrefix : ws.quotePrefix}${n}`;
}

/** Recalculate amountPaid + status from payments. */
export async function refreshInvoicePaid(invoiceId: string) {
  const inv = await db.invoice.findUnique({ where: { id: invoiceId }, include: { payments: true } });
  if (!inv || inv.type !== "INVOICE") return;
  const paid = round2(inv.payments.reduce((a, p) => a + num(p.amount), 0));
  let status = inv.status;
  if (inv.status !== "VOID" && inv.status !== "DRAFT") {
    if (paid >= num(inv.total) && num(inv.total) > 0) status = "PAID";
    else if (paid > 0) status = "PARTIAL";
    else status = "SENT";
  } else if (inv.status === "DRAFT" && paid > 0) {
    status = paid >= num(inv.total) ? "PAID" : "PARTIAL";
  }
  await db.invoice.update({ where: { id: invoiceId }, data: { amountPaid: paid, status } });
}

export { isOverdue, displayStatus } from "./billing-shared";

export function addInterval(d: Date, interval: "MONTHLY" | "QUARTERLY" | "YEARLY") {
  const n = new Date(d);
  if (interval === "MONTHLY") n.setMonth(n.getMonth() + 1);
  else if (interval === "QUARTERLY") n.setMonth(n.getMonth() + 3);
  else n.setFullYear(n.getFullYear() + 1);
  return n;
}

/**
 * Create invoices for every active subscription whose nextBillingDate has passed.
 * Safe to run many times (each run moves nextBillingDate forward).
 */
export async function runRenewals(workspaceId?: string) {
  const due = await db.subscription.findMany({
    where: { status: "ACTIVE", nextBillingDate: { lte: new Date() }, ...(workspaceId ? { workspaceId } : {}) },
    include: { workspace: true, client: true },
  });
  let created = 0;
  for (const sub of due) {
    let next = sub.nextBillingDate;
    // catch up at most 12 periods
    for (let i = 0; i < 12 && next <= new Date(); i++) {
      const periodStart = next;
      const periodEnd = addInterval(next, sub.interval);
      await db.$transaction(async (tx) => {
        const number = await nextNumber(tx, sub.workspaceId, "INVOICE");
        const amount = num(sub.amount);
        const taxRate = num(sub.workspace.taxRate);
        const t = computeTotals([{ description: sub.name, quantity: 1, unitPrice: amount }], 0, taxRate);
        await tx.invoice.create({
          data: {
            workspaceId: sub.workspaceId,
            clientId: sub.clientId,
            subscriptionId: sub.id,
            type: "INVOICE",
            number,
            status: sub.autoSend ? "SENT" : "DRAFT",
            sentAt: sub.autoSend ? new Date() : null,
            issueDate: periodStart,
            dueDate: new Date(periodStart.getTime() + sub.dueInDays * 86400000),
            currency: sub.currency,
            subtotal: t.subtotal,
            taxRate,
            taxAmount: t.taxAmount,
            total: t.total,
            publicToken: publicToken(),
            notes: `Billing period: ${periodStart.toISOString().slice(0, 10)} to ${new Date(periodEnd.getTime() - 86400000).toISOString().slice(0, 10)}`,
            items: { create: [{ description: sub.name, quantity: 1, unitPrice: amount, amount, serviceId: sub.serviceId }] },
          },
        });
        await tx.subscription.update({ where: { id: sub.id }, data: { nextBillingDate: periodEnd } });
      });
      created++;
      next = periodEnd;
    }
  }
  return created;
}
