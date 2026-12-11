import { requireClient } from "@/lib/auth";
import { db } from "@/lib/db";
import { Card, PageHeader } from "@/components/ui";
import { ActionForm, SubmitButton } from "@/components/forms";
import { FileList } from "@/components/lists";
import { clientUploadAction } from "@/actions/portal";

export const metadata = { title: "Files" };

export default async function PortalFiles() {
  const s = await requireClient();
  const mine = { OR: [{ clientId: s.clientId }, { project: { clientId: s.clientId } }, { ticket: { clientId: s.clientId } }] };
  const [files, projects] = await Promise.all([
    db.fileAsset.findMany({ where: { workspaceId: s.workspaceId, AND: [mine, { OR: [{ visibleToClient: true }, { uploadedById: s.user.id }] }] }, include: { uploadedBy: { select: { name: true } }, project: { select: { id: true, name: true } } }, orderBy: { createdAt: "desc" }, take: 300 }),
    db.project.findMany({ where: { workspaceId: s.workspaceId, clientId: s.clientId, status: { not: "CANCELLED" } }, select: { id: true, name: true } }),
  ]);
  return (
    <div>
      <PageHeader title="Files" subtitle="Everything shared between you and the team." />
      <div className="grid gap-6 lg:grid-cols-3">
        <Card title="All files" className="lg:col-span-2">
          <FileList files={files} />
        </Card>
        <Card title="Upload files">
          <ActionForm action={clientUploadAction} resetOnSuccess showSuccess className="space-y-3">
            <select name="projectId" className="input">
              <option value="">— general —</option>
              {projects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
            <input type="file" name="files" multiple required className="input text-sm" />
            <SubmitButton>Upload</SubmitButton>
          </ActionForm>
        </Card>
      </div>
    </div>
  );
}
