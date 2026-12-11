import Link from "next/link";
import { requireClient } from "@/lib/auth";
import { db } from "@/lib/db";
import { fmtDate } from "@/lib/format";
import { progressFor } from "@/lib/portal";
import { EmptyState, PageHeader, Progress, StatusBadge } from "@/components/ui";

export const metadata = { title: "My projects" };

export default async function PortalProjects() {
  const s = await requireClient();
  const projects = await db.project.findMany({ where: { workspaceId: s.workspaceId, clientId: s.clientId, status: { not: "CANCELLED" } }, include: { owner: { select: { name: true } } }, orderBy: [{ status: "asc" }, { updatedAt: "desc" }] });
  const progress = await progressFor(projects.map((p) => p.id));
  return (
    <div>
      <PageHeader title="My projects" />
      {projects.length === 0 ? (
        <EmptyState title="No projects yet." hint="When the team starts work for you, it shows up here." />
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {projects.map((p) => (
            <Link key={p.id} href={`/portal/projects/${p.id}`} className="card block p-4 transition hover:shadow-md">
              <div className="mb-2 flex items-start justify-between gap-2">
                <h3 className="font-semibold">{p.name}</h3>
                <StatusBadge status={p.status} />
              </div>
              <p className="mb-3 line-clamp-2 text-sm text-slate-500">{p.description || "—"}</p>
              <Progress value={progress.get(p.id) ?? 0} />
              <p className="mt-2 text-xs text-slate-500">
                {progress.get(p.id) ?? 0}% done · Due {fmtDate(p.dueDate)}
                {p.owner && ` · Lead: ${p.owner.name}`}
              </p>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
