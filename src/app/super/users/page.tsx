import Link from "next/link";
import { db } from "@/lib/db";
import { requireSuper } from "@/lib/auth";
import { fmtDateTime, humanize } from "@/lib/format";
import { PageHeader } from "@/components/ui";
import { ActionButton } from "@/components/forms";
import { impersonateAction, toggleUserActiveAction } from "@/actions/super";

export const metadata = { title: "All users" };

export default async function Users({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  await requireSuper();
  const sp = await searchParams;
  const users = await db.user.findMany({
    where: { kind: { not: "SUPER_ADMIN" }, ...(sp.q ? { OR: [{ name: { contains: sp.q } }, { email: { contains: sp.q } }] } : {}) },
    include: { workspace: { select: { id: true, name: true } }, client: { select: { name: true } } },
    orderBy: { createdAt: "desc" },
    take: 200,
  });
  return (
    <div>
      <PageHeader title="All users" subtitle="Team members and client logins across every workspace." />
      <form className="mb-4">
        <input name="q" defaultValue={sp.q} placeholder="Search name or email" className="input max-w-sm" />
      </form>
      <div className="card overflow-x-auto">
        <table className="table">
          <thead>
            <tr>
              <th>Name</th>
              <th>Email</th>
              <th>Workspace</th>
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
                <td>{u.workspace ? <Link href={`/super/workspaces/${u.workspace.id}`} className="hover:underline">{u.workspace.name}</Link> : "—"}</td>
                <td>{u.kind === "CLIENT" ? `Client · ${u.client?.name ?? ""}` : humanize(u.role ?? "MEMBER")}</td>
                <td className="text-sm">{u.lastLoginAt ? fmtDateTime(u.lastLoginAt) : "never"}</td>
                <td>
                  <div className="flex justify-end gap-1">
                    <ActionButton action={impersonateAction} fields={{ userId: u.id }} variant="ghost" size="sm">
                      Log in as
                    </ActionButton>
                    <ActionButton action={toggleUserActiveAction} fields={{ userId: u.id }} variant="ghost" size="sm">
                      {u.isActive ? "Disable" : "Enable"}
                    </ActionButton>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
