import Link from "next/link";
import { can, requireStaff } from "@/lib/auth";
import { db } from "@/lib/db";
import { money } from "@/lib/format";
import { Card, PageHeader, StatusBadge } from "@/components/ui";

export const metadata = { title: "Search" };

export default async function SearchPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const sp = await searchParams;
  const s = await requireStaff();
  const q = (sp.q ?? "").trim();
  const ws = s.workspaceId;
  const finance = can(s.user.role, "finance");
  const [clients, projects, tasks, invoices, tickets, notes] = q
    ? await Promise.all([
        db.client.findMany({ where: { workspaceId: ws, OR: [{ name: { contains: q } }, { email: { contains: q } }, { contactName: { contains: q } }] }, take: 10 }),
        db.project.findMany({ where: { workspaceId: ws, name: { contains: q } }, take: 10 }),
        db.task.findMany({ where: { workspaceId: ws, title: { contains: q } }, take: 15 }),
        finance ? db.invoice.findMany({ where: { workspaceId: ws, OR: [{ number: { contains: q } }, { client: { name: { contains: q } } }] }, include: { client: { select: { name: true } } }, take: 10 }) : Promise.resolve([]),
        db.ticket.findMany({ where: { workspaceId: ws, subject: { contains: q } }, take: 10 }),
        db.note.findMany({ where: { workspaceId: ws, OR: [{ title: { contains: q } }, { content: { contains: q } }] }, take: 10 }),
      ])
    : [[], [], [], [], [], []];
  const sections: [string, { id: string; href: string; label: string; right?: React.ReactNode }[]][] = [
    ["Clients", clients.map((c) => ({ id: c.id, href: `/app/clients/${c.id}`, label: c.name, right: <StatusBadge status={c.status} /> }))],
    ["Projects", projects.map((p) => ({ id: p.id, href: `/app/projects/${p.id}`, label: p.name, right: <StatusBadge status={p.status} /> }))],
    ["Tasks", tasks.map((t) => ({ id: t.id, href: `/app/tasks/${t.id}`, label: t.title, right: <StatusBadge status={t.status} /> }))],
    ["Invoices & quotes", invoices.map((i) => ({ id: i.id, href: `/app/invoices/${i.id}`, label: `${i.number} · ${i.client.name}`, right: money(i.total, i.currency) }))],
    ["Tickets", tickets.map((t) => ({ id: t.id, href: `/app/tickets/${t.id}`, label: `#${t.number} ${t.subject}`, right: <StatusBadge status={t.status} /> }))],
    ["Docs", notes.map((n) => ({ id: n.id, href: `/app/notes/${n.id}`, label: n.title }))],
  ];
  const total = sections.reduce((a, [, l]) => a + l.length, 0);
  return (
    <div>
      <PageHeader title="Search" subtitle={q ? `${total} result${total === 1 ? "" : "s"} for “${q}”` : "Type in the search box at the top."} />
      <form className="mb-6">
        <input name="q" defaultValue={q} autoFocus placeholder="Search…" className="input max-w-lg" />
      </form>
      <div className="grid gap-4 lg:grid-cols-2">
        {sections
          .filter(([, l]) => l.length)
          .map(([title, list]) => (
            <Card key={title} title={title} pad={false}>
              <ul className="divide-y divide-slate-100 dark:divide-slate-800">
                {list.map((r) => (
                  <li key={r.id} className="flex items-center justify-between gap-2 px-4 py-2 text-sm">
                    <Link href={r.href} className="truncate hover:underline">
                      {r.label}
                    </Link>
                    {r.right}
                  </li>
                ))}
              </ul>
            </Card>
          ))}
      </div>
    </div>
  );
}
