import { Shell } from "@/components/shell";
import { requireSuper } from "@/lib/auth";
import type { NavGroup } from "@/components/sidebar";

export const dynamic = "force-dynamic";

export default async function SuperLayout({ children }: { children: React.ReactNode }) {
  const s = await requireSuper();
  const groups: NavGroup[] = [
    {
      items: [
        { href: "/super", label: "Overview", icon: "home", exact: true },
        { href: "/super/workspaces", label: "Workspaces", icon: "workspaces" },
        { href: "/super/plans", label: "Plans", icon: "plans" },
        { href: "/super/users", label: "All users", icon: "users" },
        { href: "/super/admins", label: "Super admins", icon: "team" },
      ],
    },
  ];
  return (
    <Shell session={s} groups={groups} brandName="ClientOS Admin" brandColor="#0f172a" profileHref="/super/profile">
      {children}
    </Shell>
  );
}
