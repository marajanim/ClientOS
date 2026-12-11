"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { requirePermission } from "@/lib/auth";
import { run, str, required, numVal, oneOf, bool, dateVal, type ActionState } from "@/lib/action";
import { computeTotals, nextNumber, publicToken, refreshInvoicePaid, runRenewals, type LineInput } from "@/lib/billing";
import { clientUserIds, logActivity, notify } from "@/lib/events";
import { appUrl, sendMail } from "@/lib/mail";
import { money } from "@/lib/format";
import { filesFrom, saveUploads } from "@/lib/storage";

const refresh = () => revalidatePath("/", "layout");

function parseItems(fd: FormData): LineInput[] {
  let raw: unknown;
  try {
    raw = JSON.parse(str(fd, "items") || "[]");
  } catch {
    throw new Error("Bad line items");
  }
  if (!Array.isArray(raw)) throw new Error("Bad line items");
  const items = raw
    .map((r) => ({
      description: String(r?.description ?? "").trim(),
      quantity: Number(r?.quantity) || 0,
      unitPrice: Number(r?.unitPrice) || 0,
      serviceId: typeof r?.serviceId === "string" && r.serviceId ? r.serviceId : null,
    }))
    .filter((i) => i.description || i.unitPrice);
  if (!items.length) throw new Error("Add at least one line item.");
  for (const i of items) if (!i.description) throw new Error("Every line needs a description.");
  return items;
}

export async function saveInvoiceAction(_p: ActionState, fd: FormData): Promise<ActionState> {
  let dest = "";
  const res = await run(async () => {
    const s = await requirePermission("finance");
    const id = str(fd, "id");
    const type = oneOf(str(fd, "type"), ["INVOICE", "QUOTE"] as const, "INVOICE");
    const client = await db.client.findFirst({ where: { id: str(fd, "clientId"), workspaceId: s.workspaceId } });
    if (!client) throw new Error("Choose a client.");
    const projectId = str(fd, "projectId") || null;
    if (projectId && !(await db.project.findFirst({ where: { id: projectId, workspaceId: s.workspaceId } }))) throw new Error("Project not found");
    const items = parseItems(fd);
    const serviceIds = items.map((i) => i.serviceId).filter((x): x is string => !!x);
    const okServices = new Set((await db.service.findMany({ where: { id: { in: serviceIds }, workspaceId: s.workspaceId }, select: { id: true } })).map((x) => x.id));
    const discount = numVal(fd, "discount", 0);
    const taxRate = numVal(fd, "taxRate", 0);
    const t = computeTotals(items, discount, taxRate);
    const base = {
      clientId: client.id,
      projectId,
      issueDate: dateVal(fd, "issueDate") ?? new Date(),
      dueDate: dateVal(fd, "dueDate"),
      discount,
      taxRate,
      subtotal: t.subtotal,
      taxAmount: t.taxAmount,
      total: t.total,
      notes: str(fd, "notes") || null,
      terms: str(fd, "terms") || null,
    };
    const itemRows = items.map((i, idx) => ({
      description: i.description,
      quantity: i.quantity,
      unitPrice: i.unitPrice,
      amount: Math.round(i.quantity * i.unitPrice * 100) / 100,
      serviceId: i.serviceId && okServices.has(i.serviceId) ? i.serviceId : null,
      position: idx,
    }));
    if (id) {
      const inv = await db.invoice.findFirst({ where: { id, workspaceId: s.workspaceId } });
      if (!inv) throw new Error("Not found");
      await db.$transaction([db.invoiceItem.deleteMany({ where: { invoiceId: id } }), db.invoice.update({ where: { id }, data: { ...base, items: { create: itemRows } } })]);
      await refreshInvoicePaid(id);
      dest = `/app/invoices/${id}`;
      return;
    }
    const inv = await db.$transaction(async (tx) => {
      const number = await nextNumber(tx, s.workspaceId, type);
      return tx.invoice.create({
        data: { ...base, workspaceId: s.workspaceId, type, number, currency: s.workspace.currency, publicToken: publicToken(), items: { create: itemRows } },
      });
    });
    await logActivity({ workspaceId: s.workspaceId, userId: s.user.id, action: `${type.toLowerCase()}.create`, entityType: "invoice", entityId: inv.id, message: `created ${type === "QUOTE" ? "quote" : "invoice"} ${inv.number} for ${client.name}` });
    dest = `/app/invoices/${inv.id}`;
  });
  if (res?.ok && dest) {
    refresh();
    redirect(dest);
  }
  return res;
}

