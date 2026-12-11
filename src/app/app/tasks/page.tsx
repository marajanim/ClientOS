import Link from "next/link";
import clsx from "clsx";
import { Plus } from "lucide-react";
import { requireStaff } from "@/lib/auth";
import { db } from "@/lib/db";
import type { Prisma } from "@/generated/prisma/client";
import { projectOptions, staffOptions } from "@/lib/queries";
import { num, toInputDate, nowMs } from "@/lib/format";
import { Avatar, Badge, Card, DueText, PageHeader, Progress } from "@/components/ui";
import { Modal } from "@/components/forms";
import { TaskForm } from "@/components/entity-forms";
import { TaskTable } from "@/components/lists";
import { Kanban } from "@/components/kanban";
import { MonthCalendar, Timeline } from "@/components/calendar";
import { moveTaskAction } from "@/actions/work";

export const metadata = { title: "Tasks" };

const COLUMNS = [
  { key: "TODO", label: "To do" },
  { key: "IN_PROGRESS", label: "In progress" },
  { key: "REVIEW", label: "Review" },
  { key: "DONE", label: "Done" },
];
const VIEWS = ["board", "list", "calendar", "timeline", "workload"] as const;

export default async function TasksPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const s = await requireStaff();
  const view = (VIEWS as readonly string[]).includes(sp.view ?? "") ? sp.view! : "board";
  const scope = sp.scope ?? "all";
  const month = /^\d{4}-\d{2}$/.test(sp.month ?? "") ? sp.month! : toInputDate(new Date()).slice(0, 7);

  const where: Prisma.TaskWhereInput = { workspaceId: s.workspaceId, parentId: null };
  if (scope === "mine") where.assigneeId = s.user.id;
  if (sp.project) where.projectId = sp.project;
  if (sp.assignee) where.assigneeId = sp.assignee;
  if (scope === "overdue") Object.assign(where, { dueDate: { lt: new Date() }, status: { not: "DONE" } });
  if (view !== "board" && sp.done !== "1" && scope !== "overdue") where.status = { not: "DONE" };

  const [tasks, projects, staff] = await Promise.all([
    db.task.findMany({
      where,
      include: { project: { select: { id: true, name: true, color: true } }, assignee: { select: { name: true, avatarColor: true } }, _count: { select: { subtasks: true, comments: true } } },
      orderBy: [{ position: "asc" }, { dueDate: "asc" }, { createdAt: "desc" }],
      take: 500,
    }),
    projectOptions(s.workspaceId, true),
    staffOptions(s.workspaceId),
  ]);

  const qs = (patch: Record<string, string | undefined>) => {
    const p = new URLSearchParams();
    for (const [k, v] of Object.entries({ ...sp, ...patch })) if (v) p.set(k, v);
    return `/app/tasks?${p.toString()}`;
  };

  return (
    <div>
      <PageHeader
        title="Tasks"
        subtitle="Everything your team is working on, across all projects."
        actions={
          <Modal trigger={<><Plus size={16} /> New task</>} title="New task" wide>
            <TaskForm projects={projects} staff={staff} projectId={sp.project} assigneeId={scope === "mine" ? s.user.id : undefined} />
          </Modal>
        }
      />
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <div className="flex rounded-lg border border-slate-200 p-0.5 dark:border-slate-800">
          {VIEWS.map((v) => (
            <Link key={v} href={qs({ view: v })} className={clsx("rounded-md px-3 py-1 text-sm capitalize", v === view ? "bg-brand-600 text-white" : "text-slate-600 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800")}>
              {v}
            </Link>
          ))}
        </div>
        <div className="flex rounded-lg border border-slate-200 p-0.5 dark:border-slate-800">
          {[
            ["all", "Everyone"],
            ["mine", "Mine"],
            ["overdue", "Overdue"],
          ].map(([k, l]) => (
            <Link key={k} href={qs({ scope: k })} className={clsx("rounded-md px-3 py-1 text-sm", k === scope ? "bg-slate-800 text-white dark:bg-slate-200 dark:text-slate-900" : "text-slate-600 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800")}>
              {l}
            </Link>
          ))}
        </div>
        <form action="/app/tasks" className="flex items-center gap-2">
          <input type="hidden" name="view" value={view} />
          <input type="hidden" name="scope" value={scope} />
          <select name="project" defaultValue={sp.project ?? ""} className="input !w-auto !py-1 text-sm">
            <option value="">All projects</option>
            {projects.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
          <select name="assignee" defaultValue={sp.assignee ?? ""} className="input !w-auto !py-1 text-sm">
            <option value="">Any assignee</option>
            {staff.map((u) => (
              <option key={u.id} value={u.id}>
                {u.name}
              </option>
            ))}
          </select>
          <button className="btn btn-secondary btn-sm">Filter</button>
        </form>
        {view !== "board" && (
          <Link href={qs({ done: sp.done === "1" ? undefined : "1" })} className="text-sm text-slate-500 hover:underline">
            {sp.done === "1" ? "Hide done" : "Show done"}
          </Link>
        )}
      </div>

      {view === "board" && (
        <Kanban
          columns={COLUMNS}
          onMove={moveTaskAction}
          items={tasks.map((t) => ({
            id: t.id,
            column: t.status,
            node: (
              <Link href={`/app/tasks/${t.id}`} className="block space-y-2">
                <p className={clsx("text-sm font-medium", t.status === "DONE" && "text-slate-400 line-through")}>{t.title}</p>
                {t.project && (
                  <p className="flex items-center gap-1 text-xs text-slate-500">
                    <span className="h-2 w-2 rounded-full" style={{ background: t.project.color }} />
                    {t.project.name}
                  </p>
                )}
                <div className="flex items-center justify-between text-xs">
                  <span className="flex items-center gap-1">
                    {(t.priority === "URGENT" || t.priority === "HIGH") && <Badge tone={t.priority === "URGENT" ? "red" : "amber"}>{t.priority.toLowerCase()}</Badge>}
                    <DueText due={t.dueDate} done={t.status === "DONE"} />
                  </span>
                  {t.assignee && <Avatar name={t.assignee.name} color={t.assignee.avatarColor} size={22} />}
                </div>
              </Link>
            ),
          }))}
        />
      )}

      {view === "list" && (
        <Card pad={false}>
          <TaskTable tasks={tasks} empty="No tasks match." />
        </Card>
      )}

      {view === "calendar" && (
        <MonthCalendar
          month={month}
          hrefFor={(m) => qs({ month: m })}
          events={tasks.filter((t) => t.dueDate).map((t) => ({ id: t.id, date: t.dueDate!, label: t.title, href: `/app/tasks/${t.id}`, color: t.project?.color, done: t.status === "DONE" }))}
        />
      )}

      {view === "timeline" && (
        <Card pad={false}>
          <Timeline
            bars={tasks
              .filter((t) => t.dueDate || t.startDate)
              .map((t) => ({
                id: t.id,
                label: t.title,
                sub: [t.project?.name, t.assignee?.name].filter(Boolean).join(" · "),
                start: t.startDate ?? new Date((t.dueDate ?? new Date()).getTime() - Math.max(1, Math.ceil((num(t.estimateHours) || 8) / 8)) * 86400000),
                end: t.dueDate ?? t.startDate!,
                color: t.project?.color ?? "#6366f1",
                href: `/app/tasks/${t.id}`,
                done: t.status === "DONE",
              }))}
          />
        </Card>
      )}

      {view === "workload" && <Workload workspaceId={s.workspaceId} />}
    </div>
  );
}

