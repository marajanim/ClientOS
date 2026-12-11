import { requireStaff } from "@/lib/auth";
import { db } from "@/lib/db";
import { fmtDateTime } from "@/lib/format";
import { Avatar, Card, PageHeader } from "@/components/ui";
import Link from "next/link";

export const metadata = { title: "Activity log" };

export default async function ActivityPage({ searchParams }: { searchParams: Promise<{ page?: string }> }) {
  const sp = await searchParams;
  const s = await requireStaff();
  const page = Math.max(1, Number(sp.page) || 1);
  const rows = await db.activity.findMany({ where: { workspaceId: s.workspaceId }, include: { user: { select: { name: true, avatarColor: true } } }, orderBy: { createdAt: "desc" }, skip: (page - 1) * 50, take: 51 });
  return (
    <div>
      <PageHeader title="Activity log" subtitle="Who did what, and when." />
      <Card pad={false}>
        <ul className="divide-y divide-slate-100 dark:divide-slate-800">
          {rows.slice(0, 50).map((a) => (
            <li key={a.id} className="flex items-center gap-3 px-4 py-2.5 text-sm">
              <Avatar name={a.user?.name ?? "System"} color={a.user?.avatarColor} size={24} />
              <p className="flex-1">
                <b className="font-medium">{a.user?.name ?? "System"}</b> {a.message}
              </p>
              <span className="whitespace-nowrap text-xs text-slate-500">{fmtDateTime(a.createdAt)}</span>
            </li>
          ))}
          {rows.length === 0 && <li className="p-6 text-center text-sm text-slate-500">No activity yet.</li>}
        </ul>
      </Card>
      <div className="mt-4 flex justify-between">
        {page > 1 ? <Link href={`/app/activity?page=${page - 1}`} className="btn btn-secondary btn-sm">← Newer</Link> : <span />}
        {rows.length > 50 && <Link href={`/app/activity?page=${page + 1}`} className="btn btn-secondary btn-sm">Older →</Link>}
      </div>
    </div>
  );
}
