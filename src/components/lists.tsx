import Link from "next/link";
import { Check, Download, Eye, EyeOff, FileText, Trash2 } from "lucide-react";
import clsx from "clsx";
import { ActionButton } from "./forms";
import { Avatar, Badge, DueText, EmptyState, StatusBadge } from "./ui";
import { fmtDateTime, timeAgo } from "@/lib/format";
import { deleteFileAction, toggleFileVisibilityAction, toggleTaskDoneAction } from "@/actions/work";

export function fileSize(n: number) {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(0)} KB`;
  return `${(n / 1024 / 1024).toFixed(1)} MB`;
}

type FileRow = { id: string; name: string; size: number; mimeType: string; createdAt: Date; visibleToClient: boolean; uploadedBy?: { name: string } | null; project?: { id: string; name: string } | null };

export function FileList({ files, manage, empty = "No files yet." }: { files: FileRow[]; manage?: boolean; empty?: string }) {
  if (!files.length) return <EmptyState title={empty} />;
  return (
    <ul className="divide-y divide-slate-100 dark:divide-slate-800">
      {files.map((f) => (
        <li key={f.id} className="flex flex-wrap items-center gap-3 py-2">
          <FileText size={18} className="shrink-0 text-slate-400" />
          <div className="min-w-0 flex-1">
            <a href={`/api/files/${f.id}?inline=1`} target="_blank" rel="noreferrer" className="link block truncate text-sm font-medium">
              {f.name}
            </a>
            <p className="text-xs text-slate-500">
              {fileSize(f.size)} · {timeAgo(f.createdAt)}
              {f.uploadedBy ? ` · ${f.uploadedBy.name}` : ""}
              {f.project ? (
                <>
                  {" · "}
                  <Link href={`/app/projects/${f.project.id}`} className="hover:underline">
                    {f.project.name}
                  </Link>
                </>
              ) : null}
            </p>
          </div>
          {manage && <Badge tone={f.visibleToClient ? "green" : "gray"}>{f.visibleToClient ? "Client can see" : "Internal"}</Badge>}
          <a href={`/api/files/${f.id}`} className="btn btn-ghost btn-sm" aria-label="Download">
            <Download size={15} />
          </a>
          {manage && (
            <>
              <ActionButton action={toggleFileVisibilityAction} fields={{ id: f.id }} variant="ghost">
                {f.visibleToClient ? <EyeOff size={15} /> : <Eye size={15} />}
              </ActionButton>
              <ActionButton action={deleteFileAction} fields={{ id: f.id }} variant="ghost" confirm={`Delete ${f.name}?`}>
                <Trash2 size={15} className="text-rose-500" />
              </ActionButton>
            </>
          )}
        </li>
      ))}
    </ul>
  );
}

type Msg = { id: string; body: string; createdAt: Date; user: { id: string; name: string; avatarColor: string; kind: string }; files: { id: string; name: string; size: number }[] };
export function MessageList({ messages, meId }: { messages: Msg[]; meId: string }) {
  if (!messages.length) return <p className="p-8 text-center text-sm text-slate-500">No messages yet. Say hello 👋</p>;
  return (
    <div className="flex flex-col gap-3 p-4">
      {messages.map((m) => {
        const mine = m.user.id === meId;
        return (
          <div key={m.id} className={clsx("flex gap-2", mine && "flex-row-reverse")}>
            <Avatar name={m.user.name} color={m.user.avatarColor} size={28} />
            <div className={clsx("max-w-[75%] rounded-2xl px-3 py-2 text-sm", mine ? "bg-brand-600 text-white" : "bg-slate-100 dark:bg-slate-800")}>
              <p className={clsx("mb-0.5 text-[11px]", mine ? "text-brand-100" : "text-slate-500")}>
                {m.user.name}
                {m.user.kind === "CLIENT" ? " (client)" : ""} · {fmtDateTime(m.createdAt)}
              </p>
              {m.body && <p className="whitespace-pre-wrap break-words">{m.body}</p>}
              {m.files.map((f) => (
                <a key={f.id} href={`/api/files/${f.id}`} className={clsx("mt-1 flex items-center gap-1 text-xs underline", mine ? "text-white" : "")}>
                  <FileText size={12} /> {f.name} ({fileSize(f.size)})
                </a>
              ))}
            </div>
          </div>
        );
      })}
    </div>
  );
}

type TaskRow = { id: string; title: string; status: string; priority: string; dueDate: Date | null; assignee?: { name: string; avatarColor: string } | null; project?: { id: string; name: string; color: string } | null; _count?: { subtasks: number } };
export function TaskTable({ tasks, empty = "No tasks." }: { tasks: TaskRow[]; empty?: string }) {
  if (!tasks.length) return <EmptyState title={empty} />;
  return (
    <div className="overflow-x-auto">
      <table className="table">
        <thead>
          <tr>
            <th className="w-8"></th>
            <th>Task</th>
            <th>Project</th>
            <th>Assignee</th>
            <th>Due</th>
            <th>Status</th>
          </tr>
        </thead>
        <tbody>
          {tasks.map((t) => (
            <tr key={t.id}>
              <td>
                <ActionButton action={toggleTaskDoneAction} fields={{ id: t.id }} variant="ghost" className="!p-0">
                  <span className={clsx("flex h-4 w-4 items-center justify-center rounded border", t.status === "DONE" ? "border-emerald-500 bg-emerald-500 text-white" : "border-slate-300 dark:border-slate-600")}>
                    {t.status === "DONE" && <Check size={12} />}
                  </span>
                </ActionButton>
              </td>
              <td className="max-w-xs">
                <Link href={`/app/tasks/${t.id}`} className={clsx("font-medium hover:underline", t.status === "DONE" && "text-slate-400 line-through")}>
                  {t.title}
                </Link>
                {t.priority === "URGENT" || t.priority === "HIGH" ? (
                  <Badge tone={t.priority === "URGENT" ? "red" : "amber"} className="ml-2">
                    {t.priority.toLowerCase()}
                  </Badge>
                ) : null}
              </td>
              <td>
                {t.project ? (
                  <Link href={`/app/projects/${t.project.id}`} className="flex items-center gap-1.5 text-slate-600 hover:underline dark:text-slate-400">
                    <span className="h-2 w-2 rounded-full" style={{ background: t.project.color }} />
                    {t.project.name}
                  </Link>
                ) : (
                  <span className="text-slate-400">—</span>
                )}
              </td>
              <td>{t.assignee ? <span className="flex items-center gap-1.5"><Avatar name={t.assignee.name} color={t.assignee.avatarColor} size={22} />{t.assignee.name}</span> : <span className="text-slate-400">—</span>}</td>
              <td>
                <DueText due={t.dueDate} done={t.status === "DONE"} />
              </td>
              <td>
                <StatusBadge status={t.status} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

type Act = { id: string; message: string; createdAt: Date; user: { name: string; avatarColor: string } | null };
export function ActivityFeed({ items }: { items: Act[] }) {
  if (!items.length) return <p className="text-sm text-slate-500">Nothing yet.</p>;
  return (
    <ul className="space-y-3">
      {items.map((a) => (
        <li key={a.id} className="flex gap-2 text-sm">
          <Avatar name={a.user?.name ?? "System"} color={a.user?.avatarColor} size={24} />
          <div>
            <p>
              <b className="font-medium">{a.user?.name ?? "System"}</b> {a.message}
            </p>
            <p className="text-xs text-slate-500">{timeAgo(a.createdAt)}</p>
          </div>
        </li>
      ))}
    </ul>
  );
}
