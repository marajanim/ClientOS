/* Server-safe form bodies shared by many pages. Each renders an ActionForm (client) with plain inputs. */
import { ActionForm, SubmitButton } from "./forms";
import { Field } from "./ui";
import { toInputDate, num } from "@/lib/format";
import type { Opt } from "@/lib/queries";
import { saveClientAction, saveLeadAction, saveServiceAction } from "@/actions/crm";
import {
  addTimeEntryAction,
  saveMilestoneAction,
  saveNoteAction,
  saveProjectAction,
  saveTaskAction,
  uploadFilesAction,
} from "@/actions/work";
import { recordPaymentAction, saveExpenseAction, saveSubscriptionAction } from "@/actions/billing";
import { createTicketStaffAction, sendMessageStaffAction } from "@/actions/support";

const PRIORITIES = ["LOW", "NORMAL", "HIGH", "URGENT"];

function Select({ name, options, value, empty }: { name: string; options: { value: string; label: string }[]; value?: string | null; empty?: string }) {
  return (
    <select name={name} defaultValue={value ?? ""} className="input">
      {empty !== undefined && <option value="">{empty}</option>}
      {options.map((o) => (
        <option key={o.value} value={o.value}>
          {o.label}
        </option>
      ))}
    </select>
  );
}
const opts = (list: Opt[]) => list.map((o) => ({ value: o.id, label: o.name }));
const enumOpts = (list: string[]) => list.map((v) => ({ value: v, label: v.charAt(0) + v.slice(1).toLowerCase().replace(/_/g, " ") }));

// ------------------------------------------------------------------ clients
type ClientLike = { id: string; name: string; contactName: string | null; email: string | null; phone: string | null; website: string | null; address: string | null; status: string; tags: string | null; notes: string | null; accountManagerId: string | null };
export function ClientForm({ client, staff }: { client?: ClientLike; staff: Opt[] }) {
  return (
    <ActionForm action={saveClientAction} className="grid gap-3 sm:grid-cols-2">
      {client && <input type="hidden" name="id" value={client.id} />}
      <Field label="Company / client name *" className="sm:col-span-2">
        <input name="name" required defaultValue={client?.name} className="input" />
      </Field>
      <Field label="Contact person">
        <input name="contactName" defaultValue={client?.contactName ?? ""} className="input" />
      </Field>
      <Field label="Email">
        <input name="email" type="email" defaultValue={client?.email ?? ""} className="input" />
      </Field>
      <Field label="Phone">
        <input name="phone" defaultValue={client?.phone ?? ""} className="input" />
      </Field>
      <Field label="Website">
        <input name="website" defaultValue={client?.website ?? ""} className="input" />
      </Field>
      <Field label="Status">
        <Select name="status" value={client?.status ?? "ACTIVE"} options={enumOpts(["LEAD", "ACTIVE", "VIP", "INACTIVE", "CHURNED"])} />
      </Field>
      <Field label="Account manager">
        <Select name="accountManagerId" value={client?.accountManagerId} options={opts(staff)} empty="— none —" />
      </Field>
      <Field label="Address" className="sm:col-span-2">
        <input name="address" defaultValue={client?.address ?? ""} className="input" />
      </Field>
      <Field label="Tags" hint="Comma separated, e.g. ecommerce, retainer" className="sm:col-span-2">
        <input name="tags" defaultValue={client?.tags ?? ""} className="input" />
      </Field>
      <Field label="Private notes" className="sm:col-span-2">
        <textarea name="notes" rows={3} defaultValue={client?.notes ?? ""} className="input" />
      </Field>
      <div className="sm:col-span-2">
        <SubmitButton>{client ? "Save client" : "Create client"}</SubmitButton>
      </div>
    </ActionForm>
  );
}

