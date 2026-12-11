// Billing helpers that are safe to import anywhere (no database access).
export function isOverdue(inv: { type: string; status: string; dueDate: Date | null }) {
  return inv.type === "INVOICE" && ["SENT", "PARTIAL"].includes(inv.status) && !!inv.dueDate && new Date(inv.dueDate) < new Date();
}

export function displayStatus(inv: { type: string; status: string; dueDate: Date | null }) {
  return isOverdue(inv) ? "OVERDUE" : inv.status;
}
