import Link from "next/link";
import { notFound } from "next/navigation";
import { requireClient } from "@/lib/auth";
import { db } from "@/lib/db";
import { fmtDate } from "@/lib/format";
import { Card, PageHeader } from "@/components/ui";

export const metadata = { title: "Document" };

export default async function PortalDoc({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const s = await requireClient();
  const n = await db.note.findFirst({ where: { id, workspaceId: s.workspaceId, visibleToClient: true, OR: [{ clientId: s.clientId }, { project: { clientId: s.clientId } }] } });
  if (!n) notFound();
  return (
    <div className="max-w-3xl">
      <Link href="/portal/docs" className="text-sm text-slate-500 hover:underline">
        ← All documents
      </Link>
      <PageHeader title={n.title} subtitle={`Updated ${fmtDate(n.updatedAt)}`} />
      <Card>
        <div className="prose-plain text-sm leading-relaxed">{n.content}</div>
      </Card>
    </div>
  );
}
