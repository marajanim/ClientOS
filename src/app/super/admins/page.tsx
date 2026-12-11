import { db } from "@/lib/db";
import { requireSuper } from "@/lib/auth";
import { fmtDateTime } from "@/lib/format";
import { Card, Field, PageHeader } from "@/components/ui";
import { ActionForm, SubmitButton } from "@/components/forms";
import { createSuperAdminAction } from "@/actions/super";

export const metadata = { title: "Super admins" };

export default async function Admins() {
  await requireSuper();
  const admins = await db.user.findMany({ where: { kind: "SUPER_ADMIN" }, orderBy: { createdAt: "asc" } });
  return (
    <div>
      <PageHeader title="Super admins" subtitle="People who can manage every workspace on this platform." />
      <div className="grid gap-6 lg:grid-cols-3">
        <Card title="Super admins" className="lg:col-span-2" pad={false}>
          <table className="table">
            <thead>
              <tr>
                <th>Name</th>
                <th>Email</th>
                <th>Last login</th>
              </tr>
            </thead>
            <tbody>
              {admins.map((a) => (
                <tr key={a.id}>
                  <td className="font-medium">{a.name}</td>
                  <td>{a.email}</td>
                  <td>{a.lastLoginAt ? fmtDateTime(a.lastLoginAt) : "never"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
        <Card title="Add a super admin">
          <ActionForm action={createSuperAdminAction} resetOnSuccess showSuccess className="space-y-3">
            <Field label="Name">
              <input name="name" required className="input" />
            </Field>
            <Field label="Email">
              <input name="email" type="email" required className="input" />
            </Field>
            <Field label="Password">
              <input name="password" type="password" minLength={8} required className="input" />
            </Field>
            <SubmitButton>Add</SubmitButton>
          </ActionForm>
        </Card>
      </div>
    </div>
  );
}