async function Workload({ workspaceId }: { workspaceId: string }) {
  const weekAhead = new Date(nowMs() + 7 * 86400000);
  const users = await db.user.findMany({
    where: { workspaceId, kind: "STAFF", isActive: true },
    include: {
      assignedTasks: {
        where: { status: { not: "DONE" } },
        include: { project: { select: { id: true, name: true, color: true } } },
        orderBy: { dueDate: "asc" },
      },
    },
    orderBy: { name: "asc" },
  });
  const unassigned = await db.task.count({ where: { workspaceId, assigneeId: null, status: { not: "DONE" } } });
  return (
    <div className="space-y-4">
      <p className="text-sm text-slate-500">
        Load = estimated hours of open tasks due in the next 7 days (tasks without an estimate count as 1h) against each person&apos;s weekly capacity.
        {unassigned > 0 && <> {unassigned} open task(s) have no assignee.</>}
      </p>
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {users.map((u) => {
          const week = u.assignedTasks.filter((t) => !t.dueDate || t.dueDate <= weekAhead);
          const hours = week.reduce((a, t) => a + (num(t.estimateHours) || 1), 0);
          const pct = u.capacity ? (hours / u.capacity) * 100 : 0;
          return (
            <Card key={u.id}>
              <div className="mb-3 flex items-center gap-2">
                <Avatar name={u.name} color={u.avatarColor} size={32} />
                <div className="flex-1">
                  <p className="font-medium">{u.name}</p>
                  <p className="text-xs text-slate-500">
                    {u.assignedTasks.length} open · {hours.toFixed(1)}h of {u.capacity}h this week
                  </p>
                </div>
                {pct > 100 && <Badge tone="red">Over capacity</Badge>}
              </div>
              <Progress value={pct} />
              <ul className="mt-3 space-y-1 text-sm">
                {u.assignedTasks.slice(0, 6).map((t) => (
                  <li key={t.id} className="flex items-center justify-between gap-2">
                    <Link href={`/app/tasks/${t.id}`} className="truncate hover:underline">
                      {t.title}
                    </Link>
                    <span className="shrink-0 text-xs">
                      <DueText due={t.dueDate} />
                    </span>
                  </li>
                ))}
              </ul>
            </Card>
          );
        })}
      </div>
    </div>
  );
}
