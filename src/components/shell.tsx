import Link from "next/link";
import type { ReactNode } from "react";
import { Bell, Eye, Layers, LogOut, Search, UserRound } from "lucide-react";
import { Sidebar, type NavGroup } from "./sidebar";
import { ThemeToggle } from "./theme-toggle";
import { Avatar } from "./ui";
import { ActionButton } from "./forms";
import { logoutAction, stopImpersonationAction } from "@/actions/auth";
import { markNotificationsReadAction } from "@/actions/workspace";
import { db } from "@/lib/db";
import { timeAgo } from "@/lib/format";
import type { SessionData } from "@/lib/auth";

export async function Shell({
  session,
  groups,
  brandName,
  brandColor,
  logoUrl,
  searchAction,
  profileHref,
  topExtra,
  children,
}: {
  session: SessionData;
  groups: NavGroup[];
  brandName: string;
  brandColor?: string;
  logoUrl?: string | null;
  searchAction?: string;
  profileHref: string;
  topExtra?: ReactNode;
  children: ReactNode;
}) {
  const user = session.user;
  const [notes, unread] = await Promise.all([
    db.notification.findMany({ where: { userId: user.id }, orderBy: { createdAt: "desc" }, take: 12 }),
    db.notification.count({ where: { userId: user.id, readAt: null } }),
  ]);
  const brand = (
    <Link href={groups[0]?.items[0]?.href ?? "/"} className="flex min-w-0 items-center gap-2 font-semibold text-white">
      {logoUrl ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={logoUrl} alt="" className="h-7 w-7 rounded object-contain" />
      ) : (
        <span className="flex h-7 w-7 items-center justify-center rounded-lg" style={{ background: brandColor ?? "#4f46e5" }}>
          <Layers size={16} />
        </span>
      )}
      <span className="truncate">{brandName}</span>
    </Link>
  );
  return (
    <div className="min-h-screen">
      <Sidebar
        brand={brand}
        groups={groups}
        footer={
          <div className="flex items-center gap-2 text-sm">
            <Avatar name={user.name} color={user.avatarColor} size={30} />
            <div className="min-w-0 flex-1">
              <p className="truncate font-medium text-slate-100">{user.name}</p>
              <p className="truncate text-xs text-slate-400">{user.kind === "STAFF" ? (user.role ?? "").toLowerCase() : user.kind === "CLIENT" ? user.client?.name : "platform admin"}</p>
            </div>
          </div>
        }
      />
      <div className="print-full lg:pl-60">
        {session.impersonator && (
          <div className="no-print flex flex-wrap items-center justify-center gap-3 bg-amber-400 px-4 py-1.5 text-sm text-amber-950">
            <Eye size={15} />
            <span>
              You ({session.impersonator.name}) are viewing as <b>{user.name}</b>.
            </span>
            <form action={stopImpersonationAction}>
              <button className="rounded bg-amber-950/90 px-2 py-0.5 text-xs font-medium text-white">Return to my account</button>
            </form>
          </div>
        )}
        <header className="no-print sticky top-0 z-20 flex h-14 items-center gap-3 border-b border-slate-200 bg-white/85 px-4 pl-12 backdrop-blur lg:pl-6 dark:border-slate-800 dark:bg-slate-950/85">
          {searchAction ? (
            <form action={searchAction} className="relative hidden max-w-sm flex-1 sm:block">
              <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input name="q" placeholder="Search clients, projects, tasks, invoices…" className="input !rounded-full !py-1.5 pl-9" />
            </form>
          ) : (
            <div className="flex-1" />
          )}
          <div className="ml-auto flex items-center gap-1.5">
            {topExtra}
            <ThemeToggle />
            <details className="relative">
              <summary className="btn btn-ghost btn-sm relative list-none [&::-webkit-details-marker]:hidden" aria-label="Notifications">
                <Bell size={17} />
                {unread > 0 && <span className="absolute right-0.5 top-0.5 min-w-4 rounded-full bg-rose-500 px-1 text-center text-[10px] font-semibold leading-4 text-white">{unread > 9 ? "9+" : unread}</span>}
              </summary>
              <div className="card absolute right-0 z-30 mt-2 w-80 overflow-hidden p-0 shadow-xl">
                <div className="flex items-center justify-between border-b border-slate-100 px-3 py-2 dark:border-slate-800">
                  <span className="text-sm font-semibold">Notifications</span>
                  {unread > 0 && (
                    <ActionButton action={markNotificationsReadAction} variant="ghost">
                      Mark all read
                    </ActionButton>
                  )}
                </div>
                <ul className="max-h-96 overflow-y-auto">
                  {notes.length === 0 && <li className="px-3 py-6 text-center text-sm text-slate-500">You&apos;re all caught up.</li>}
                  {notes.map((n) => (
                    <li key={n.id} className={n.readAt ? "" : "bg-brand-50/60 dark:bg-brand-600/10"}>
                      <Link href={n.link ?? "#"} className="block border-b border-slate-100 px-3 py-2 hover:bg-slate-50 dark:border-slate-800 dark:hover:bg-slate-800/50">
                        <p className="text-sm font-medium">{n.title}</p>
                        {n.body && <p className="line-clamp-2 text-xs text-slate-500">{n.body}</p>}
                        <p className="mt-0.5 text-[11px] text-slate-400">{timeAgo(n.createdAt)}</p>
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            </details>
            <details className="relative">
              <summary className="flex cursor-pointer list-none items-center rounded-full [&::-webkit-details-marker]:hidden">
                <Avatar name={user.name} color={user.avatarColor} size={30} />
              </summary>
              <div className="card absolute right-0 z-30 mt-2 w-56 p-1 shadow-xl">
                <div className="px-3 py-2">
                  <p className="truncate text-sm font-medium">{user.name}</p>
                  <p className="truncate text-xs text-slate-500">{user.email}</p>
                </div>
                <Link href={profileHref} className="flex items-center gap-2 rounded-md px-3 py-2 text-sm hover:bg-slate-100 dark:hover:bg-slate-800">
                  <UserRound size={15} /> Profile & password
                </Link>
                <form action={logoutAction}>
                  <button className="flex w-full items-center gap-2 rounded-md px-3 py-2 text-left text-sm text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40">
                    <LogOut size={15} /> Sign out
                  </button>
                </form>
              </div>
            </details>
          </div>
        </header>
        <main className="mx-auto max-w-[1400px] p-4 sm:p-6">{children}</main>
      </div>
    </div>
  );
}