export async function sendInvoiceAction(_p: ActionState, fd: FormData): Promise<ActionState> {
  return run(async () => {
    const s = await requirePermission("finance");
    const inv = await db.invoice.findFirst({ where: { id: str(fd, "id"), workspaceId: s.workspaceId }, include: { client: true } });
    if (!inv) throw new Error("Not found");
    if (inv.status === "DRAFT") await db.invoice.update({ where: { id: inv.id }, data: { status: "SENT", sentAt: new Date() } });
    else await db.invoice.update({ where: { id: inv.id }, data: { sentAt: new Date() } });
    const label = inv.type === "QUOTE" ? "Quote" : "Invoice";
    const portalUsers = await clientUserIds(inv.clientId);
    await notify({ userIds: portalUsers, workspaceId: s.workspaceId, title: `${label} ${inv.number} from ${s.workspace.name}`, body: `Total ${money(inv.total, inv.currency)}`, link: `/portal/invoices/${inv.id}` });
    let emailed = false;
    if (inv.client.email) {
      emailed = await sendMail({
        to: inv.client.email,
        subject: `${label} ${inv.number} from ${s.workspace.name}`,
        text: `Hello ${inv.client.contactName || inv.client.name},\n\nPlease find ${label.toLowerCase()} ${inv.number} for ${money(inv.total, inv.currency)}.\nView it online: ${appUrl(`/i/${inv.publicToken}`)}\n\n${s.workspace.paymentInfo ? `How to pay:\n${s.workspace.paymentInfo}\n\n` : ""}Thank you,\n${s.workspace.name}`,
      });
    }
    await logActivity({ workspaceId: s.workspaceId, userId: s.user.id, action: "invoice.send", entityType: "invoice", entityId: inv.id, message: `sent ${label.toLowerCase()} ${inv.number}` });
    refresh();
    return emailed ? `Marked as sent and emailed to ${inv.client.email}.` : "Marked as sent. Share the public link with the client (email is not set up or the client has no email).";
  });
}

export async function setInvoiceStatusAction(_p: ActionState, fd: FormData): Promise<ActionState> {
  return run(async () => {
    const s = await requirePermission("finance");
    const inv = await db.invoice.findFirst({ where: { id: str(fd, "id"), workspaceId: s.workspaceId } });
    if (!inv) throw new Error("Not found");
    const status = oneOf(str(fd, "status"), ["DRAFT", "SENT", "VOID", "ACCEPTED", "DECLINED"] as const, "SENT");
    await db.invoice.update({ where: { id: inv.id }, data: { status } });
    if (inv.type === "INVOICE" && status !== "VOID" && status !== "DRAFT") await refreshInvoicePaid(inv.id);
    refresh();
  });
}

export async function deleteInvoiceAction(_p: ActionState, fd: FormData): Promise<ActionState> {
  const res = await run(async () => {
    const s = await requirePermission("finance");
    const inv = await db.invoice.findFirst({ where: { id: str(fd, "id"), workspaceId: s.workspaceId } });
    if (!inv) throw new Error("Not found");
    await db.invoice.delete({ where: { id: inv.id } });
    await logActivity({ workspaceId: s.workspaceId, userId: s.user.id, action: "invoice.delete", entityType: "invoice", message: `deleted ${inv.type.toLowerCase()} ${inv.number}` });
  });
  if (res?.ok) {
    refresh();
    redirect("/app/invoices");
  }
  return res;
}

