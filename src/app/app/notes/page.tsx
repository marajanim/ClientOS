import Link from "next/link";
import { Plus } from "lucide-react";
import { requireStaff } from "@/lib/auth";
import { db } from "@/lib/db";
import { fmtDate } from "@/lib/format";
import { Badge, EmptyState, PageHeader } from "@/components/ui";

export const metadata = { title: "Docs & notes" };

export default async function NotesPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const sp = await searchParams;
  const s = await requireStaff();
  const notes = await db.note.findMany({
    where: { workspaceId: s.workspaceId, ...(sp.q ? { OR: [{ title: { contains: sp.q } }, { content: { contains: sp.q } }] } : {}) },
    include: { project: { select: { name: true } }, client: { select: { name: true } }, createdBy: { select: { name: true } } },
    orderBy: [{ pinned: "desc" }, { updatedAt: "desc" }],
  });
  return (
    <div>
      <PageHeader
        title="Docs & notes"
        subtitle="Your team wiki: SOPs, meeting notes, specs, checklists. Link a doc to a project or client, and optionally share it in their portal."
        actions={
          <Link href="/app/notes/new" className="btn btn-primary">
            <Plus size={16} /> New doc
          </Link>
        }
      />
      <form className="mb-4">
        <input name="q" defaultValue={sp.q} placeholder="Search docs…" className="input max-w-sm" />
      </form>
      {notes.length === 0 ? (
        <EmptyState title="No docs yet." hint="Start with an onboarding checklist or your project delivery SOP." />
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {notes.map((n) => (
            <Link key={n.id} href={`/app/notes/${n.id}`} className="card block p-4 transition hover:shadow-md">
              <p className="font-semibold">
                {n.pinned && "📌 "}
                {n.title}
              </p>
              <p className="mt-1 line-clamp-3 text-sm text-slate-600 dark:text-slate-400">{n.content.slice(0, 240)}</p>
              <div className="mt-3 flex flex-wrap gap-1 text-xs">
                {n.project && <Badge tone="indigo">{n.project.name}</Badge>}
                {n.client && <Badge tone="blue">{n.client.name}</Badge>}
                {n.visibleToClient && <Badge tone="green">shared</Badge>}
                <span className="text-slate-500">Updated {fmtDate(n.updatedAt)}</span>
              </div>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
