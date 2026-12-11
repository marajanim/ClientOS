import { Field } from "@/components/ui";
import { ActionForm, SubmitButton } from "@/components/forms";
import { createWorkspaceAction, updateWorkspaceAction } from "@/actions/super";
import { toInputDate, nowMs } from "@/lib/format";

type Plan = { id: string; name: string };
type Ws = { id: string; name: string; status: string; planId: string | null; trialEndsAt: Date | null; paidUntil: Date | null; billingNote: string | null };

export function NewWorkspaceForm({ plans }: { plans: Plan[] }) {
  const trial = new Date(nowMs() + 14 * 86400000);
  return (
    <ActionForm action={createWorkspaceAction} resetOnSuccess className="grid gap-3 sm:grid-cols-2">
      <Field label="Business / workspace name *" className="sm:col-span-2">
        <input name="name" required className="input" placeholder="e.g. Pixel Studio BD" />
      </Field>
      <Field label="Owner name *">
        <input name="ownerName" required className="input" />
      </Field>
      <Field label="Owner email (login) *">
        <input name="ownerEmail" type="email" required className="input" />
      </Field>
      <Field label="Owner password *" hint="At least 8 characters. Send it to the buyer and ask them to change it.">
        <input name="password" type="text" minLength={8} required className="input" />
      </Field>
      <Field label="Currency">
        <input name="currency" defaultValue="BDT" className="input" />
      </Field>
      <Field label="Plan">
        <select name="planId" className="input">
          <option value="">— none —</option>
          {plans.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </select>
      </Field>
      <Field label="Status">
        <select name="status" defaultValue="TRIAL" className="input">
          <option value="TRIAL">Trial</option>
          <option value="ACTIVE">Active</option>
          <option value="SUSPENDED">Suspended</option>
        </select>
      </Field>
      <Field label="Trial ends">
        <input name="trialEndsAt" type="date" defaultValue={toInputDate(trial)} className="input" />
      </Field>
      <Field label="Paid until">
        <input name="paidUntil" type="date" className="input" />
      </Field>
      <div className="sm:col-span-2">
        <SubmitButton>Create workspace</SubmitButton>
      </div>
    </ActionForm>
  );
}

export function EditWorkspaceForm({ ws, plans }: { ws: Ws; plans: Plan[] }) {
  return (
    <ActionForm action={updateWorkspaceAction} showSuccess className="grid gap-3 sm:grid-cols-2">
      <input type="hidden" name="id" value={ws.id} />
      <Field label="Name *" className="sm:col-span-2">
        <input name="name" required defaultValue={ws.name} className="input" />
      </Field>
      <Field label="Status" hint="Suspended workspaces can't sign in.">
        <select name="status" defaultValue={ws.status} className="input">
          <option value="TRIAL">Trial</option>
          <option value="ACTIVE">Active</option>
          <option value="SUSPENDED">Suspended</option>
        </select>
      </Field>
      <Field label="Plan">
        <select name="planId" defaultValue={ws.planId ?? ""} className="input">
          <option value="">— none —</option>
          {plans.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </select>
      </Field>
      <Field label="Trial ends">
        <input name="trialEndsAt" type="date" defaultValue={toInputDate(ws.trialEndsAt)} className="input" />
      </Field>
      <Field label="Paid until">
        <input name="paidUntil" type="date" defaultValue={toInputDate(ws.paidUntil)} className="input" />
      </Field>
      <Field label="Billing note (only you see this)" className="sm:col-span-2">
        <textarea name="billingNote" rows={3} defaultValue={ws.billingNote ?? ""} className="input" placeholder="e.g. Paid 3 months by bKash on 10 Dec" />
      </Field>
      <div className="sm:col-span-2">
        <SubmitButton>Save</SubmitButton>
      </div>
    </ActionForm>
  );
}
