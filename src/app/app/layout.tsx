import { Shell } from "@/components/shell";
import { RunningTimer } from "@/components/timer";
import { can, requireStaff } from "@/lib/auth";
import { db } from "@/lib/db";
import { stopTimerAction } from "@/actions/work";
import type { NavGroup } from "@/components/sidebar";
import { fmtDate } from "@/lib/format";

export const dynamic = "force-dynamic";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const s = await requireStaff();
  const role = s.user.role;
  const [openTickets, running, myOpenTasks] = await Promise.all([
    db.ticket.count({ where: { workspaceId: s.workspaceId, status: "OPEN" } }),
    db.timeEntry.findFirst({ where: { userId: s.user.id, endedAt: null }, include: { task: { select: { title: true } }, project: { select: { name: true } } } }),
    db.task.count({ where: { workspaceId: s.workspaceId, assigneeId: s.user.id, status: { not: "DONE" } } }),
  ]);
  const finance = can(role, "finance");
  const groups: NavGroup[] = [
    {
      items: [
        { href: "/app", label: "Dashboard", icon: "home", exact: true },
        { href: "/app/tasks", label: "Tasks", icon: "tasks", badge: myOpenTasks },
        { href: "/app/calendar", label: "Calendar", icon: "calendar" },
      ],
    },
    {
      title: "Work",
      items: [
        { href: "/app/projects", label: "Projects", icon: "projects" },
        { href: "/app/clients", label: "Clients", icon: "clients" },
        { href: "/app/time", label: "Time tracking", icon: "time" },
        { href: "/app/notes", label: "Docs & notes", icon: "notes" },
        { href: "/app/files", label: "Files", icon: "files" },
      ],
    },
    {
      title: "Inbox",
      items: [
        { href: "/app/messages", label: "Messages", icon: "messages" },
        { href: "/app/tickets", label: "Tickets", icon: "tickets", badge: openTickets },
      ],
    },
    ...(finance
      ? [
          {
            title: "Money",
            items: [
              { href: "/app/invoices", label: "Invoices & quotes", icon: "invoices" as const },
              { href: "/app/subscriptions", label: "Retainers", icon: "subscriptions" as const },
              { href: "/app/expenses", label: "Expenses", icon: "expenses" as const },
              { href: "/app/reports", label: "Reports", icon: "reports" as const },
            ],
          },
        ]
      : []),
    {
      title: "Sales",
      items: [
        ...(can(role, "leads") ? [{ href: "/app/leads", label: "Leads pipeline", icon: "leads" as const }] : []),
        { href: "/app/services", label: "Services", icon: "services" as const },
      ],
    },
    {
      title: "Workspace",
      items: [
        { href: "/app/team", label: "Team", icon: "team" },
        { href: "/app/activity", label: "Activity log", icon: "activity" },
        ...(can(role, "settings") ? [{ href: "/app/settings", label: "Settings", icon: "settings" as const }] : []),
      ],
    },
  ];
  const ws = s.workspace;
  return (
    <Shell
      session={s}
      groups={groups}
      brandName={ws.name}
      brandColor={ws.brandColor}
      logoUrl={ws.logoUrl}
      searchAction="/app/search"
      profileHref="/app/profile"
      topExtra={running ? <RunningTimer startedAt={running.startedAt.toISOString()} label={running.task?.title ?? running.project?.name ?? running.description ?? "Timer"} stop={stopTimerAction} /> : null}
    >
      {ws.status === "TRIAL" && ws.trialEndsAt && (
        <div className="mb-4 rounded-lg border border-amber-200 bg-amber-50 px-4 py-2 text-sm text-amber-800 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-300">
          Trial workspace{ws.trialEndsAt ? ` · ends ${fmtDate(ws.trialEndsAt)}` : ""}. Contact the provider to activate your plan.
        </div>
      )}
      {children}
    </Shell>
  );
}