// ------------------------------------------------------------------ leads
type LeadLike = { id: string; name: string; company: string | null; email: string | null; phone: string | null; source: string | null; status: string; value: unknown; ownerId: string | null; notes: string | null; nextFollowUp: Date | null };
export function LeadForm({ lead, staff, status }: { lead?: LeadLike; staff: Opt[]; status?: string }) {
  return (
    <ActionForm action={saveLeadAction} className="grid gap-3 sm:grid-cols-2">
      {lead && <input type="hidden" name="id" value={lead.id} />}
      <Field label="Name *">
        <input name="name" required defaultValue={lead?.name} className="input" />
      </Field>
      <Field label="Company">
        <input name="company" defaultValue={lead?.company ?? ""} className="input" />
      </Field>
      <Field label="Email">
        <input name="email" type="email" defaultValue={lead?.email ?? ""} className="input" />
      </Field>
      <Field label="Phone">
        <input name="phone" defaultValue={lead?.phone ?? ""} className="input" />
      </Field>
      <Field label="Source" hint="Facebook, referral, Fiverr…">
        <input name="source" defaultValue={lead?.source ?? ""} className="input" />
      </Field>
      <Field label="Deal value">
        <input name="value" type="number" step="0.01" min="0" defaultValue={lead ? num(lead.value) : ""} className="input" />
      </Field>
      <Field label="Stage">
        <Select name="status" value={lead?.status ?? status ?? "NEW"} options={enumOpts(["NEW", "CONTACTED", "QUALIFIED", "PROPOSAL", "WON", "LOST"])} />
      </Field>
      <Field label="Owner">
        <Select name="ownerId" value={lead?.ownerId} options={opts(staff)} empty="— none —" />
      </Field>
      <Field label="Next follow-up">
        <input name="nextFollowUp" type="date" defaultValue={toInputDate(lead?.nextFollowUp)} className="input" />
      </Field>
      <Field label="Notes" className="sm:col-span-2">
        <textarea name="notes" rows={3} defaultValue={lead?.notes ?? ""} className="input" />
      </Field>
      <div className="sm:col-span-2">
        <SubmitButton>{lead ? "Save lead" : "Add lead"}</SubmitButton>
      </div>
    </ActionForm>
  );
}

// ------------------------------------------------------------------ services
type ServiceLike = { id: string; name: string; category: string | null; description: string | null; pricingType: string; price: unknown; deliveryDays: number | null; isActive: boolean; showInPortal: boolean };
export function ServiceForm({ service }: { service?: ServiceLike }) {
  return (
    <ActionForm action={saveServiceAction} className="grid gap-3 sm:grid-cols-2">
      {service && <input type="hidden" name="id" value={service.id} />}
      <Field label="Service name *" className="sm:col-span-2">
        <input name="name" required defaultValue={service?.name} className="input" />
      </Field>
      <Field label="Category">
        <input name="category" defaultValue={service?.category ?? ""} className="input" />
      </Field>
      <Field label="Pricing">
        <Select name="pricingType" value={service?.pricingType ?? "FIXED"} options={[{ value: "FIXED", label: "Fixed price" }, { value: "HOURLY", label: "Per hour" }, { value: "MONTHLY", label: "Per month" }, { value: "QUOTE", label: "Custom quote" }]} />
      </Field>
      <Field label="Price">
        <input name="price" type="number" step="0.01" min="0" defaultValue={service ? num(service.price) : ""} className="input" />
      </Field>
      <Field label="Delivery (days)">
        <input name="deliveryDays" type="number" min="0" defaultValue={service?.deliveryDays ?? ""} className="input" />
      </Field>
      <Field label="Description" className="sm:col-span-2">
        <textarea name="description" rows={3} defaultValue={service?.description ?? ""} className="input" />
      </Field>
      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" name="isActive" defaultChecked={service?.isActive ?? true} /> Active
      </label>
      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" name="showInPortal" defaultChecked={service?.showInPortal ?? true} /> Clients can order it from the portal
      </label>
      <div className="sm:col-span-2">
        <SubmitButton>{service ? "Save service" : "Add service"}</SubmitButton>
      </div>
    </ActionForm>
  );
}