export async function recordPaymentAction(_p: ActionState, fd: FormData): Promise<ActionState> {
  return run(async () => {
    const s = await requirePermission("finance");
    const inv = await db.invoice.findFirst({ where: { id: str(fd, "invoiceId"), workspaceId: s.workspaceId, type: "INVOICE" }, include: { client: true } });
    if (!inv) throw new Error("Invoice not found");
    if (inv.status === "VOID") throw new Error("This invoice is void.");
    const amount = numVal(fd, "amount", 0);
    if (amount <= 0) throw new Error("Amount must be more than 0.");
    await db.payment.create({
      data: {
        workspaceId: s.workspaceId,
        invoiceId: inv.id,
        amount,
        method: oneOf(str(fd, "method"), ["BANK", "CASH", "BKASH", "NAGAD", "ROCKET", "CARD", "PAYPAL", "OTHER"] as const, "BANK"),
        reference: str(fd, "reference") || null,
        note: str(fd, "note") || null,
        paidAt: dateVal(fd, "paidAt") ?? new Date(),
      },
    });
    if (inv.status === "DRAFT") await db.invoice.update({ where: { id: inv.id }, data: { status: "SENT" } });
    await refreshInvoicePaid(inv.id);
    await logActivity({ workspaceId: s.workspaceId, userId: s.user.id, action: "payment.create", entityType: "invoice", entityId: inv.id, message: `recorded ${money(amount, inv.currency)} payment on ${inv.number} (${inv.client.name})` });
    await notify({ userIds: await clientUserIds(inv.clientId), workspaceId: s.workspaceId, title: `Payment received for ${inv.number}`, body: `${money(amount, inv.currency)} — thank you!`, link: `/portal/invoices/${inv.id}` });
    refresh();
    return "Payment recorded.";
  });
}

export async function deletePaymentAction(_p: ActionState, fd: FormData): Promise<ActionState> {
  return run(async () => {
    const s = await requirePermission("finance");
    const p = await db.payment.findFirst({ where: { id: str(fd, "id"), workspaceId: s.workspaceId } });
    if (!p) throw new Error("Payment not found");
    await db.payment.delete({ where: { id: p.id } });
    await refreshInvoicePaid(p.invoiceId);
    refresh();
  });
}

export async function convertQuoteAction(_p: ActionState, fd: FormData): Promise<ActionState> {
  let dest = "";
  const res = await run(async () => {
    const s = await requirePermission("finance");
    const q = await db.invoice.findFirst({ where: { id: str(fd, "id"), workspaceId: s.workspaceId, type: "QUOTE" }, include: { items: true } });
    if (!q) throw new Error("Quote not found");
    if (q.convertedToId) {
      dest = `/app/invoices/${q.convertedToId}`;
      return;
    }
    const inv = await db.$transaction(async (tx) => {
      const number = await nextNumber(tx, s.workspaceId, "INVOICE");
      const created = await tx.invoice.create({
        data: {
          workspaceId: s.workspaceId,
          clientId: q.clientId,
          projectId: q.projectId,
          type: "INVOICE",
          number,
          status: "DRAFT",
          issueDate: new Date(),
          dueDate: new Date(Date.now() + 7 * 86400000),
          currency: q.currency,
          subtotal: q.subtotal,
          discount: q.discount,
          taxRate: q.taxRate,
          taxAmount: q.taxAmount,
          total: q.total,
          notes: q.notes,
          terms: q.terms,
          publicToken: publicToken(),
          items: { create: q.items.map((i) => ({ description: i.description, quantity: i.quantity, unitPrice: i.unitPrice, amount: i.amount, serviceId: i.serviceId, position: i.position })) },
        },
      });
      await tx.invoice.update({ where: { id: q.id }, data: { status: "CONVERTED", convertedToId: created.id } });
      return created;
    });
    dest = `/app/invoices/${inv.id}`;
  });
  if (res?.ok && dest) {
    refresh();
    redirect(dest);
  }
  return res;
}

