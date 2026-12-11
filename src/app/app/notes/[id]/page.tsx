import Link from "next/link";
import { notFound } from "next/navigation";
import { Pencil, Trash2 } from "lucide-react";
import { requireStaff } from "@/lib/auth";
import { db } from "@/lib/db";
import { clientOptions, projectOptions } from "@/lib/queries";
import { fmtDateTime } from "@/lib/format";
import { Badge, Card, PageHeader } from "@/components/ui";
import { ActionButton } from "@/components/forms";
import { NoteForm } from "@/components/entity-forms";
import { deleteNoteAction } from "@/actions/work";

export const metadata = { title: "Doc" };

export default async function NotePage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ edit?: string }> }) {
  const [{ id }, sp] = await Promise.all([params, searchParams]);
  const s = await requireStaff();
  const n = await db.note.findFirst({ where: { id, workspaceId: s.workspaceId }, include: { project: { select: { id: true, name: true } }, client: { select: { id: true, name: true } }, createdBy: { select: { name: true } } } });
  if (!n) notFound();
  const editing = sp.edit === "1";
  return (
    <div>
      <PageHeader
        title={n.title}
        subtitle={
          <span className="flex flex-wrap items-center gap-2">
            {n.project && <Link href={`/app/projects/${n.project.id}?tab=docs`}><Badge tone="indigo">{n.project.name}</Badge></Link>}
            {n.client && <Link href={`/app/clients/${n.client.id}?tab=docs`}><Badge tone="blue">{n.client.name}</Badge></Link>}
            {n.visibleToClient && <Badge tone="green">visible to client</Badge>}
            <span>
              Updated {fmtDateTime(n.updatedAt)}
              {n.createdBy && ` · created by ${n.createdBy.name}`}
            </span>
          </span>
        }
        actions={
          <>
            {!editing && (
              <Link href={`/app/notes/${n.id}?edit=1`} className="btn btn-secondary btn-sm">
                <Pencil size={14} /> Edit
              </Link>
            )}
            <ActionButton action={deleteNoteAction} fields={{ id: n.id }} variant="ghost" confirm="Delete this doc?">
              <Trash2 size={15} className="text-rose-500" />
            </ActionButton>
          </>
        }
      />
      <Card>{editing ? <NoteForm note={n} projects={await projectOptions(s.workspaceId)} clients={await clientOptions(s.workspaceId)} /> : <div className="prose-plain text-[15px] leading-relaxed">{n.content || "Empty doc."}</div>}</Card>
    </div>
  );
}
