import Link from "next/link";
import { notFound } from "next/navigation";
import clsx from "clsx";
import { Pencil, Plus, Trash2 } from "lucide-react";
import { can, requireStaff } from "@/lib/auth";
import { db } from "@/lib/db";
import { clientOptions, projectOptions, serviceOptions, staffOptions } from "@/lib/queries";
import { fmtDate, fmtDateTime, minutesToHours, money, num } from "@/lib/format";
import { displayStatus } from "@/lib/billing-shared";
import { Avatar, Badge, Card, DueText, EmptyState, KeyVal, PageHeader, Stat, StatusBadge, Tabs } from "@/components/ui";
import { ActionButton, ActionForm, AutoSelect, Modal, SubmitButton } from "@/components/forms";
import { MilestoneForm, NoteForm, ProjectForm, TaskForm, TimeEntryForm, UploadForm, MessageComposer } from "@/components/entity-forms";
import { ActivityFeed, FileList, MessageList } from "@/components/lists";
import { Kanban } from "@/components/kanban";
import {
  deleteMilestoneAction,
  deleteProjectAction,
  deleteTimeEntryAction,
  deliverAction,
  moveTaskAction,
  saveBriefAction,
  setProjectStatusAction,
} from "@/actions/work";

export const metadata = { title: "Project" };

const TABS = ["overview", "tasks", "brief", "deliveries", "files", "messages", "time", "docs", "billing"] as const;

