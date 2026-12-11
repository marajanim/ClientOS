import { requireClient } from "@/lib/auth";
import { db } from "@/lib/db";
import { Card, Field, PageHeader } from "@/components/ui";
import { ActionForm, SubmitButton } from "@/components/forms";
import { clientCreateTicketAction } from "@/actions/portal";

export const metadata = { title: "New ticket" };

export default async function NewTicket({ searchParams }: { searchParams: Promise<{ project?: string }> }) {
  const sp = await searchParams;
  const s = await requireClient();
  const projects = await db.project.findMany({ where: { workspaceId: s.workspaceId, clientId: s.clientId, status: { not: "CANCELLED" } }, select: { id: true, name: true }, orderBy: { name: "asc" } });
  return (
    <div className="max-w-2xl">
      <PageHeader title="New support ticket" />
      <Card>
        <ActionForm action={clientCreateTicketAction} className="space-y-3">
          <Field label="Subject *">
            <input name="subject" required className="input" placeholder="e.g. Contact form isn't sending emails" />
          </Field>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Project">
              <select name="projectId" defaultValue={sp.project ?? ""} className="input">
                <option value="">— general —</option>
                {projects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Priority">
              <select name="priority" defaultValue="NORMAL" className="input">
                <option value="LOW">Low</option>
                <option value="NORMAL">Normal</option>
                <option value="HIGH">High</option>
                <option value="URGENT">Urgent</option>
              </select>
            </Field>
          </div>
          <Field label="Describe the problem *">
            <textarea name="body" rows={6} required className="input" />
          </Field>
          <Field label="Screenshots or files">
            <input type="file" name="files" multiple className="input text-sm" />
          </Field>
          <SubmitButton pendingText="Sending…">Open ticket</SubmitButton>
        </ActionForm>
      </Card>
    </div>
  );
}
