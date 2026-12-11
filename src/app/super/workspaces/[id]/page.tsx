import Link from "next/link";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { requireSuper } from "@/lib/auth";
import { fmtDate, fmtDateTime, humanize } from "@/lib/format";
import { workspaceStorageBytes } from "@/lib/storage";
import { fileSize } from "@/components/lists";
import { Card, KeyVal, PageHeader, StatusBadge } from "@/components/ui";
import { ActionButton, ActionForm, Modal, SubmitButton } from "@/components/forms";
import { deleteWorkspaceAction, impersonateAction, superResetPasswordAction, toggleUserActiveAction } from "@/actions/super";
import { EditWorkspaceForm } from "../../workspace-form";

export const metadata = { title: "Workspace" };

export default async function WorkspaceDetail({ params }: { params: Promise<{ id: string }> }) {
  await requireSuper();
  const { id } = await params;
  const ws = await db.workspace.findUnique({ where: { id }, include: { plan: true, _count: { select: { clients: true, projects: true, invoices: true, tickets: true } } } });
  if (!ws) notFound();
  const [users, plans, storage] = await Promise.all([
    db.user.findMany({ where: { workspaceId: id }, include: { client: { select: { name: true } } }, orderBy: [{ kind: "desc" }, { createdAt: "asc" }] }),
    db.plan.findMany({ orderBy: { sortOrder: "asc" }, select: { id: true, name: true } }),
    workspaceStorageBytes(id),
  ]);
  return (
    <div className="space-y-6">
      <Link href="/super/workspaces" className="text-sm text-slate-500 hover:underline">
        ← Workspaces
      </Link>
      <PageHeader title={ws.name} subtitle={`Created ${fmtDate(ws.createdAt)} · ${ws.slug}`} actions={<StatusBadge status={ws.status} />} />
      <div className="grid gap-6 lg:grid-cols-3">
        <Card title="Subscription" className="lg:col-span-2">
          <EditWorkspaceForm ws={ws} plans={plans} />
        </Card>
        <Card title="Usage">
          <KeyVal
            items={[
              ["Plan", ws.plan?.name ?? "—"],
              ["Team users", `${users.filter((u) => u.kind === "STAFF").length} / ${ws.plan?.maxUsers ?? "∞"}`],
              ["Clients", `${ws._count.clients} / ${ws.plan?.maxClients ?? "∞"}`],
              ["Projects", `${ws._count.projects}`],
              ["Invoices", `${ws._count.invoices}`],
              ["Tickets", `${ws._count.tickets}`],
              ["Storage", `${fileSize(storage)} / ${ws.plan?.maxStorageMb ?? "∞"} MB`],
              ["Currency", ws.currency],
            ]}
          />
        </Card>
      </div>
      <Card title={`Users (${users.length})`} pad={false}>
        <table className="table">
          <thead>
            <tr>
              <th>Name</th>
              <th>Email</th>
              <th>Type</th>
              <th>Last login</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {users.map((u) => (
              <tr key={u.id} className={u.isActive ? "" : "opacity-50"}>
                <td className="font-medium">{u.name}</td>
                <td>{u.email}</td>
                <td>{u.kind === "CLIENT" ? `Client · ${u.client?.name ?? ""}` : humanize(u.role ?? "MEMBER")}</td>
                <td className="text-sm">{u.lastLoginAt ? fmtDateTime(u.lastLoginAt) : "never"}</td>
                <td>
                  <div className="flex justify-end gap-1">
                    <ActionButton action={impersonateAction} fields={{ userId: u.id }} variant="ghost" size="sm">
                      Log in as
                    </ActionButton>
                    <Modal trigger="Reset password" title={`Reset password for ${u.name}`} triggerClass="btn btn-ghost btn-sm">
                      <ActionForm action={superResetPasswordAction} showSuccess resetOnSuccess className="space-y-3">
                        <input type="hidden" name="userId" value={u.id} />
                        <input name="password" type="text" minLength={8} required placeholder="New password (8+ characters)" className="input" />
                        <SubmitButton>Set password</SubmitButton>
                      </ActionForm>
                    </Modal>
                    <ActionButton action={toggleUserActiveAction} fields={{ userId: u.id }} variant="ghost" size="sm">
                      {u.isActive ? "Disable" : "Enable"}
                    </ActionButton>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>
      <Card title="Danger zone">
        <ActionForm action={deleteWorkspaceAction} className="flex flex-wrap items-end gap-3">
          <input type="hidden" name="id" value={ws.id} />
          <label className="text-sm">
            Type <b>DELETE</b> to remove this workspace and all its data forever
            <input name="confirm" required className="input mt-1 w-48" />
          </label>
          <SubmitButton variant="danger">Delete workspace</SubmitButton>
        </ActionForm>
      </Card>
    </div>
  );
}