export default async function ProjectPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ tab?: string }> }) {
  const [{ id }, sp] = await Promise.all([params, searchParams]);
  const s = await requireStaff();
  const p = await db.project.findFirst({
    where: { id, workspaceId: s.workspaceId },
    include: {
      client: { select: { id: true, name: true } },
      service: { select: { name: true } },
      owner: { select: { name: true, avatarColor: true } },
      members: { include: { user: { select: { id: true, name: true, avatarColor: true } } } },
      milestones: { orderBy: [{ position: "asc" }, { dueDate: "asc" }] },
    },
  });
  if (!p) notFound();
  const finance = can(s.user.role, "finance");
  const manage = can(s.user.role, "projects.manage");
  const tab = (TABS as readonly string[]).includes(sp.tab ?? "") ? sp.tab! : "overview";
  const visibleTabs = TABS.filter((t) => t !== "billing" || finance);
  const [taskStats, minutes, staff, projects] = await Promise.all([
    db.task.groupBy({ by: ["status"], where: { projectId: p.id, parentId: null }, _count: true }),
    db.timeEntry.aggregate({ where: { projectId: p.id }, _sum: { minutes: true } }),
    staffOptions(s.workspaceId),
    projectOptions(s.workspaceId),
  ]);
  const totalTasks = taskStats.reduce((a, g) => a + g._count, 0);
  const doneTasks = taskStats.find((g) => g.status === "DONE")?._count ?? 0;
  const cur = s.workspace.currency;

  return (
    <div>
      <PageHeader
        title={
          <span className="flex items-center gap-2">
            <span className="h-3 w-3 rounded-full" style={{ background: p.color }} />
            {p.name}
          </span>
        }
        subtitle={
          <>
            {p.client ? (
              <Link href={`/app/clients/${p.client.id}`} className="link">
                {p.client.name}
              </Link>
            ) : (
              "Internal project"
            )}
            {p.service && <> · {p.service.name}</>}
            {p.dueDate && (
              <>
                {" "}
                · Due <DueText due={p.dueDate} done={p.status === "COMPLETED"} />
              </>
            )}
          </>
        }
        actions={
          <>
            <ActionForm action={setProjectStatusAction}>
              <input type="hidden" name="id" value={p.id} />
              <AutoSelect
                name="status"
                defaultValue={p.status}
                options={["NOT_STARTED", "IN_PROGRESS", "WAITING_CLIENT", "DELIVERED", "IN_REVISION", "COMPLETED", "CANCELLED"].map((v) => ({ value: v, label: v.replace(/_/g, " ").toLowerCase() }))}
              />
            </ActionForm>
            {manage && (
              <Modal trigger={<><Pencil size={14} /> Edit</>} title="Edit project" wide triggerClass="btn btn-secondary btn-sm">
                <ProjectForm project={p} clients={await clientOptions(s.workspaceId)} staff={staff} services={await serviceOptions(s.workspaceId)} />
              </Modal>
            )}
            {can(s.user.role, "delete") && (
              <ActionButton action={deleteProjectAction} fields={{ id: p.id }} variant="ghost" confirm="Delete this project with all its tasks, files, deliveries and messages? This can't be undone.">
                <Trash2 size={15} className="text-rose-500" />
              </ActionButton>
            )}
          </>
        }
      />
      <Tabs active={tab} tabs={visibleTabs.map((t) => ({ key: t, label: t.charAt(0).toUpperCase() + t.slice(1), href: `/app/projects/${p.id}?tab=${t}` }))} />

      {tab === "overview" && (
        <div className="grid gap-6 lg:grid-cols-3">
          <div className="space-y-6 lg:col-span-2">
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
              <Stat label="Progress" value={`${totalTasks ? Math.round((doneTasks / totalTasks) * 100) : 0}%`} hint={`${doneTasks}/${totalTasks} tasks`} />
              <Stat label="Time logged" value={minutesToHours(num(minutes._sum.minutes))} />
              <Stat label="Milestones" value={`${p.milestones.filter((m) => m.status === "APPROVED").length}/${p.milestones.length}`} hint="approved" />
              {finance ? <Stat label="Budget" value={money(p.budget, cur)} hint={p.billingType === "HOURLY" && p.hourlyRate ? `${money(p.hourlyRate, cur)}/h` : p.billingType.toLowerCase()} /> : <Stat label="Priority" value={p.priority.toLowerCase()} />}
            </div>
            <Card title="About this project">{p.description ? <p className="prose-plain text-sm">{p.description}</p> : <p className="text-sm text-slate-500">No description yet.</p>}</Card>
            <Card title="Recent activity">
              <ActivityFeed items={await db.activity.findMany({ where: { workspaceId: s.workspaceId, entityId: p.id }, include: { user: { select: { name: true, avatarColor: true } } }, orderBy: { createdAt: "desc" }, take: 10 })} />
            </Card>
          </div>
          <div className="space-y-6">
            <Card title="Details">
              <KeyVal
                items={[
                  ["Status", <StatusBadge key="s" status={p.status} />],
                  ["Lead", p.owner ? p.owner.name : "—"],
                  ["Start", fmtDate(p.startDate)],
                  ["Due", fmtDate(p.dueDate)],
                  ["Priority", p.priority.toLowerCase()],
                  ["Tags", p.tags || "—"],
                ]}
              />
            </Card>
            <Card title="Team">
              {p.members.length === 0 ? (
                <p className="text-sm text-slate-500">No team members added.</p>
              ) : (
                <ul className="space-y-2">
                  {p.members.map((m) => (
                    <li key={m.userId} className="flex items-center gap-2 text-sm">
                      <Avatar name={m.user.name} color={m.user.avatarColor} size={24} /> {m.user.name}
                    </li>
                  ))}
                </ul>
              )}
            </Card>
          </div>
        </div>
      )}

      {tab === "tasks" && <ProjectTasks projectId={p.id} workspaceId={s.workspaceId} staff={staff} projects={projects} />}

      {tab === "brief" && (
        <Card title="Project brief" actions={<span className="text-xs text-slate-500">The client can also fill this in from their portal.</span>}>
          <ActionForm action={saveBriefAction} showSuccess className="space-y-3">
            <input type="hidden" name="id" value={p.id} />
            <textarea name="brief" rows={18} defaultValue={p.brief ?? ""} placeholder={"Goals, target audience, pages/features, references, brand colours, logins needed, deadline…"} className="input" />
            <SubmitButton>Save brief</SubmitButton>
          </ActionForm>
        </Card>
      )}

      {tab === "deliveries" && <Deliveries projectId={p.id} milestones={p.milestones} currency={cur} />}

      {tab === "files" && (
        <Card title="Files" actions={<span className="text-xs text-slate-500">Files marked &quot;client can see&quot; appear in the client portal.</span>}>
          <div className="mb-4">
            <UploadForm projectId={p.id} />
          </div>
          <FileList manage files={await db.fileAsset.findMany({ where: { projectId: p.id }, include: { uploadedBy: { select: { name: true } } }, orderBy: { createdAt: "desc" } })} />
        </Card>
      )}

      {tab === "messages" && <ProjectMessages projectId={p.id} workspaceId={s.workspaceId} meId={s.user.id} clientName={p.client?.name} />}

      {tab === "time" && (
        <ProjectTime projectId={p.id} meId={s.user.id} isAdmin={s.user.role === "OWNER" || s.user.role === "ADMIN"} projects={projects} tasks={await db.task.findMany({ where: { projectId: p.id, status: { not: "DONE" } }, select: { id: true, title: true } }).then((r) => r.map((t) => ({ id: t.id, name: t.title })))} rate={p.hourlyRate ? num(p.hourlyRate) : null} currency={cur} finance={finance} />
      )}

      {tab === "docs" && <ProjectDocs projectId={p.id} clientId={p.clientId} workspaceId={s.workspaceId} projects={projects} />}

      {tab === "billing" && finance && <ProjectBilling projectId={p.id} currency={cur} clientId={p.clientId} />}
    </div>
  );
}

