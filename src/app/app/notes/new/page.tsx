import { requireStaff } from "@/lib/auth";
import { clientOptions, projectOptions } from "@/lib/queries";
import { Card, PageHeader } from "@/components/ui";
import { NoteForm } from "@/components/entity-forms";

export const metadata = { title: "New doc" };

export default async function NewNotePage({ searchParams }: { searchParams: Promise<{ project?: string; client?: string }> }) {
  const sp = await searchParams;
  const s = await requireStaff();
  const [projects, clients] = await Promise.all([projectOptions(s.workspaceId), clientOptions(s.workspaceId)]);
  return (
    <div>
      <PageHeader title="New doc" />
      <Card>
        <NoteForm projects={projects} clients={clients} projectId={sp.project} clientId={sp.client} />
      </Card>
    </div>
  );
}
