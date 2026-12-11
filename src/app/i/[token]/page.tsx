import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { InvoiceDocument } from "@/components/invoice-document";
import { PrintButton } from "@/components/print-button";

export const dynamic = "force-dynamic";
export const metadata = { title: "Invoice", robots: { index: false } };

export default async function PublicInvoice({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const inv = await db.invoice.findUnique({ where: { publicToken: token }, include: { client: true, items: { orderBy: { position: "asc" } }, workspace: true } });
  if (!inv || inv.status === "DRAFT") notFound();
  return (
    <div className="min-h-screen bg-slate-100 px-4 py-8 dark:bg-slate-100">
      <div className="no-print mx-auto mb-4 flex max-w-3xl justify-end">
        <PrintButton />
      </div>
      <InvoiceDocument inv={inv} ws={inv.workspace} />
      <p className="no-print mt-6 text-center text-xs text-slate-500">Powered by ClientOS</p>
    </div>
  );
}