// ------------------------------------------------------------------ projects
type ProjectLike = { id: string; name: string; description: string | null; clientId: string | null; serviceId: string | null; ownerId: string | null; status: string; priority: string; startDate: Date | null; dueDate: Date | null; budget: unknown; billingType: string; hourlyRate: unknown; tags: string | null; color: string; members?: { userId: string }[] };
export function ProjectForm({ project, clients, staff, services, clientId }: { project?: ProjectLike; clients: Opt[]; staff: Opt[]; services: Opt[]; clientId?: string }) {
  const memberIds = new Set(project?.members?.map((m) => m.userId) ?? []);
  return (
    <ActionForm action={saveProjectAction} className="grid gap-3 sm:grid-cols-2">
      {project && <input type="hidden" name="id" value={project.id} />}
      <input type="hidden" name="membersSubmitted" value="1" />
      <Field label="Project name *" className="sm:col-span-2">
        <input name="name" required defaultValue={project?.name} className="input" />
      </Field>
      <Field label="Client">
        <Select name="clientId" value={project?.clientId ?? clientId} options={opts(clients)} empty="— internal project —" />
      </Field>
      <Field label="Service">
        <Select name="serviceId" value={project?.serviceId} options={opts(services)} empty="— none —" />
      </Field>
      <Field label="Project lead">
        <Select name="ownerId" value={project?.ownerId} options={opts(staff)} empty="— none —" />
      </Field>
      <Field label="Status">
        <Select name="status" value={project?.status ?? "NOT_STARTED"} options={enumOpts(["NOT_STARTED", "IN_PROGRESS", "WAITING_CLIENT", "DELIVERED", "IN_REVISION", "COMPLETED", "CANCELLED"])} />
      </Field>
      <Field label="Priority">
        <Select name="priority" value={project?.priority ?? "NORMAL"} options={enumOpts(PRIORITIES)} />
      </Field>
      <Field label="Colour">
        <input name="color" type="color" defaultValue={project?.color ?? "#6366f1"} className="input h-[38px] !p-1" />
      </Field>
      <Field label="Start date">
        <input name="startDate" type="date" defaultValue={toInputDate(project?.startDate)} className="input" />
      </Field>
      <Field label="Due date">
        <input name="dueDate" type="date" defaultValue={toInputDate(project?.dueDate)} className="input" />
      </Field>
      <Field label="Billing">
        <Select name="billingType" value={project?.billingType ?? "FIXED"} options={[{ value: "FIXED", label: "Fixed budget" }, { value: "HOURLY", label: "Hourly" }, { value: "NONE", label: "Not billed" }]} />
      </Field>
      <Field label="Budget">
        <input name="budget" type="number" step="0.01" min="0" defaultValue={project ? num(project.budget) : ""} className="input" />
      </Field>
      <Field label="Hourly rate (if hourly)">
        <input name="hourlyRate" type="number" step="0.01" min="0" defaultValue={project?.hourlyRate != null ? num(project.hourlyRate) : ""} className="input" />
      </Field>
      <Field label="Tags">
        <input name="tags" defaultValue={project?.tags ?? ""} className="input" />
      </Field>
      <Field label="Description" className="sm:col-span-2">
        <textarea name="description" rows={3} defaultValue={project?.description ?? ""} className="input" />
      </Field>
      <fieldset className="sm:col-span-2">
        <legend className="label">Team members</legend>
        <div className="flex flex-wrap gap-x-4 gap-y-1">
          {staff.map((u) => (
            <label key={u.id} className="flex items-center gap-1.5 text-sm">
              <input type="checkbox" name="memberIds" value={u.id} defaultChecked={memberIds.has(u.id)} /> {u.name}
            </label>
          ))}
        </div>
      </fieldset>
      <div className="sm:col-span-2">
        <SubmitButton>{project ? "Save project" : "Create project"}</SubmitButton>
      </div>
    </ActionForm>
  );
}

