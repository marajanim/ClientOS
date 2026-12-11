import { requireStaff } from "@/lib/auth";
import { db } from "@/lib/db";
import { workspaceStorageBytes } from "@/lib/storage";
import { Card, PageHeader, Progress } from "@/components/ui";
import { FileList, fileSize } from "@/components/lists";
import { UploadForm } from "@/components/entity-forms";

export const metadata = { title: "Files" };

export default async function FilesPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const sp = await searchParams;
  const s = await requireStaff();
  const [files, used] = await Promise.all([
    db.fileAsset.findMany({
      where: { workspaceId: s.workspaceId, ...(sp.q ? { name: { contains: sp.q } } : {}) },
      include: { uploadedBy: { select: { name: true } }, project: { select: { id: true, name: true } } },
      orderBy: { createdAt: "desc" },
      take: 300,
    }),
    workspaceStorageBytes(s.workspaceId),
  ]);
  const limitMb = s.workspace.plan?.maxStorageMb ?? 0;
  return (
    <div className="space-y-6">
      <PageHeader title="Files" subtitle="Every file uploaded to tasks, projects, deliveries, tickets and chats." />
      <div className="grid gap-6 lg:grid-cols-3">
        <Card title="Upload general files" className="lg:col-span-2">
          <UploadForm />
        </Card>
        <Card title="Storage">
          <p className="mb-2 text-sm">
            {fileSize(used)} used{limitMb ? ` of ${limitMb >= 1024 ? `${(limitMb / 1024).toFixed(0)} GB` : `${limitMb} MB`}` : ""}
          </p>
          {limitMb > 0 && <Progress value={(used / (limitMb * 1024 * 1024)) * 100} />}
        </Card>
      </div>
      <Card title={`All files (${files.length})`} actions={<form><input name="q" defaultValue={sp.q} placeholder="Search…" className="input !py-1 text-sm" /></form>}>
        <FileList files={files} manage />
      </Card>
    </div>
  );
}
