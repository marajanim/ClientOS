import { Plus } from "lucide-react";
import { can, requireStaff } from "@/lib/auth";
import { db } from "@/lib/db";
import { money, num, timeAgo } from "@/lib/format";
import { Avatar, Badge, Card, Field, PageHeader } from "@/components/ui";
import { ActionButton, ActionForm, Modal, SubmitButton } from "@/components/forms";
import { inviteMemberAction, removeMemberAction, updateMemberAction } from "@/actions/workspace";

export const metadata = { title: "Team" };
const ROLES = [
  ["OWNER", "Owner: everything, incl. billing and deleting"],
  ["ADMIN", "Admin: everything except removing the owner"],
  ["MANAGER", "Manager: clients, projects, leads, services (no money)"],
  ["MEMBER", "Member: their projects, tasks, tickets, messages, time"],
] as const;

function MemberFields({ u }: { u?: { id: string; name: string; role: string | null; title: string | null; capacity: number; hourlyRate: unknown; isActive: boolean } }) {
  return (
    <>
      <Field label="Name">
        <input name="name" required defaultValue={u?.name} className="input" />
      </Field>
      <Field label="Job title">
        <input name="title" defaultValue={u?.title ?? ""} placeholder="Designer, Developer…" className="input" />
      </Field>
      <Field label="Role">
        <select name="role" defaultValue={u?.role ?? "MEMBER"} className="input">
          {ROLES.map(([v, l]) => (
            <option key={v} value={v}>
              {l}
            </option>
          ))}
        </select>
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Capacity (h/week)">
          <input name="capacity" type="number" min="0" defaultValue={u?.capacity ?? 40} className="input" />
        </Field>
        <Field label="Cost per hour">
          <input name="hourlyRate" type="number" step="0.01" min="0" defaultValue={u?.hourlyRate != null ? num(u.hourlyRate) : ""} className="input" />
        </Field>
      </div>
    </>
  );
}

export default async function TeamPage() {
  const s = await requireStaff();
  const manage = can(s.user.role, "team");
  const users = await db.user.findMany({
    where: { workspaceId: s.workspaceId, kind: "STAFF" },
    include: { _count: { select: { assignedTasks: { where: { status: { not: "DONE" } } } } } },
    orderBy: [{ isActive: "desc" }, { createdAt: "asc" }],
  });
  const plan = s.workspace.plan;
  const activeCount = users.filter((u) => u.isActive).length;
  return (
    <div>
      <PageHeader
        title="Team"
        subtitle={plan ? `${activeCount} of ${plan.maxUsers} seats used on the ${plan.name} plan` : `${activeCount} members`}
        actions={
          manage && (
            <Modal trigger={<><Plus size={16} /> Add member</>} title="Add team member">
              <ActionForm action={inviteMemberAction} className="space-y-3">
                <Field label="Email (their login)">
                  <input name="email" type="email" required className="input" />
                </Field>
                <MemberFields />
                <Field label="Password" hint="Min 8 characters. Share it with them; they can change it from their profile.">
                  <input name="password" type="text" minLength={8} required className="input" />
                </Field>
                <SubmitButton>Add member</SubmitButton>
              </ActionForm>
            </Modal>
          )
        }
      />
      <Card pad={false}>
        <table className="table">
          <thead>
            <tr>
              <th>Member</th>
              <th>Role</th>
              <th>Open tasks</th>
              <th>Capacity</th>
              <th>Last login</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {users.map((u) => (
              <tr key={u.id} className={u.isActive ? "" : "opacity-50"}>
                <td>
                  <span className="flex items-center gap-2">
                    <Avatar name={u.name} color={u.avatarColor} />
                    <span>
                      <span className="font-medium">{u.name}</span>
                      {u.id === s.user.id && <span className="text-xs text-slate-500"> (you)</span>}
                      <span className="block text-xs text-slate-500">
                        {u.email}
                        {u.title && ` · ${u.title}`}
                      </span>
                    </span>
                  </span>
                </td>
                <td>
                  <Badge tone={u.role === "OWNER" ? "purple" : u.role === "ADMIN" ? "indigo" : u.role === "MANAGER" ? "blue" : "gray"}>{u.role?.toLowerCase()}</Badge>
                  {!u.isActive && <Badge className="ml-1">disabled</Badge>}
                </td>
                <td>{u._count.assignedTasks}</td>
                <td>
                  {u.capacity}h/wk{u.hourlyRate != null && <span className="block text-xs text-slate-500">{money(u.hourlyRate, s.workspace.currency)}/h</span>}
                </td>
                <td className="text-slate-500">{u.lastLoginAt ? timeAgo(u.lastLoginAt) : "never"}</td>
                <td className="whitespace-nowrap text-right">
                  {manage && (
                    <>
                      <Modal trigger="Edit" title={`Edit ${u.name}`} triggerClass="btn btn-ghost btn-sm">
                        <ActionForm action={updateMemberAction} className="space-y-3">
                          <input type="hidden" name="id" value={u.id} />
                          <MemberFields u={u} />
                          <Field label="New password (leave empty to keep)">
                            <input name="password" type="text" minLength={8} className="input" />
                          </Field>
                          <Field label="Access">
                            <select name="isActive" defaultValue={u.isActive ? "true" : "false"} className="input">
                              <option value="true">Active (can log in)</option>
                              <option value="false">Disabled (cannot log in)</option>
                            </select>
                          </Field>
                          <SubmitButton>Save</SubmitButton>
                        </ActionForm>
                      </Modal>
                      {u.id !== s.user.id && u.role !== "OWNER" && (
                        <ActionButton action={removeMemberAction} fields={{ id: u.id }} variant="ghost" confirm={`Remove ${u.name}? Their tasks become unassigned.`}>
                          Remove
                        </ActionButton>
                      )}
                    </>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>
      <Card title="What each role can do" className="mt-6">
        <ul className="space-y-1 text-sm text-slate-600 dark:text-slate-400">
          {ROLES.map(([v, l]) => (
            <li key={v}>{l}</li>
          ))}
        </ul>
      </Card>
    </div>
  );
}