// ---------------------------------------------------------------- subscriptions (retainers)
export async function saveSubscriptionAction(_p: ActionState, fd: FormData): Promise<ActionState> {
  return run(async () => {
    const s = await requirePermission("finance");
    const id = str(fd, "id");
    const client = await db.client.findFirst({ where: { id: str(fd, "clientId"), workspaceId: s.workspaceId } });
    if (!client) throw new Error("Choose a client.");
    const serviceId = str(fd, "serviceId") || null;
    if (serviceId && !(await db.service.findFirst({ where: { id: serviceId, workspaceId: s.workspaceId } }))) throw new Error("Service not found");
    const startDate = dateVal(fd, "startDate") ?? new Date();
    const data = {
      clientId: client.id,
      serviceId,
      name: required(str(fd, "name"), "Name"),
      amount: numVal(fd, "amount", 0),
      interval: oneOf(str(fd, "interval"), ["MONTHLY", "QUARTERLY", "YEARLY"] as const, "MONTHLY"),
      status: oneOf(str(fd, "status"), ["ACTIVE", "PAUSED", "CANCELLED"] as const, "ACTIVE"),
      dueInDays: numVal(fd, "dueInDays", 7),
      autoSend: bool(fd, "autoSend"),
      notes: str(fd, "notes") || null,
      nextBillingDate: dateVal(fd, "nextBillingDate") ?? startDate,
    };
    if (id) {
      const sub = await db.subscription.findFirst({ where: { id, workspaceId: s.workspaceId } });
      if (!sub) throw new Error("Not found");
      await db.subscription.update({ where: { id }, data });
    } else {
      await db.subscription.create({ data: { ...data, startDate, currency: s.workspace.currency, workspaceId: s.workspaceId } });
    }
    refresh();
    return "Retainer saved.";
  });
}

export async function deleteSubscriptionAction(_p: ActionState, fd: FormData): Promise<ActionState> {
  return run(async () => {
    const s = await requirePermission("finance");
    await db.subscription.deleteMany({ where: { id: str(fd, "id"), workspaceId: s.workspaceId } });
    refresh();
  });
}

export async function runRenewalsAction(): Promise<ActionState> {
  return run(async () => {
    const s = await requirePermission("finance");
    const n = await runRenewals(s.workspaceId);
    refresh();
    return n ? `${n} invoice(s) created from retainers.` : "No retainers are due right now.";
  });
}

// ---------------------------------------------------------------- expenses
export async function saveExpenseAction(_p: ActionState, fd: FormData): Promise<ActionState> {
  return run(async () => {
    const s = await requirePermission("finance");
    const id = str(fd, "id");
    const projectId = str(fd, "projectId") || null;
    if (projectId && !(await db.project.findFirst({ where: { id: projectId, workspaceId: s.workspaceId } }))) throw new Error("Project not found");
    const data = {
      date: dateVal(fd, "date") ?? new Date(),
      category: required(str(fd, "category"), "Category"),
      payee: str(fd, "payee") || null,
      amount: numVal(fd, "amount", 0),
      projectId,
      note: str(fd, "note") || null,
    };
    if (data.amount <= 0) throw new Error("Amount must be more than 0.");
    let expenseId = id;
    if (id) {
      const e = await db.expense.findFirst({ where: { id, workspaceId: s.workspaceId } });
      if (!e) throw new Error("Not found");
      await db.expense.update({ where: { id }, data });
    } else {
      const e = await db.expense.create({ data: { ...data, currency: s.workspace.currency, workspaceId: s.workspaceId, createdById: s.user.id } });
      expenseId = e.id;
    }
    await saveUploads(filesFrom(fd, "receipt"), { workspaceId: s.workspaceId, uploadedById: s.user.id, expenseId, projectId });
    refresh();
    return "Expense saved.";
  });
}

export async function deleteExpenseAction(_p: ActionState, fd: FormData): Promise<ActionState> {
  return run(async () => {
    const s = await requirePermission("finance");
    await db.expense.deleteMany({ where: { id: str(fd, "id"), workspaceId: s.workspaceId } });
    refresh();
  });
}