// ------------------------------------------------------------------ tasks
type TaskLike = { id: string; title: string; description: string | null; projectId: string | null; assigneeId: string | null; status: string; priority: string; startDate: Date | null; dueDate: Date | null; estimateHours: unknown; visibleToClient: boolean };
export function TaskForm({ task, projects, staff, projectId, parentId, status, assigneeId }: { task?: TaskLike; projects: Opt[]; staff: Opt[]; projectId?: string | null; parentId?: string; status?: string; assigneeId?: string }) {
  return (
    <ActionForm action={saveTaskAction} className="grid gap-3 sm:grid-cols-2" resetOnSuccess={!task}>
      {task && <input type="hidden" name="id" value={task.id} />}
      {parentId && <input type="hidden" name="parentId" value={parentId} />}
      <Field label="Task *" className="sm:col-span-2">
        <input name="title" required defaultValue={task?.title} className="input" autoFocus />
      </Field>
      <Field label="Project">
        <Select name="projectId" value={task?.projectId ?? projectId} options={opts(projects)} empty="— no project —" />
      </Field>
      <Field label="Assignee">
        <Select name="assigneeId" value={task?.assigneeId ?? assigneeId} options={opts(staff)} empty="— unassigned —" />
      </Field>
      <Field label="Status">
        <Select name="status" value={task?.status ?? status ?? "TODO"} options={[{ value: "TODO", label: "To do" }, { value: "IN_PROGRESS", label: "In progress" }, { value: "REVIEW", label: "Review" }, { value: "DONE", label: "Done" }]} />
      </Field>
      <Field label="Priority">
        <Select name="priority" value={task?.priority ?? "NORMAL"} options={enumOpts(PRIORITIES)} />
      </Field>
      <Field label="Start date">
        <input name="startDate" type="date" defaultValue={toInputDate(task?.startDate)} className="input" />
      </Field>
      <Field label="Due date">
        <input name="dueDate" type="date" defaultValue={toInputDate(task?.dueDate)} className="input" />
      </Field>
      <Field label="Estimate (hours)">
        <input name="estimateHours" type="number" step="0.25" min="0" defaultValue={task?.estimateHours != null ? num(task.estimateHours) : ""} className="input" />
      </Field>
      <label className="mt-6 flex items-center gap-2 text-sm">
        <input type="checkbox" name="visibleToClient" defaultChecked={task?.visibleToClient ?? false} /> Show in client portal
      </label>
      <Field label="Description" className="sm:col-span-2">
        <textarea name="description" rows={4} defaultValue={task?.description ?? ""} className="input" />
      </Field>
      <div className="sm:col-span-2">
        <SubmitButton>{task ? "Save task" : "Add task"}</SubmitButton>
      </div>
    </ActionForm>
  );
}

// ------------------------------------------------------------------ milestones
type MilestoneLike = { id: string; title: string; description: string | null; dueDate: Date | null; amount: unknown };
export function MilestoneForm({ projectId, milestone }: { projectId: string; milestone?: MilestoneLike }) {
  return (
    <ActionForm action={saveMilestoneAction} className="grid gap-3 sm:grid-cols-2">
      <input type="hidden" name="projectId" value={projectId} />
      {milestone && <input type="hidden" name="id" value={milestone.id} />}
      <Field label="Milestone *" className="sm:col-span-2">
        <input name="title" required defaultValue={milestone?.title} className="input" />
      </Field>
      <Field label="Due date">
        <input name="dueDate" type="date" defaultValue={toInputDate(milestone?.dueDate)} className="input" />
      </Field>
      <Field label="Amount (optional)">
        <input name="amount" type="number" step="0.01" min="0" defaultValue={milestone?.amount != null ? num(milestone.amount) : ""} className="input" />
      </Field>
      <Field label="Description" className="sm:col-span-2">
        <textarea name="description" rows={2} defaultValue={milestone?.description ?? ""} className="input" />
      </Field>
      <div className="sm:col-span-2">
        <SubmitButton>Save milestone</SubmitButton>
      </div>
    </ActionForm>
  );
}

