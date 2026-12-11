import { ActionForm, SubmitButton } from "./forms";
import { Card, Field } from "./ui";
import { changePasswordAction, updateProfileAction } from "@/actions/auth";

export function ProfileForms({ user }: { user: { name: string; email: string; phone: string | null; title: string | null; avatarColor: string } }) {
  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <Card title="Your profile">
        <ActionForm action={updateProfileAction} showSuccess className="space-y-3">
          <Field label="Email (login)">
            <input value={user.email} disabled className="input opacity-70" />
          </Field>
          <Field label="Name">
            <input name="name" required defaultValue={user.name} className="input" />
          </Field>
          <Field label="Phone">
            <input name="phone" defaultValue={user.phone ?? ""} className="input" />
          </Field>
          <Field label="Job title">
            <input name="title" defaultValue={user.title ?? ""} className="input" />
          </Field>
          <Field label="Avatar colour">
            <input name="avatarColor" type="color" defaultValue={user.avatarColor} className="input h-[38px] !w-24 !p-1" />
          </Field>
          <SubmitButton>Save profile</SubmitButton>
        </ActionForm>
      </Card>
      <Card title="Change password">
        <ActionForm action={changePasswordAction} showSuccess resetOnSuccess className="space-y-3">
          <Field label="Current password">
            <input name="current" type="password" required autoComplete="current-password" className="input" />
          </Field>
          <Field label="New password" hint="At least 8 characters. Other devices get signed out.">
            <input name="password" type="password" minLength={8} required autoComplete="new-password" className="input" />
          </Field>
          <SubmitButton>Change password</SubmitButton>
        </ActionForm>
      </Card>
    </div>
  );
}