async function ProjectTasks({ projectId, workspaceId, staff, projects }: { projectId: string; workspaceId: string; staff: { id: string; name: string }[]; projects: { id: string; name: string }[] }) {
  const tasks = await db.task.findMany({
    where: { projectId, workspaceId, parentId: null },
    include: { assignee: { select: { name: true, avatarColor: true } }, project: { select: { id: true, name: true, color: true } } },
    orderBy: [{ position: "asc" }, { createdAt: "asc" }],
  });
  return (
    <div>
      <div className="mb-3 flex justify-end">
        <Modal trigger={<><Plus size={16} /> New task</>} title="New task" wide>
          <TaskForm projects={projects} staff={staff} projectId={projectId} />
        </Modal>
      </div>
      <Kanban
        columns={[
          { key: "TODO", label: "To do" },
          { key: "IN_PROGRESS", label: "In progress" },
          { key: "REVIEW", label: "Review" },
          { key: "DONE", label: "Done" },
        ]}
        onMove={moveTaskAction}
        items={tasks.map((t) => ({
          id: t.id,
          column: t.status,
          node: (
            <Link href={`/app/tasks/${t.id}`} className="block space-y-2">
              <p className={clsx("text-sm font-medium", t.status === "DONE" && "text-slate-400 line-through")}>{t.title}</p>
              <div className="flex items-center justify-between text-xs">
                <span className="flex items-center gap-1">
                  {t.visibleToClient && <Badge tone="blue">client</Badge>}
                  <DueText due={t.dueDate} done={t.status === "DONE"} />
                </span>
                {t.assignee && <Avatar name={t.assignee.name} color={t.assignee.avatarColor} size={22} />}
              </div>
            </Link>
          ),
        }))}
      />
    </div>
  );
}

