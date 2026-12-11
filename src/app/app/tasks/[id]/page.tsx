import Link from "next/link";
import { notFound } from "next/navigation";
import { Pencil, Play, Trash2 } from "lucide-react";
import { requireStaff } from "@/lib/auth";
import { db } from "@/lib/db";
import { projectOptions, staffOptions } from "@/lib/queries";
import { fmtDate, fmtDateTime, minutesToHours, num, timeAgo } from "@/lib/format";
import { Avatar, Badge, Card, DueText, KeyVal, PageHeader, StatusBadge } from "@/components/ui";
import { ActionButton, ActionForm, AutoSelect, Modal, SubmitButton } from "@/components/forms";
import { TaskForm, TimeEntryForm } from "@/components/entity-forms";
import { FileList, TaskTable } from "@/components/lists";
import { addTaskCommentAction, deleteTaskAction, deleteTimeEntryAction, setTaskStatusAction, startTimerAction } from "@/actions/work";

export const metadata = { title: "Task" };

export default async function TaskPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const s = await requireStaff();
  const t = await db.task.findFirst({
    where: { id, workspaceId: s.workspaceId },
    include: {
      project: { select: { id: true, name: true, color: true, client: { select: { id: true, name: true } } } },
      parent: { select: { id: true, title: true } },
      assignee: { select: { id: true, name: true, avatarColor: true } },
      createdBy: { select: { name: true } },
      subtasks: { include: { project: { select: { id: true, name: true, color: true } }, assignee: { select: { name: true, avatarColor: true } } }, orderBy: [{ position: "asc" }, { createdAt: "asc" }] },
      comments: { include: { user: { select: { name: true, avatarColor: true } } }, orderBy: { createdAt: "asc" } },
      timeEntries: { include: { user: { select: { name: true } } }, orderBy: { startedAt: "desc" } },
      files: { include: { uploadedBy: { select: { name: true } } }, orderBy: { createdAt: "desc" } },
    },
  });
  if (!t) notFound();
  const [projects, staff] = await Promise.all([projectOptions(s.workspaceId), staffOptions(s.workspaceId)]);
  const logged = t.timeEntries.reduce((a, e) => a + e.minutes, 0);
  const back = t.project ? `/app/projects/${t.project.id}?tab=tasks` : "/app/tasks";

  return (
    <div className="space-y-6">
      <PageHeader
        title={
          <span className="flex items-center gap-2">
            {t.title} <StatusBadge status={t.status} />
          </span>
        }
        subtitle={
          <>
            {t.parent && (
              <>
                Subtask of <Link href={`/app/tasks/${t.parent.id}`} className="link">{t.parent.title}</Link> ·{" "}
              </>
            )}
            {t.project ? (
              <Link href={`/app/projects/${t.project.id}`} className="link">
                {t.project.name}
              </Link>
            ) : (
              "No project"
            )}
            {t.project?.client && <> · {t.project.client.name}</>}
          </>
        }
        actions={
          <>
            <ActionForm action={setTaskStatusAction}>
              <input type="hidden" name="id" value={t.id} />
              <AutoSelect name="status" defaultValue={t.status} options={[{ value: "TODO", label: "To do" }, { value: "IN_PROGRESS", label: "In progress" }, { value: "REVIEW", label: "Review" }, { value: "DONE", label: "Done" }]} />
            </ActionForm>
            <ActionButton action={startTimerAction} fields={{ taskId: t.id, projectId: t.projectId }} variant="secondary">
              <Play size={14} /> Start timer
            </ActionButton>
            <Modal trigger={<><Pencil size={14} /> Edit</>} title="Edit task" wide triggerClass="btn btn-secondary btn-sm">
              <TaskForm task={t} projects={projects} staff={staff} />
            </Modal>
            <ActionButton action={deleteTaskAction} fields={{ id: t.id, back }} variant="ghost" confirm="Delete this task and its subtasks?">
              <Trash2 size={15} className="text-rose-500" />
            </ActionButton>
          </>
        }
      />
      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <Card title="Description">{t.description ? <p className="prose-plain">{t.description}</p> : <p className="text-sm text-slate-500">No description.</p>}</Card>

          <Card
            title={`Subtasks (${t.subtasks.filter((x) => x.status === "DONE").length}/${t.subtasks.length})`}
            actions={
              <Modal trigger="Add subtask" title="New subtask" wide triggerClass="btn btn-secondary btn-sm">
                <TaskForm projects={projects} staff={staff} projectId={t.projectId} parentId={t.id} assigneeId={t.assigneeId ?? undefined} />
              </Modal>
            }
            pad={false}
          >
            <TaskTable tasks={t.subtasks} empty="No subtasks." />
          </Card>

          <Card title={`Comments (${t.comments.length})`}>
            <ul className="mb-4 space-y-4">
              {t.comments.map((c) => (
                <li key={c.id} className="flex gap-3">
                  <Avatar name={c.user.name} color={c.user.avatarColor} />
                  <div className="min-w-0 flex-1">
                    <p className="text-sm">
                      <b className="font-medium">{c.user.name}</b> <span className="text-xs text-slate-500">{timeAgo(c.createdAt)}</span>
                    </p>
                    <p className="prose-plain text-sm">{c.body}</p>
                  </div>
                </li>
              ))}
            </ul>
            <ActionForm action={addTaskCommentAction} resetOnSuccess className="space-y-2">
              <input type="hidden" name="taskId" value={t.id} />
              <textarea name="body" rows={3} required placeholder="Write a comment… (the assignee gets notified)" className="input" />
              <div className="flex items-center justify-between gap-2">
                <input type="file" name="files" multiple className="text-xs" />
                <SubmitButton size="sm">Comment</SubmitButton>
              </div>
            </ActionForm>
          </Card>

          <Card title="Files" pad={false}>
            <div className="px-4">
              <FileList files={t.files} manage empty="No files attached. Attach files with a comment." />
            </div>
          </Card>
        </div>

        <div className="space-y-6">
          <Card title="Details">
            <KeyVal
              items={[
                ["Assignee", t.assignee ? <span className="flex items-center gap-1.5"><Avatar name={t.assignee.name} color={t.assignee.avatarColor} size={20} />{t.assignee.name}</span> : "Unassigned"],
                ["Priority", <Badge key="p" tone={t.priority === "URGENT" ? "red" : t.priority === "HIGH" ? "amber" : "gray"}>{t.priority.toLowerCase()}</Badge>],
                ["Start", fmtDate(t.startDate)],
                ["Due", <DueText key="d" due={t.dueDate} done={t.status === "DONE"} />],
                ["Estimate", t.estimateHours != null ? `${num(t.estimateHours)}h` : "—"],
                ["Logged", minutesToHours(logged)],
                ["Client portal", t.visibleToClient ? "Visible" : "Hidden"],
                ["Created", `${fmtDate(t.createdAt)}${t.createdBy ? ` by ${t.createdBy.name}` : ""}`],
              ]}
            />
          </Card>
          <Card
            title={`Time (${minutesToHours(logged)})`}
            actions={
              <Modal trigger="Log time" title="Log time on this task" triggerClass="btn btn-secondary btn-sm">
                <TimeEntryForm projects={projects} taskId={t.id} />
              </Modal>
            }
          >
            {t.timeEntries.length === 0 ? (
              <p className="text-sm text-slate-500">No time logged yet.</p>
            ) : (
              <ul className="space-y-2 text-sm">
                {t.timeEntries.map((e) => (
                  <li key={e.id} className="flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <p className="truncate">{e.description || "Work"}</p>
                      <p className="text-xs text-slate-500">
                        {e.user.name} · {fmtDateTime(e.startedAt)}
                        {!e.endedAt && " · running"}
                      </p>
                    </div>
                    <span className="shrink-0 tabular-nums">{e.endedAt ? minutesToHours(e.minutes) : "⏱"}</span>
                    {e.endedAt && (e.userId === s.user.id || s.user.role === "OWNER" || s.user.role === "ADMIN") && (
                      <ActionButton action={deleteTimeEntryAction} fields={{ id: e.id }} variant="ghost" confirm="Delete this time entry?">
                        <Trash2 size={13} />
                      </ActionButton>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>
      </div>
    </div>
  );
}
