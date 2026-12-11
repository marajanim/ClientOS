import Link from "next/link";
import clsx from "clsx";
import { Plus } from "lucide-react";
import { db } from "@/lib/db";
import { requireSuper } from "@/lib/auth";
import { fmtDate } from "@/lib/format";
import { EmptyState, PageHeader, StatusBadge } from "@/components/ui";
import { Modal } from "@/components/forms";
import { NewWorkspaceForm } from "../workspace-form";

export const metadata = { title: "Workspaces" };

export default async function Workspaces({ searchParams }: { searchParams: Promise<{ q?: string; status?: string }> }) {
  await requireSuper();
  const sp = await searchParams;
  const status = ["TRIAL", "ACTIVE", "SUSPENDED"].includes(sp.status ?? "") ? (sp.status as "TRIAL" | "ACTIVE" | "SUSPENDED") : undefined;
  const [list, plans] = await Promise.all([
    db.workspace.findMany({
      where: { ...(status ? { status } : {}), ...(sp.q ? { OR: [{ name: { contains: sp.q } }, { slug: { contains: sp.q } }, { users: { some: { email: { contains: sp.q } } } }] } : {}) },
      include: { plan: true, users: { where: { role: "OWNER" }, select: { name: true, email: true }, take: 1 }, _count: { select: { users: true, clients: true, projects: true } } },
      orderBy: { createdAt: "desc" },
    }),
    db.plan.findMany({ orderBy: { sortOrder: "asc" }, select: { id: true, name: true } }),
  ]);
  return (
    <div>
      <PageHeader
        title="Workspaces"
        subtitle="Each workspace is one business with its own team, clients and data."
        actions={
          <Modal trigger={<><Plus size={16} /> New workspace</>} title="New workspace" wide>
            <NewWorkspaceForm plans={plans} />
          </Modal>
        }
      />
      <div className="mb-4 flex flex-wrap items-center gap-2">
        {["", "TRIAL", "ACTIVE", "SUSPENDED"].map((k) => (
          <Link key={k} href={`/super/workspaces${k ? `?status=${k}` : ""}`} className={clsx("rounded-full px-3 py-1 text-sm", (status ?? "") === k ? "bg-brand-600 text-white" : "bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300")}>
            {k ? k.toLowerCase() : "all"}
          </Link>
        ))}
        <form className="ml-auto">
          <input name="q" defaultValue={sp.q} placeholder="Search name or email" className="input w-56" />
        </form>
      </div>
      {list.length === 0 ? (
        <EmptyState title="No workspaces found." />
      ) : (
        <div className="card overflow-x-auto">
          <table className="table">
            <thead>
              <tr>
                <th>Workspace</th>
                <th>Owner</th>
                <th>Plan</th>
                <th>Users / clients / projects</th>
                <th>Status</th>
                <th>Trial / paid until</th>
              </tr>
            </thead>
            <tbody>
              {list.map((w) => (
                <tr key={w.id}>
                  <td>
                    <Link href={`/super/workspaces/${w.id}`} className="font-medium hover:underline">
                      {w.name}
                    </Link>
                    <p className="text-xs text-slate-500">{w.slug}</p>
                  </td>
                  <td className="text-sm">
                    {w.users[0]?.name ?? "—"}
                    <p className="text-xs text-slate-500">{w.users[0]?.email}</p>
                  </td>
                  <td>{w.plan?.name ?? "—"}</td>
                  <td>
                    {w._count.users} / {w._count.clients} / {w._count.projects}
                  </td>
                  <td>
                    <StatusBadge status={w.status} />
                  </td>
                  <td className="text-sm">{w.status === "TRIAL" ? fmtDate(w.trialEndsAt) : fmtDate(w.paidUntil)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