type MilestoneRow = { id: string; title: string; description: string | null; dueDate: Date | null; amount: unknown; status: string };
async function Deliveries({ projectId, milestones, currency }: { projectId: string; milestones: MilestoneRow[]; currency: string }) {
  const deliveries = await db.delivery.findMany({
    where: { projectId },
    include: { createdBy: { select: { name: true } }, milestone: { select: { title: true } }, files: { select: { id: true, name: true, size: true, mimeType: true, createdAt: true, visibleToClient: true } } },
    orderBy: { createdAt: "desc" },
  });
  return (
    <div className="grid gap-6 lg:grid-cols-5">
      <div className="space-y-6 lg:col-span-2">
        <Card
          title="Milestones"
          actions={
            <Modal trigger="Add" title="New milestone" triggerClass="btn btn-secondary btn-sm">
              <MilestoneForm projectId={projectId} />
            </Modal>
          }
        >
          {milestones.length === 0 ? (
            <p className="text-sm text-slate-500">Break the project into milestones (e.g. Design, Development, Launch) to deliver and get approval step by step.</p>
          ) : (
            <ul className="space-y-3">
              {milestones.map((m) => (
                <li key={m.id} className="rounded-lg border border-slate-100 p-3 dark:border-slate-800">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="font-medium">{m.title}</p>
                      <p className="text-xs text-slate-500">
                        Due {fmtDate(m.dueDate)}
                        {m.amount != null && num(m.amount) > 0 && ` · ${money(m.amount, currency)}`}
                      </p>
                    </div>
                    <StatusBadge status={m.status === "REVISION" ? "IN_REVISION" : m.status === "APPROVED" ? "COMPLETED" : m.status} label={m.status.toLowerCase()} />
                  </div>
                  {m.description && <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">{m.description}</p>}
                  <div className="mt-2 flex gap-1">
                    <Modal trigger="Edit" title="Edit milestone" triggerClass="btn btn-ghost btn-sm">
                      <MilestoneForm projectId={projectId} milestone={m} />
                    </Modal>
                    <ActionButton action={deleteMilestoneAction} fields={{ id: m.id }} variant="ghost" confirm="Delete this milestone?">
                      Delete
                    </ActionButton>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Card>
        <Card title="Deliver work to the client">
          <ActionForm action={deliverAction} resetOnSuccess showSuccess className="space-y-3">
            <input type="hidden" name="projectId" value={projectId} />
            <select name="milestoneId" className="input">
              <option value="">— whole project —</option>
              {milestones.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.title}
                </option>
              ))}
            </select>
            <textarea name="message" rows={4} required placeholder="What are you delivering? Links, notes, how to review…" className="input" />
            <input type="file" name="files" multiple className="input text-sm" />
            <SubmitButton>Send delivery</SubmitButton>
          </ActionForm>
        </Card>
      </div>
      <div className="lg:col-span-3">
        <Card title="Delivery history">
          {deliveries.length === 0 ? (
            <EmptyState title="Nothing delivered yet." hint="Deliveries show up in the client's portal, where they can approve or ask for changes." />
          ) : (
            <ul className="space-y-4">
              {deliveries.map((d) => (
                <li key={d.id} className="rounded-lg border border-slate-100 p-4 dark:border-slate-800">
                  <div className="mb-2 flex items-center justify-between gap-2">
                    <p className="text-sm">
                      <b className="font-medium">{d.createdBy.name}</b> delivered{d.milestone ? ` "${d.milestone.title}"` : ""} · <span className="text-slate-500">{fmtDateTime(d.createdAt)}</span>
                    </p>
                    <StatusBadge status={d.status === "REVISION_REQUESTED" ? "IN_REVISION" : d.status === "APPROVED" ? "COMPLETED" : "PENDING"} label={d.status === "PENDING" ? "awaiting client" : d.status.replace("_", " ").toLowerCase()} />
                  </div>
                  <p className="prose-plain text-sm">{d.message}</p>
                  {d.files.length > 0 && (
                    <div className="mt-2">
                      <FileList files={d.files} />
                    </div>
                  )}
                  {d.clientFeedback && (
                    <div className="mt-3 rounded-lg bg-amber-50 p-3 text-sm dark:bg-amber-950/40">
                      <p className="mb-1 text-xs font-medium text-amber-700 dark:text-amber-300">Client feedback · {fmtDateTime(d.respondedAt)}</p>
                      <p className="prose-plain">{d.clientFeedback}</p>
                    </div>
                  )}
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </div>
  );
}

async function ProjectMessages({ projectId, workspaceId, meId, clientName }: { projectId: string; workspaceId: string; meId: string; clientName?: string }) {
  let conv = await db.conversation.findFirst({ where: { workspaceId, projectId, type: "PROJECT" } });
  if (!conv) {
    const p = await db.project.findUnique({ where: { id: projectId }, select: { name: true, clientId: true } });
    conv = await db.conversation.create({ data: { workspaceId, projectId, clientId: p?.clientId, type: "PROJECT", title: p?.name ?? "Project" } });
  }
  const messages = await db.message.findMany({
    where: { conversationId: conv.id },
    include: { user: { select: { id: true, name: true, avatarColor: true, kind: true } }, files: { select: { id: true, name: true, size: true } } },
    orderBy: { createdAt: "asc" },
    take: 200,
  });
  await db.conversationRead.upsert({
    where: { conversationId_userId: { conversationId: conv.id, userId: meId } },
    create: { conversationId: conv.id, userId: meId, lastReadAt: new Date() },
    update: { lastReadAt: new Date() },
  });
  return (
    <Card title={clientName ? `Project chat with ${clientName}` : "Project chat"} pad={false} actions={<span className="text-xs text-slate-500">{clientName ? "The client sees these messages in their portal." : ""}</span>}>
      <div className="max-h-[60vh] overflow-y-auto">
        <MessageList messages={messages} meId={meId} />
      </div>
      <MessageComposer conversationId={conv.id} />
    </Card>
  );
}

async function ProjectTime({ projectId, meId, isAdmin, projects, tasks, rate, currency, finance }: { projectId: string; meId: string; isAdmin: boolean; projects: { id: string; name: string }[]; tasks: { id: string; name: string }[]; rate: number | null; currency: string; finance: boolean }) {
  const entries = await db.timeEntry.findMany({ where: { projectId }, include: { user: { select: { name: true } }, task: { select: { id: true, title: true } } }, orderBy: { startedAt: "desc" }, take: 300 });
  const total = entries.reduce((a, e) => a + e.minutes, 0);
  const billable = entries.filter((e) => e.billable).reduce((a, e) => a + e.minutes, 0);
  const byUser = new Map<string, number>();
  for (const e of entries) byUser.set(e.user.name, (byUser.get(e.user.name) ?? 0) + e.minutes);
  return (
    <div className="grid gap-6 lg:grid-cols-3">
      <div className="space-y-6 lg:col-span-2">
        <Card title={`Time entries · ${minutesToHours(total)}`} pad={false}>
          {entries.length === 0 ? (
            <p className="p-4 text-sm text-slate-500">No time logged on this project yet.</p>
          ) : (
            <table className="table">
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Who</th>
                  <th>Work</th>
                  <th className="text-right">Time</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {entries.map((e) => (
                  <tr key={e.id}>
                    <td className="whitespace-nowrap">{fmtDate(e.startedAt)}</td>
                    <td>{e.user.name}</td>
                    <td>
                      {e.task ? (
                        <Link href={`/app/tasks/${e.task.id}`} className="hover:underline">
                          {e.task.title}
                        </Link>
                      ) : null}
                      {e.description && <span className="block text-xs text-slate-500">{e.description}</span>}
                    </td>
                    <td className="text-right tabular-nums">
                      {e.endedAt ? minutesToHours(e.minutes) : "running"}
                      {!e.billable && <span className="block text-[10px] text-slate-400">non-billable</span>}
                    </td>
                    <td>
                      {e.endedAt && (e.userId === meId || isAdmin) && (
                        <ActionButton action={deleteTimeEntryAction} fields={{ id: e.id }} variant="ghost" confirm="Delete this time entry?">
                          <Trash2 size={13} />
                        </ActionButton>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </Card>
      </div>
      <div className="space-y-6">
        <Card title="Log time">
          <TimeEntryForm projects={projects} tasks={tasks} projectId={projectId} />
        </Card>
        <Card title="Summary">
          <KeyVal
            items={[
              ["Total", minutesToHours(total)],
              ["Billable", minutesToHours(billable)],
              ...(finance && rate ? ([["Billable value", money((billable / 60) * rate, currency)]] as [string, string][]) : []),
              ...[...byUser.entries()].map(([n, m]) => [n, minutesToHours(m)] as [string, string]),
            ]}
          />
        </Card>
      </div>
    </div>
  );
}

async function ProjectDocs({ projectId, clientId, workspaceId, projects }: { projectId: string; clientId: string | null; workspaceId: string; projects: { id: string; name: string }[] }) {
  const notes = await db.note.findMany({ where: { projectId, workspaceId }, include: { createdBy: { select: { name: true } } }, orderBy: [{ pinned: "desc" }, { updatedAt: "desc" }] });
  return (
    <Card
      title="Docs & notes"
      actions={
        <Modal trigger="New doc" title="New doc" wide triggerClass="btn btn-secondary btn-sm">
          <NoteForm projects={projects} clients={await db.client.findMany({ where: { workspaceId }, select: { id: true, name: true } })} projectId={projectId} clientId={clientId ?? undefined} />
        </Modal>
      }
    >
      {notes.length === 0 ? (
        <p className="text-sm text-slate-500">Keep specs, meeting notes, SOPs and checklists for this project here.</p>
      ) : (
        <ul className="divide-y divide-slate-100 dark:divide-slate-800">
          {notes.map((n) => (
            <li key={n.id} className="py-2">
              <Link href={`/app/notes/${n.id}`} className="font-medium hover:underline">
                {n.pinned && "📌 "}
                {n.title}
              </Link>
              <p className="text-xs text-slate-500">
                Updated {fmtDate(n.updatedAt)}
                {n.createdBy && ` · ${n.createdBy.name}`}
                {n.visibleToClient && " · visible to client"}
              </p>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

async function ProjectBilling({ projectId, currency, clientId }: { projectId: string; currency: string; clientId: string | null }) {
  const [invoices, expenses] = await Promise.all([
    db.invoice.findMany({ where: { projectId }, orderBy: { issueDate: "desc" } }),
    db.expense.findMany({ where: { projectId }, orderBy: { date: "desc" } }),
  ]);
  const invoiced = invoices.filter((i) => i.type === "INVOICE" && i.status !== "VOID").reduce((a, i) => a + num(i.total), 0);
  const paid = invoices.filter((i) => i.type === "INVOICE").reduce((a, i) => a + num(i.amountPaid), 0);
  const spent = expenses.reduce((a, e) => a + num(e.amount), 0);
  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
        <Stat label="Invoiced" value={money(invoiced, currency)} />
        <Stat label="Collected" value={money(paid, currency)} tone="green" />
        <Stat label="Expenses" value={money(spent, currency)} />
        <Stat label="Profit so far" value={money(paid - spent, currency)} tone={paid - spent < 0 ? "red" : "green"} />
      </div>
      <Card
        title="Invoices & quotes"
        pad={false}
        actions={
          clientId && (
            <span className="flex gap-2">
              <Link href={`/app/invoices/new?type=QUOTE&client=${clientId}&project=${projectId}`} className="btn btn-secondary btn-sm">
                New quote
              </Link>
              <Link href={`/app/invoices/new?client=${clientId}&project=${projectId}`} className="btn btn-primary btn-sm">
                New invoice
              </Link>
            </span>
          )
        }
      >
        {invoices.length === 0 ? (
          <p className="p-4 text-sm text-slate-500">No invoices for this project yet.</p>
        ) : (
          <table className="table">
            <tbody>
              {invoices.map((i) => {
                const st = displayStatus(i);
                return (
                  <tr key={i.id}>
                    <td>
                      <Link href={`/app/invoices/${i.id}`} className="font-medium hover:underline">
                        {i.number}
                      </Link>
                      <span className="ml-2 text-xs text-slate-500">{i.type.toLowerCase()}</span>
                    </td>
                    <td>{fmtDate(i.issueDate)}</td>
                    <td className="text-right tabular-nums">{money(i.total, i.currency)}</td>
                    <td>
                      <StatusBadge status={st} />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </Card>
    </div>
  );
}
