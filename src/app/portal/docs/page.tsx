import Link from "next/link";
import { requireClient } from "@/lib/auth";
import { db } from "@/lib/db";
import { fmtDate } from "@/lib/format";
import { EmptyState, PageHeader } from "@/components/ui";

export const metadata = { title: "Documents" };

export default async function PortalDocs() {
  const s = await requireClient();
  const notes = await db.note.findMany({ where: { workspaceId: s.workspaceId, visibleToClient: true, OR: [{ clientId: s.clientId }, { project: { clientId: s.clientId } }] }, include: { project: { select: { name: true } } }, orderBy: [{ pinned: "desc" }, { updatedAt: "desc" }] });
  return (
    <div>
      <PageHeader title="Documents" subtitle="Guides, reports and notes the team shared with you." />
      {notes.length === 0 ? (
        <EmptyState title="No documents shared yet." />
      ) : (
        <div className="card divide-y divide-slate-100 dark:divide-slate-800">
          {notes.map((n) => (
            <Link key={n.id} href={`/portal/docs/${n.id}`} className="block px-4 py-3 hover:bg-slate-50 dark:hover:bg-slate-800/50">
              <p className="font-medium">{n.title}</p>
              <p className="text-xs text-slate-500">
                {n.project ? `${n.project.name} · ` : ""}updated {fmtDate(n.updatedAt)}
              </p>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
