import { Shell } from "@/components/shell";
import { requireClient } from "@/lib/auth";
import { db } from "@/lib/db";
import type { NavGroup } from "@/components/sidebar";

export const dynamic = "force-dynamic";

export default async function PortalLayout({ children }: { children: React.ReactNode }) {
  const s = await requireClient();
  const [openTickets, unpaid] = await Promise.all([
    db.ticket.count({ where: { workspaceId: s.workspaceId, clientId: s.clientId, status: { not: "CLOSED" } } }),
    db.invoice.count({ where: { workspaceId: s.workspaceId, clientId: s.clientId, type: "INVOICE", status: { in: ["SENT", "PARTIAL"] } } }),
  ]);
  const groups: NavGroup[] = [
    {
      items: [
        { href: "/portal", label: "Dashboard", icon: "home", exact: true },
        { href: "/portal/projects", label: "My projects", icon: "projects" },
        { href: "/portal/invoices", label: "Invoices & quotes", icon: "invoices", badge: unpaid },
        { href: "/portal/tickets", label: "Support tickets", icon: "tickets", badge: openTickets },
        { href: "/portal/messages", label: "Messages", icon: "messages" },
        { href: "/portal/files", label: "Files", icon: "files" },
        { href: "/portal/docs", label: "Documents", icon: "notes" },
        { href: "/portal/services", label: "Order a service", icon: "services" },
      ],
    },
  ];
  const ws = s.workspace;
  return (
    <Shell session={s} groups={groups} brandName={ws.name} brandColor={ws.brandColor} logoUrl={ws.logoUrl} profileHref="/portal/profile">
      {children}
    </Shell>
  );
}
