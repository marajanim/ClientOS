import Link from "next/link";
import { Play, Trash2 } from "lucide-react";
import { requireStaff } from "@/lib/auth";
import { db } from "@/lib/db";
import { projectOptions, staffOptions } from "@/lib/queries";
import { fmtDate, minutesToHours, toInputDate } from "@/lib/format";
import { Card, PageHeader, Stat } from "@/components/ui";
import { ActionButton, ActionForm, SubmitButton } from "@/components/forms";
import { TimeEntryForm } from "@/components/entity-forms";
import { deleteTimeEntryAction, startTimerAction } from "@/actions/work";

export const metadata = { title: "Time tracking" };

export default async function TimePage({ searchParams }: { searchParams: Promise<{ week?: string; user?: string }> }) {
  const sp = await searchParams;
  const s = await requireStaff();
  const isAdmin = s.user.role === "OWNER" || s.user.role === "ADMIN" || s.user.role === "MANAGER";
  const userId = isAdmin && sp.user ? sp.user : s.user.id;
  // Week starting Monday (Dhaka)
  const base = /^\d{4}-\d{2}-\d{2}$/.test(sp.week ?? "") ? new Date(`${sp.week}T00:00:00+06:00`) : new Date();
  const local = new Date(base.getTime() + 6 * 3600000);
  const dow = (local.getUTCDay() + 6) % 7;
  const monday = new Date(Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate() - dow) - 6 * 3600000);
  const days = Array.from({ length: 7 }, (_, i) => new Date(monday.getTime() + i * 86400000));
  const end = new Date(monday.getTime() + 7 * 86400000);
  const [entries, projects, staff, tasks] = await Promise.all([
    db.timeEntry.findMany({ where: { workspaceId: s.workspaceId, userId, startedAt: { gte: monday, lt: end } }, include: { project: { select: { id: true, name: true, color: true } }, task: { select: { id: true, title: true } } }, orderBy: { startedAt: "desc" } }),
    projectOptions(s.workspaceId, true),
    staffOptions(s.workspaceId),
    db.task.findMany({ where: { workspaceId: s.workspaceId, assigneeId: s.user.id, status: { not: "DONE" } }, select: { id: true, title: true }, orderBy: { dueDate: "asc" } }),
  ]);
  const dayKey = (d: Date) => toInputDate(d);
  const totals = new Map<string, number>();
  for (const e of entries) totals.set(dayKey(e.startedAt), (totals.get(dayKey(e.startedAt)) ?? 0) + e.minutes);
  const total = entries.reduce((a, e) => a + e.minutes, 0);
  const billable = entries.filter((e) => e.billable).reduce((a, e) => a + e.minutes, 0);
  const wk = (d: Date) => `/app/time?week=${toInputDate(d)}${sp.user ? `&user=${sp.user}` : ""}`;
  return (
    <div className="space-y-6">
      <PageHeader title="Time tracking" subtitle="Start a timer from any task, or log time by hand. Billable time feeds hourly invoices and reports." />
      <div className="flex flex-wrap items-center gap-2">
        <Link href={wk(new Date(monday.getTime() - 7 * 86400000))} className="btn btn-secondary btn-sm">
          ← Prev
        </Link>
        <span className="font-medium">
          Week of {fmtDate(monday)}
        </span>
        <Link href={wk(new Date(monday.getTime() + 7 * 86400000))} className="btn btn-secondary btn-sm">
          Next →
        </Link>
        {isAdmin && (
          <form className="ml-auto flex gap-2">
            {sp.week && <input type="hidden" name="week" value={sp.week} />}
            <select name="user" defaultValue={userId} className="input !w-auto !py-1 text-sm">
              {staff.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.name}
                </option>
              ))}
            </select>
            <button className="btn btn-secondary btn-sm">Show</button>
          </form>
        )}
      </div>
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Stat label="This week" value={minutesToHours(total)} />
        <Stat label="Billable" value={minutesToHours(billable)} tone="green" />
        <Stat label="Entries" value={entries.length} />
        <Stat label="Daily average" value={minutesToHours(Math.round(total / 5))} hint="over 5 working days" />
      </div>
      <div className="grid grid-cols-7 gap-2">
        {days.map((d) => (
          <div key={d.toISOString()} className="card p-3 text-center">
            <p className="text-xs text-slate-500">{d.toLocaleDateString("en-GB", { weekday: "short", day: "2-digit", timeZone: "Asia/Dhaka" })}</p>
            <p className="mt-1 font-semibold tabular-nums">{minutesToHours(totals.get(dayKey(d)) ?? 0)}</p>
          </div>
        ))}
      </div>
      <div className="grid gap-6 lg:grid-cols-3">
        <Card title="Entries" pad={false} className="lg:col-span-2">
          {entries.length === 0 ? (
            <p className="p-4 text-sm text-slate-500">No time logged this week.</p>
          ) : (
            <table className="table">
              <tbody>
                {entries.map((e) => (
                  <tr key={e.id}>
                    <td className="whitespace-nowrap">{fmtDate(e.startedAt)}</td>
                    <td>
                      {e.task ? (
                        <Link href={`/app/tasks/${e.task.id}`} className="font-medium hover:underline">
                          {e.task.title}
                        </Link>
                      ) : (
                        <span className="font-medium">{e.description || "Work"}</span>
                      )}
                      <p className="text-xs text-slate-500">
                        {e.project ? e.project.name : "No project"}
                        {e.task && e.description ? ` · ${e.description}` : ""}
                        {!e.billable && " · non-billable"}
                      </p>
                    </td>
                    <td className="text-right tabular-nums">{e.endedAt ? minutesToHours(e.minutes) : "running"}</td>
                    <td className="w-10">
                      {e.endedAt && (
                        <ActionButton action={deleteTimeEntryAction} fields={{ id: e.id }} variant="ghost" confirm="Delete this entry?">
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
        <div className="space-y-6">
          <Card title="Start a timer">
            <ActionForm action={startTimerAction} className="space-y-3">
              <select name="taskId" className="input">
                <option value="">— no task —</option>
                {tasks.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.title}
                  </option>
                ))}
              </select>
              <select name="projectId" className="input">
                <option value="">— no project —</option>
                {projects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
              <input name="description" placeholder="What are you working on?" className="input" />
              <SubmitButton>
                <Play size={14} /> Start
              </SubmitButton>
            </ActionForm>
          </Card>
          <Card title="Log time manually">
            <TimeEntryForm projects={projects} tasks={tasks.map((t) => ({ id: t.id, name: t.title }))} />
          </Card>
        </div>
      </div>
    </div>
  );
}
