import Link from "next/link";
import clsx from "clsx";
import { Plus } from "lucide-react";
import { can, requireStaff } from "@/lib/auth";
import { db } from "@/lib/db";
import type { Prisma } from "@/generated/prisma/client";
import { clientOptions, serviceOptions, staffOptions } from "@/lib/queries";
import { money, nowMs } from "@/lib/format";
import { Avatar, Card, DueText, EmptyState, PageHeader, Progress, StatusBadge } from "@/components/ui";
import { Modal } from "@/components/forms";
import { ProjectForm } from "@/components/entity-forms";
import { Timeline } from "@/components/calendar";

export const metadata = { title: "Projects" };

const FILTERS = [
  ["active", "Active"],
  ["WAITING_CLIENT", "Waiting on client"],
  ["DELIVERED", "Delivered"],
  ["IN_REVISION", "In revision"],
  ["COMPLETED", "Completed"],
  ["all", "All"],
] as const;

export default async function ProjectsPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const s = await requireStaff();
  const filter = sp.status ?? "active";
  const view = sp.view === "timeline" ? "timeline" : "list";
  const where: Prisma.ProjectWhereInput = { workspaceId: s.workspaceId };
  if (filter === "active") where.status = { notIn: ["COMPLETED", "CANCELLED"] };
  else if (filter !== "all") where.status = filter as Prisma.ProjectWhereInput["status"];
  if (sp.client) where.clientId = sp.client;
  if (sp.q) where.name = { contains: sp.q };
  // Members only see projects they are part of
  if (s.user.role === "MEMBER") where.OR = [{ ownerId: s.user.id }, { members: { some: { userId: s.user.id } } }, { tasks: { some: { assigneeId: s.user.id } } }];

  const [projects, clients, staff, services] = await Promise.all([
    db.project.findMany({
      where,
      include: {
        client: { select: { id: true, name: true } },
        owner: { select: { name: true, avatarColor: true } },
        tasks: { where: { parentId: null }, select: { status: true } },
        members: { include: { user: { select: { name: true, avatarColor: true } } } },
      },
      orderBy: [{ dueDate: "asc" }, { createdAt: "desc" }],
    }),
    clientOptions(s.workspaceId),
    staffOptions(s.workspaceId),
    serviceOptions(s.workspaceId),
  ]);
  const manage = can(s.user.role, "projects.manage");
  const finance = can(s.user.role, "finance");
  const qs = (patch: Record<string, string | undefined>) => {
    const p = new URLSearchParams();
    for (const [k, v] of Object.entries({ ...sp, ...patch })) if (v) p.set(k, v);
    return `/app/projects?${p.toString()}`;
  };

  return (
    <div>
      <PageHeader
        title="Projects"
        subtitle="Client orders and internal projects, from brief to delivery."
        actions={
          manage && (
            <Modal trigger={<><Plus size={16} /> New project</>} title="New project" wide>
              <ProjectForm clients={clients} staff={staff} services={services} clientId={sp.client} />
            </Modal>
          )
        }
      />
      <div className="mb-4 flex flex-wrap items-center gap-2">
        {FILTERS.map(([k, l]) => (
          <Link key={k} href={qs({ status: k })} className={clsx("rounded-full px-3 py-1 text-sm", k === filter ? "bg-brand-600 text-white" : "bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300")}>
            {l}
          </Link>
        ))}
        <Link href={qs({ view: view === "list" ? "timeline" : undefined })} className="ml-auto btn btn-secondary btn-sm">
          {view === "list" ? "Timeline view" : "List view"}
        </Link>
      </div>
      {projects.length === 0 ? (
        <EmptyState title="No projects here yet." hint={manage ? "Create a project for a client order, or an internal project." : "You haven't been added to a project yet."} />
      ) : view === "timeline" ? (
        <Card pad={false}>
          <Timeline
            days={84}
            from={new Date(nowMs() - 14 * 86400000)}
            bars={projects
              .filter((p) => p.dueDate || p.startDate)
              .map((p) => ({ id: p.id, label: p.name, sub: p.client?.name ?? "Internal", start: p.startDate ?? p.createdAt, end: p.dueDate ?? p.startDate!, color: p.color, href: `/app/projects/${p.id}`, done: p.status === "COMPLETED" }))}
          />
        </Card>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {projects.map((p) => {
            const done = p.tasks.filter((t) => t.status === "DONE").length;
            return (
              <Link key={p.id} href={`/app/projects/${p.id}`} className="card block p-4 transition hover:-translate-y-0.5 hover:shadow-md">
                <div className="mb-2 flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="flex items-center gap-2 truncate font-semibold">
                      <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: p.color }} />
                      {p.name}
                    </p>
                    <p className="truncate text-sm text-slate-500">{p.client?.name ?? "Internal project"}</p>
                  </div>
                  <StatusBadge status={p.status} />
                </div>
                <Progress value={p.tasks.length ? (done / p.tasks.length) * 100 : 0} />
                <div className="mt-3 flex items-center justify-between text-xs text-slate-500">
                  <span>
                    {done}/{p.tasks.length} tasks · <DueText due={p.dueDate} done={p.status === "COMPLETED"} />
                  </span>
                  <span className="flex -space-x-1.5">
                    {p.members.slice(0, 4).map((m) => (
                      <Avatar key={m.userId} name={m.user.name} color={m.user.avatarColor} size={22} />
                    ))}
                  </span>
                </div>
                {finance && Number(p.budget) > 0 && <p className="mt-2 text-xs text-slate-500">Budget {money(p.budget, s.workspace.currency)}</p>}
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
}
