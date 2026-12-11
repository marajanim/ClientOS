import { requireClient } from "@/lib/auth";
import { PageHeader } from "@/components/ui";
import { ProfileForms } from "@/components/profile-forms";

export const metadata = { title: "Profile" };

export default async function PortalProfile() {
  const s = await requireClient();
  return (
    <div>
      <PageHeader title="Profile & password" />
      <ProfileForms user={s.user} />
    </div>
  );
}