// ------------------------------------------------------------------ time
export function TimeEntryForm({ projects, tasks, projectId, taskId }: { projects: Opt[]; tasks?: Opt[]; projectId?: string; taskId?: string }) {
  return (
    <ActionForm action={addTimeEntryAction} className="grid gap-3 sm:grid-cols-2" resetOnSuccess>
      {taskId && <input type="hidden" name="taskId" value={taskId} />}
      {!taskId && tasks && (
        <Field label="Task" className="sm:col-span-2">
          <Select name="taskId" options={opts(tasks)} empty="— no task —" />
        </Field>
      )}
      {!taskId && (
        <Field label="Project" className="sm:col-span-2">
          <Select name="projectId" value={projectId} options={opts(projects)} empty="— no project —" />
        </Field>
      )}
      <Field label="Date">
        <input name="date" type="date" defaultValue={toInputDate(new Date())} className="input" />
      </Field>
      <div className="grid grid-cols-2 gap-2">
        <Field label="Hours">
          <input name="hours" type="number" min="0" step="1" defaultValue="1" className="input" />
        </Field>
        <Field label="Minutes">
          <input name="minutes" type="number" min="0" max="59" step="5" defaultValue="0" className="input" />
        </Field>
      </div>
      <Field label="What did you work on?" className="sm:col-span-2">
        <input name="description" className="input" />
      </Field>
      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" name="billable" defaultChecked /> Billable
      </label>
      <div className="sm:col-span-2">
        <SubmitButton>Log time</SubmitButton>
      </div>
    </ActionForm>
  );
}

// ------------------------------------------------------------------ notes / docs
type NoteLike = { id: string; title: string; content: string; projectId: string | null; clientId: string | null; pinned: boolean; visibleToClient: boolean };
export function NoteForm({ note, projects, clients, projectId, clientId }: { note?: NoteLike; projects: Opt[]; clients: Opt[]; projectId?: string; clientId?: string }) {
  return (
    <ActionForm action={saveNoteAction} className="grid gap-3 sm:grid-cols-2" showSuccess>
      {note && <input type="hidden" name="id" value={note.id} />}
      <Field label="Title *" className="sm:col-span-2">
        <input name="title" required defaultValue={note?.title} className="input" />
      </Field>
      <Field label="Project">
        <Select name="projectId" value={note?.projectId ?? projectId} options={opts(projects)} empty="— none —" />
      </Field>
      <Field label="Client">
        <Select name="clientId" value={note?.clientId ?? clientId} options={opts(clients)} empty="— none —" />
      </Field>
      <Field label="Content" hint="Plain text. Line breaks are kept. Use it for SOPs, logins checklists, meeting notes, specs." className="sm:col-span-2">
        <textarea name="content" rows={16} defaultValue={note?.content ?? ""} className="input font-mono text-[13px]" />
      </Field>
      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" name="pinned" defaultChecked={note?.pinned} /> Pin to top
      </label>
      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" name="visibleToClient" defaultChecked={note?.visibleToClient} /> Visible to the client in their portal
      </label>
      <div className="sm:col-span-2">
        <SubmitButton>Save doc</SubmitButton>
      </div>
    </ActionForm>
  );
}

// ------------------------------------------------------------------ files
export function UploadForm({ projectId, clientId, defaultVisible = false }: { projectId?: string; clientId?: string; defaultVisible?: boolean }) {
  return (
    <ActionForm action={uploadFilesAction} className="flex flex-wrap items-end gap-3" resetOnSuccess showSuccess>
      {projectId && <input type="hidden" name="projectId" value={projectId} />}
      {clientId && <input type="hidden" name="clientId" value={clientId} />}
      <input type="file" name="files" multiple className="input max-w-sm text-sm" />
      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" name="visibleToClient" defaultChecked={defaultVisible} /> Share with client
      </label>
      <SubmitButton size="sm">Upload</SubmitButton>
    </ActionForm>
  );
}

