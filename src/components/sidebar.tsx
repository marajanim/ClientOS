"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import clsx from "clsx";
import * as Icons from "lucide-react";

export type NavItem = { href: string; label: string; icon: keyof typeof ICONS; badge?: number; exact?: boolean };
export type NavGroup = { title?: string; items: NavItem[] };

const ICONS = {
  home: Icons.LayoutDashboard,
  tasks: Icons.SquareCheckBig,
  projects: Icons.FolderKanban,
  clients: Icons.Users,
  leads: Icons.Target,
  services: Icons.Package,
  invoices: Icons.Receipt,
  quotes: Icons.FileText,
  subscriptions: Icons.Repeat,
  expenses: Icons.Wallet,
  reports: Icons.ChartColumn,
  time: Icons.Timer,
  tickets: Icons.LifeBuoy,
  messages: Icons.MessagesSquare,
  files: Icons.Paperclip,
  notes: Icons.NotebookPen,
  calendar: Icons.CalendarDays,
  team: Icons.UserCog,
  settings: Icons.Settings,
  workspaces: Icons.Building2,
  plans: Icons.BadgeDollarSign,
  users: Icons.Contact,
  activity: Icons.Activity,
};

export function Sidebar({ brand, groups, footer }: { brand: React.ReactNode; groups: NavGroup[]; footer?: React.ReactNode }) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const nav = (
    <nav className="flex flex-1 flex-col gap-5 overflow-y-auto px-3 py-4">
      {groups.map((g, gi) => (
        <div key={gi}>
          {g.title && <p className="mb-1 px-2 text-[11px] font-semibold uppercase tracking-wider text-slate-500">{g.title}</p>}
          <ul className="space-y-0.5">
            {g.items.map((it) => {
              const Icon = ICONS[it.icon] ?? Icons.Circle;
              const active = it.exact ? pathname === it.href : pathname === it.href || pathname.startsWith(it.href + "/");
              return (
                <li key={it.href}>
                  <Link
                    href={it.href}
                    onClick={() => setOpen(false)}
                    className={clsx(
                      "flex items-center gap-2.5 rounded-lg px-2 py-1.5 text-sm transition",
                      active ? "bg-white/10 font-medium text-white" : "text-slate-400 hover:bg-white/5 hover:text-slate-100",
                    )}
                  >
                    <Icon size={16} />
                    <span className="flex-1">{it.label}</span>
                    {!!it.badge && <span className="rounded-full bg-brand-600 px-1.5 text-[10px] font-semibold text-white">{it.badge}</span>}
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </nav>
  );
  return (
    <>
      <button type="button" className="no-print btn btn-ghost btn-sm fixed left-2 top-2.5 z-40 lg:hidden" onClick={() => setOpen(!open)} aria-label="Menu">
        <Icons.Menu size={18} />
      </button>
      {open && <div className="fixed inset-0 z-30 bg-slate-900/50 lg:hidden" onClick={() => setOpen(false)} />}
      <aside
        className={clsx(
          "no-print fixed inset-y-0 left-0 z-40 flex w-60 flex-col bg-slate-900 transition-transform dark:bg-slate-950 dark:ring-1 dark:ring-slate-800 lg:translate-x-0",
          open ? "translate-x-0" : "-translate-x-full",
        )}
      >
        <div className="flex h-14 items-center gap-2 border-b border-white/10 px-4">{brand}</div>
        {nav}
        {footer && <div className="border-t border-white/10 p-3">{footer}</div>}
      </aside>
    </>
  );
}
