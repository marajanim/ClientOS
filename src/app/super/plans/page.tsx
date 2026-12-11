import { db } from "@/lib/db";
import { requireSuper } from "@/lib/auth";
import { money, num } from "@/lib/format";
import { Badge, EmptyState, Field, PageHeader } from "@/components/ui";
import { ActionButton, ActionForm, Modal, SubmitButton } from "@/components/forms";
import { deletePlanAction, savePlanAction } from "@/actions/super";

export const metadata = { title: "Plans" };

type Plan = { id: string; name: string; description: string | null; priceMonthly: number; currency: string; maxUsers: number; maxClients: number; maxProjects: number; maxStorageMb: number; sortOrder: number; isActive: boolean };

function PlanForm({ plan }: { plan?: Plan }) {
  return (
    <ActionForm action={savePlanAction} resetOnSuccess={!plan} className="grid gap-3 sm:grid-cols-2">
      {plan && <input type="hidden" name="id" value={plan.id} />}
      <Field label="Plan name *">
        <input name="name" required defaultValue={plan?.name} className="input" />
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Price / month">
          <input name="priceMonthly" type="number" step="0.01" min="0" defaultValue={plan?.priceMonthly ?? 0} className="input" />
        </Field>
        <Field label="Currency">
          <input name="currency" defaultValue={plan?.currency ?? "BDT"} className="input" />
        </Field>
      </div>
      <Field label="Description" className="sm:col-span-2">
        <input name="description" defaultValue={plan?.description ?? ""} className="input" />
      </Field>
      <Field label="Max team users">
        <input name="maxUsers" type="number" min="1" defaultValue={plan?.maxUsers ?? 5} className="input" />
      </Field>
      <Field label="Max clients">
        <input name="maxClients" type="number" min="1" defaultValue={plan?.maxClients ?? 50} className="input" />
      </Field>
      <Field label="Max active projects">
        <input name="maxProjects" type="number" min="1" defaultValue={plan?.maxProjects ?? 50} className="input" />
      </Field>
      <Field label="Storage (MB)">
        <input name="maxStorageMb" type="number" min="1" defaultValue={plan?.maxStorageMb ?? 1024} className="input" />
      </Field>
      <Field label="Sort order">
        <input name="sortOrder" type="number" defaultValue={plan?.sortOrder ?? 0} className="input" />
      </Field>
      <label className="flex items-center gap-2 self-end text-sm">
        <input type="checkbox" name="isActive" value="true" defaultChecked={plan?.isActive ?? true} /> Available
      </label>
      <div className="sm:col-span-2">
        <SubmitButton>Save plan</SubmitButton>
      </div>
    </ActionForm>
  );
}

export default async function Plans() {
  await requireSuper();
  const plans = await db.plan.findMany({ include: { _count: { select: { workspaces: true } } }, orderBy: { sortOrder: "asc" } });
  return (
    <div>
      <PageHeader
        title="Plans"
        subtitle="Limits apply to each workspace on the plan. You collect payment yourself (bKash, bank…) and set 'paid until' on the workspace."
        actions={
          <Modal trigger="New plan" title="New plan" wide>
            <PlanForm />
          </Modal>
        }
      />
      {plans.length === 0 ? (
        <EmptyState title="No plans yet." />
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {plans.map((p) => {
            const plain: Plan = { ...p, priceMonthly: num(p.priceMonthly) };
            return (
              <div key={p.id} className="card p-5">
                <div className="flex items-center justify-between">
                  <h3 className="text-lg font-semibold">{p.name}</h3>
                  {!p.isActive && <Badge tone="gray">hidden</Badge>}
                </div>
                <p className="mt-1 text-2xl font-bold">
                  {money(p.priceMonthly, p.currency)}
                  <span className="text-sm font-normal text-slate-500"> / month</span>
                </p>
                {p.description && <p className="mt-1 text-sm text-slate-500">{p.description}</p>}
                <ul className="mt-3 space-y-1 text-sm">
                  <li>{p.maxUsers} team users</li>
                  <li>{p.maxClients} clients</li>
                  <li>{p.maxProjects} active projects</li>
                  <li>{p.maxStorageMb >= 1024 ? `${(p.maxStorageMb / 1024).toFixed(0)} GB` : `${p.maxStorageMb} MB`} storage</li>
                </ul>
                <p className="mt-3 text-xs text-slate-500">{p._count.workspaces} workspace(s) on this plan</p>
                <div className="mt-3 flex gap-1">
                  <Modal trigger="Edit" title={`Edit ${p.name}`} triggerClass="btn btn-secondary btn-sm" wide>
                    <PlanForm plan={plain} />
                  </Modal>
                  <ActionButton action={deletePlanAction} fields={{ id: p.id }} variant="ghost" size="sm" confirm="Delete this plan? Workspaces on it keep working with no plan limits.">
                    Delete
                  </ActionButton>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