// ------------------------------------------------------------------ billing
export function PaymentForm({ invoiceId, balance }: { invoiceId: string; balance: number }) {
  return (
    <ActionForm action={recordPaymentAction} className="grid gap-3 sm:grid-cols-2">
      <input type="hidden" name="invoiceId" value={invoiceId} />
      <Field label="Amount *">
        <input name="amount" type="number" step="0.01" min="0.01" required defaultValue={balance > 0 ? balance.toFixed(2) : ""} className="input" />
      </Field>
      <Field label="Date">
        <input name="paidAt" type="date" defaultValue={toInputDate(new Date())} className="input" />
      </Field>
      <Field label="Method">
        <Select name="method" value="BANK" options={[{ value: "BANK", label: "Bank transfer" }, { value: "BKASH", label: "bKash" }, { value: "NAGAD", label: "Nagad" }, { value: "ROCKET", label: "Rocket" }, { value: "CASH", label: "Cash" }, { value: "CARD", label: "Card" }, { value: "PAYPAL", label: "PayPal" }, { value: "OTHER", label: "Other" }]} />
      </Field>
      <Field label="Reference / TrxID">
        <input name="reference" className="input" />
      </Field>
      <Field label="Note" className="sm:col-span-2">
        <input name="note" className="input" />
      </Field>
      <div className="sm:col-span-2">
        <SubmitButton>Record payment</SubmitButton>
      </div>
    </ActionForm>
  );
}

type SubLike = { id: string; clientId: string; serviceId: string | null; name: string; amount: unknown; interval: string; status: string; startDate: Date; nextBillingDate: Date; dueInDays: number; autoSend: boolean; notes: string | null };
export function SubscriptionForm({ sub, clients, services }: { sub?: SubLike; clients: Opt[]; services: Opt[] }) {
  return (
    <ActionForm action={saveSubscriptionAction} className="grid gap-3 sm:grid-cols-2">
      {sub && <input type="hidden" name="id" value={sub.id} />}
      <Field label="Name *" hint="e.g. Website maintenance retainer" className="sm:col-span-2">
        <input name="name" required defaultValue={sub?.name} className="input" />
      </Field>
      <Field label="Client *">
        <Select name="clientId" value={sub?.clientId} options={opts(clients)} empty="— choose —" />
      </Field>
      <Field label="Service">
        <Select name="serviceId" value={sub?.serviceId} options={opts(services)} empty="— none —" />
      </Field>
      <Field label="Amount per period *">
        <input name="amount" type="number" step="0.01" min="0" required defaultValue={sub ? num(sub.amount) : ""} className="input" />
      </Field>
      <Field label="Billing interval">
        <Select name="interval" value={sub?.interval ?? "MONTHLY"} options={enumOpts(["MONTHLY", "QUARTERLY", "YEARLY"])} />
      </Field>
      <Field label="Start date">
        <input name="startDate" type="date" defaultValue={toInputDate(sub?.startDate ?? new Date())} className="input" />
      </Field>
      <Field label="Next invoice date">
        <input name="nextBillingDate" type="date" defaultValue={toInputDate(sub?.nextBillingDate)} className="input" />
      </Field>
      <Field label="Invoice due in (days)">
        <input name="dueInDays" type="number" min="0" defaultValue={sub?.dueInDays ?? 7} className="input" />
      </Field>
      <Field label="Status">
        <Select name="status" value={sub?.status ?? "ACTIVE"} options={enumOpts(["ACTIVE", "PAUSED", "CANCELLED"])} />
      </Field>
      <label className="flex items-center gap-2 text-sm sm:col-span-2">
        <input type="checkbox" name="autoSend" defaultChecked={sub?.autoSend ?? false} /> Send the invoice to the client automatically when it is created
      </label>
      <Field label="Notes" className="sm:col-span-2">
        <textarea name="notes" rows={2} defaultValue={sub?.notes ?? ""} className="input" />
      </Field>
      <div className="sm:col-span-2">
        <SubmitButton>{sub ? "Save retainer" : "Create retainer"}</SubmitButton>
      </div>
    </ActionForm>
  );
}

type ExpenseLike = { id: string; date: Date; category: string; payee: string | null; amount: unknown; projectId: string | null; note: string | null };
export function ExpenseForm({ expense, projects }: { expense?: ExpenseLike; projects: Opt[] }) {
  return (
    <ActionForm action={saveExpenseAction} className="grid gap-3 sm:grid-cols-2">
      {expense && <input type="hidden" name="id" value={expense.id} />}
      <Field label="Date">
        <input name="date" type="date" defaultValue={toInputDate(expense?.date ?? new Date())} className="input" />
      </Field>
      <Field label="Amount *">
        <input name="amount" type="number" step="0.01" min="0" required defaultValue={expense ? num(expense.amount) : ""} className="input" />
      </Field>
      <Field label="Category *" hint="Software, Hosting, Ads, Salary, Freelancer…">
        <input name="category" required defaultValue={expense?.category} list="expense-cats" className="input" />
        <datalist id="expense-cats">
          {["Software", "Hosting & domains", "Advertising", "Salary", "Freelancer", "Office", "Internet", "Transport", "Other"].map((c) => (
            <option key={c} value={c} />
          ))}
        </datalist>
      </Field>
      <Field label="Paid to">
        <input name="payee" defaultValue={expense?.payee ?? ""} className="input" />
      </Field>
      <Field label="Project (optional)" className="sm:col-span-2">
        <Select name="projectId" value={expense?.projectId} options={opts(projects)} empty="— general expense —" />
      </Field>
      <Field label="Note" className="sm:col-span-2">
        <input name="note" defaultValue={expense?.note ?? ""} className="input" />
      </Field>
      <Field label="Receipt (optional)" className="sm:col-span-2">
        <input type="file" name="receipt" className="input text-sm" />
      </Field>
      <div className="sm:col-span-2">
        <SubmitButton>{expense ? "Save expense" : "Add expense"}</SubmitButton>
      </div>
    </ActionForm>
  );
}

// ------------------------------------------------------------------ support
export function StaffTicketForm({ clients, projects, staff, clientId, projectId }: { clients: Opt[]; projects: Opt[]; staff: Opt[]; clientId?: string; projectId?: string }) {
  return (
    <ActionForm action={createTicketStaffAction} className="grid gap-3 sm:grid-cols-2">
      <Field label="Subject *" className="sm:col-span-2">
        <input name="subject" required className="input" />
      </Field>
      <Field label="Client">
        <Select name="clientId" value={clientId} options={opts(clients)} empty="— none —" />
      </Field>
      <Field label="Project">
        <Select name="projectId" value={projectId} options={opts(projects)} empty="— none —" />
      </Field>
      <Field label="Assign to">
        <Select name="assigneeId" options={opts(staff)} empty="— unassigned —" />
      </Field>
      <Field label="Priority">
        <Select name="priority" value="NORMAL" options={enumOpts(PRIORITIES)} />
      </Field>
      <Field label="Message *" className="sm:col-span-2">
        <textarea name="body" rows={5} required className="input" />
      </Field>
      <Field label="Attachments" className="sm:col-span-2">
        <input type="file" name="files" multiple className="input text-sm" />
      </Field>
      <div className="sm:col-span-2">
        <SubmitButton>Create ticket</SubmitButton>
      </div>
    </ActionForm>
  );
}

export function MessageComposer({ conversationId, action }: { conversationId: string; action?: typeof sendMessageStaffAction }) {
  return (
    <ActionForm action={action ?? sendMessageStaffAction} resetOnSuccess className="flex flex-col gap-2 border-t border-slate-100 p-3 sm:flex-row sm:items-end dark:border-slate-800">
      <input type="hidden" name="conversationId" value={conversationId} />
      <textarea name="body" rows={2} placeholder="Write a message…" className="input flex-1" />
      <div className="flex items-center gap-2">
        <input type="file" name="files" multiple className="w-48 text-xs" />
        <SubmitButton size="sm" pendingText="Sending…">
          Send
        </SubmitButton>
      </div>
    </ActionForm>
  );
}
