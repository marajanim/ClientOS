import Link from "next/link";
import { notFound } from "next/navigation";
import { Eye, KeyRound, Pencil, Plus, Trash2, UserMinus } from "lucide-react";
import { can, requireStaff } from "@/lib/auth";
import { db } from "@/lib/db";
import { projectOptions, serviceOptions, staffOptions } from "@/lib/queries";
import { fmtDate, money, num, timeAgo } from "@/lib/format";
import { displayStatus } from "@/lib/billing-shared";
import { Card, DueText, EmptyState, Field, KeyVal, PageHeader, Progress, Stat, StatusBadge, Tabs } from "@/components/ui";
import { ActionButton, ActionForm, Modal, SubmitButton } from "@/components/forms";
import { ClientForm, MessageComposer, NoteForm, ProjectForm, StaffTicketForm, UploadForm } from "@/components/entity-forms";
import { FileList, MessageList } from "@/components/lists";
import { addPortalUserAction, deleteClientAction, removePortalUserAction, resetPortalPasswordAction } from "@/actions/crm";
import { viewAsClientAction } from "@/actions/workspace";

export const metadata = { title: "Client" };
const TABS = ["overview", "projects", "invoices", "tickets", "messages", "files", "docs", "portal"] as const;

export default async function ClientPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ tab?: string }> }) {
  const [{ id }, sp] = await Promise.all([params, searchParams]);
  const s = await requireStaff();
  const c = await db.client.findFirst({
    where: { id, workspaceId: s.workspaceId },
    include: { accountManager: { select: { name: true } }, portalUsers: { orderBy: { createdAt: "asc" } } },
  });
  if (!c) notFound();
  const finance = can(s.user.role, "finance");
  const manage = can(s.user.role, "clients.manage");
  const tab = (TABS as readonly string[]).includes(sp.tab ?? "") ? sp.tab! : "overview";
  const tabs = TABS.filter((t) => t !== "invoices" || finance);
  const cur = s.workspace.currency;
  const staff = await staffOptions(s.workspaceId);

  const [projects, invoices, tickets] = await Promise.all([
    db.project.findMany({ where: { clientId: c.id }, include: { tasks: { where: { parentId: null }, select: { status: true } } }, orderBy: { createdAt: "desc" } }),
    finance ? db.invoice.findMany({ where: { clientId: c.id }, orderBy: { issueDate: "desc" } }) : Promise.resolve([]),
    db.ticket.findMany({ where: { clientId: c.id }, orderBy: { updatedAt: "desc" }, include: { assignee: { select: { name: true } } } }),
  ]);
  const billed = invoices.filter((i) => i.type === "INVOICE" && i.status !== "VOID").reduce((a, i) => a + num(i.total), 0);
  const paid = invoices.filter((i) => i.type === "INVOICE").reduce((a, i) => a + num(i.amountPaid), 0);

  return (
    <div>
      <PageHeader
        title={
          <span className="flex items-center gap-2">
            {c.name} <StatusBadge status={c.status} label={c.status.toLowerCase()} />
          </span>
        }
        subtitle={[c.contactName, c.email, c.phone].filter(Boolean).join(" · ") || "No contact details"}
        actions={
          <>
            {manage && (
              <Modal trigger={<><Pencil size={14} /> Edit</>} title="Edit client" wide triggerClass="btn btn-secondary btn-sm">
                <ClientForm client={c} staff={staff} />
              </Modal>
            )}
            {can(s.user.role, "delete") && (
              <ActionButton action={deleteClientAction} fields={{ id: c.id }} variant="ghost" confirm={`Delete ${c.name} with ALL their projects, invoices, tickets, messages and portal logins? This can't be undone.`}>
                <Trash2 size={15} className="text-rose-500" />
              </ActionButton>
            )}
          </>
        }
      />
      <Tabs active={tab} tabs={tabs.map((t) => ({ key: t, label: t === "portal" ? "Portal access" : t.charAt(0).toUpperCase() + t.slice(1), href: `/app/clients/${c.id}?tab=${t}` }))} />

      {tab === "overview" && (
        <div className="grid gap-6 lg:grid-cols-3">
          <div className="space-y-6 lg:col-span-2">
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
              <Stat label="Projects" value={projects.length} hint={`${projects.filter((p) => !["COMPLETED", "CANCELLED"].includes(p.status)).length} active`} />
              <Stat label="Open tickets" value={tickets.filter((t) => t.status !== "CLOSED").length} />
              {finance && <Stat label="Billed" value={money(billed, cur)} />}
              {finance && <Stat label="Unpaid" value={money(billed - paid, cur)} tone={billed - paid > 0.005 ? "red" : undefined} />}
            </div>
            <Card title="Notes (internal)">{c.notes ? <p className="prose-plain text-sm">{c.notes}</p> : <p className="text-sm text-slate-500">No notes.</p>}</Card>
          </div>
          <Card title="Contact">
            <KeyVal
              items={[
                ["Contact", c.contactName || "—"],
                ["Email", c.email ? <a key="e" href={`mailto:${c.email}`} className="link">{c.email}</a> : "—"],
                ["Phone", c.phone || "—"],
                ["Website", c.website || "—"],
                ["Address", c.address || "—"],
                ["Tags", c.tags || "—"],
                ["Manager", c.accountManager?.name ?? "—"],
                ["Client since", fmtDate(c.createdAt)],
              ]}
            />
          </Card>
        </div>
      )}

      {tab === "projects" && (
        <Card
          title="Projects"
          pad={false}
          actions={
            can(s.user.role, "projects.manage") && (
              <Modal trigger={<><Plus size={14} /> New project</>} title="New project" wide triggerClass="btn btn-primary btn-sm">
                <ProjectForm clients={[{ id: c.id, name: c.name }]} staff={staff} services={await serviceOptions(s.workspaceId)} clientId={c.id} />
              </Modal>
            )
          }
        >
          {projects.length === 0 ? (
            <p className="p-4 text-sm text-slate-500">No projects for this client yet.</p>
          ) : (
            <table className="table">
              <tbody>
                {projects.map((p) => {
                  const done = p.tasks.filter((t) => t.status === "DONE").length;
                  return (
                    <tr key={p.id}>
                      <td>
                        <Link href={`/app/projects/${p.id}`} className="font-medium hover:underline">
                          {p.name}
                        </Link>
                      </td>
                      <td className="w-40">
                        <Progress value={p.tasks.length ? (done / p.tasks.length) * 100 : 0} />
                      </td>
                      <td>
                        <DueText due={p.dueDate} done={p.status === "COMPLETED"} />
                      </td>
                      <td>
                        <StatusBadge status={p.status} />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </Card>
      )}

      {tab === "invoices" && finance && (
        <Card
          title="Invoices & quotes"
          pad={false}
          actions={
            <span className="flex gap-2">
              <Link href={`/app/invoices/new?type=QUOTE&client=${c.id}`} className="btn btn-secondary btn-sm">
                New quote
              </Link>
              <Link href={`/app/invoices/new?client=${c.id}`} className="btn btn-primary btn-sm">
                New invoice
              </Link>
            </span>
          }
        >
          {invoices.length === 0 ? (
            <p className="p-4 text-sm text-slate-500">No invoices yet.</p>
          ) : (
            <table className="table">
              <thead>
                <tr>
                  <th>Number</th>
                  <th>Date</th>
                  <th>Due</th>
                  <th className="text-right">Total</th>
                  <th className="text-right">Paid</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {invoices.map((i) => (
                  <tr key={i.id}>
                    <td>
                      <Link href={`/app/invoices/${i.id}`} className="font-medium hover:underline">
                        {i.number}
                      </Link>{" "}
                      <span className="text-xs text-slate-500">{i.type.toLowerCase()}</span>
                    </td>
                    <td>{fmtDate(i.issueDate)}</td>
                    <td>{fmtDate(i.dueDate)}</td>
                    <td className="text-right tabular-nums">{money(i.total, i.currency)}</td>
                    <td className="text-right tabular-nums">{money(i.amountPaid, i.currency)}</td>
                    <td>
                      <StatusBadge status={displayStatus(i)} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </Card>
      )}

      {tab === "tickets" && (
        <Card
          title="Support tickets"
          pad={false}
          actions={
            <Modal trigger="New ticket" title="New ticket" wide triggerClass="btn btn-secondary btn-sm">
              <StaffTicketForm clients={[{ id: c.id, name: c.name }]} projects={projects.map((p) => ({ id: p.id, name: p.name }))} staff={staff} clientId={c.id} />
            </Modal>
          }
        >
          {tickets.length === 0 ? (
            <p className="p-4 text-sm text-slate-500">No tickets.</p>
          ) : (
            <table className="table">
              <tbody>
                {tickets.map((t) => (
                  <tr key={t.id}>
                    <td className="w-16 text-slate-500">#{t.number}</td>
                    <td>
                      <Link href={`/app/tickets/${t.id}`} className="font-medium hover:underline">
                        {t.subject}
                      </Link>
                    </td>
                    <td>{t.assignee?.name ?? "—"}</td>
                    <td className="text-slate-500">{timeAgo(t.updatedAt)}</td>
                    <td>
                      <StatusBadge status={t.status} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </Card>
      )}

      {tab === "messages" && <ClientMessages clientId={c.id} clientName={c.name} workspaceId={s.workspaceId} meId={s.user.id} />}

      {tab === "files" && (
        <Card title="Files">
          <div className="mb-4">
            <UploadForm clientId={c.id} />
          </div>
          <FileList manage files={await db.fileAsset.findMany({ where: { clientId: c.id }, include: { uploadedBy: { select: { name: true } }, project: { select: { id: true, name: true } } }, orderBy: { createdAt: "desc" } })} />
        </Card>
      )}

      {tab === "docs" && (
        <Card
          title="Docs & notes"
          actions={
            <Modal trigger="New doc" title="New doc" wide triggerClass="btn btn-secondary btn-sm">
              <NoteForm projects={await projectOptions(s.workspaceId)} clients={[{ id: c.id, name: c.name }]} clientId={c.id} />
            </Modal>
          }
        >
          <DocList clientId={c.id} />
        </Card>
      )}

      {tab === "portal" && (
        <div className="grid gap-6 lg:grid-cols-5">
          <Card title="Portal logins" className="lg:col-span-3" pad={false}>
            {c.portalUsers.length === 0 ? (
              <p className="p-4 text-sm text-slate-500">This client has no portal login yet. Add one so they can see projects, approve deliveries, pay invoices and open tickets.</p>
            ) : (
              <table className="table">
                <tbody>
                  {c.portalUsers.map((u) => (
                    <tr key={u.id}>
                      <td>
                        <p className="font-medium">{u.name}</p>
                        <p className="text-xs text-slate-500">{u.email}</p>
                      </td>
                      <td className="text-xs text-slate-500">{u.lastLoginAt ? `Last login ${timeAgo(u.lastLoginAt)}` : "Never logged in"}</td>
                      <td className="text-right">
                        <span className="inline-flex gap-1">
                          <ActionButton action={viewAsClientAction} fields={{ userId: u.id }} variant="secondary">
                            <Eye size={14} /> View as
                          </ActionButton>
                          {manage && (
                            <>
                              <Modal trigger={<KeyRound size={14} />} title={`New password for ${u.name}`} triggerClass="btn btn-ghost btn-sm">
                                <ActionForm action={resetPortalPasswordAction} showSuccess className="space-y-3">
                                  <input type="hidden" name="userId" value={u.id} />
                                  <Field label="New password (min 8 characters)">
                                    <input name="password" type="text" minLength={8} required className="input" />
                                  </Field>
                                  <SubmitButton>Set password</SubmitButton>
                                </ActionForm>
                              </Modal>
                              <ActionButton action={removePortalUserAction} fields={{ userId: u.id }} variant="ghost" confirm={`Remove portal access for ${u.email}?`}>
                                <UserMinus size={14} className="text-rose-500" />
                              </ActionButton>
                            </>
                          )}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </Card>
          {manage && (
            <Card title="Give portal access" className="lg:col-span-2">
              <ActionForm action={addPortalUserAction} resetOnSuccess showSuccess className="space-y-3">
                <input type="hidden" name="clientId" value={c.id} />
                <Field label="Name">
                  <input name="name" required defaultValue={c.contactName ?? ""} className="input" />
                </Field>
                <Field label="Email (their login)">
                  <input name="email" type="email" required defaultValue={c.email ?? ""} className="input" />
                </Field>
                <Field label="Password" hint="Min 8 characters. If email (SMTP) is set up, they get the login details by email.">
                  <input name="password" type="text" minLength={8} required className="input" />
                </Field>
                <SubmitButton>Create portal login</SubmitButton>
              </ActionForm>
            </Card>
          )}
        </div>
      )}
    </div>
  );
}

async function DocList({ clientId }: { clientId: string }) {
  const notes = await db.note.findMany({ where: { clientId }, orderBy: [{ pinned: "desc" }, { updatedAt: "desc" }] });
  if (!notes.length) return <EmptyState title="No docs yet." hint="Keep logins checklists, call notes and agreements here." />;
  return (
    <ul className="divide-y divide-slate-100 dark:divide-slate-800">
      {notes.map((n) => (
        <li key={n.id} className="py-2">
          <Link href={`/app/notes/${n.id}`} className="font-medium hover:underline">
            {n.pinned && "📌 "}
            {n.title}
          </Link>
          <p className="text-xs text-slate-500">Updated {fmtDate(n.updatedAt)}{n.visibleToClient && " · visible to client"}</p>
        </li>
      ))}
    </ul>
  );
}

async function ClientMessages({ clientId, clientName, workspaceId, meId }: { clientId: string; clientName: string; workspaceId: string; meId: string }) {
  let conv = await db.conversation.findFirst({ where: { workspaceId, clientId, type: "CLIENT" } });
  if (!conv) conv = await db.conversation.create({ data: { workspaceId, clientId, type: "CLIENT", title: clientName } });
  const messages = await db.message.findMany({
    where: { conversationId: conv.id },
    include: { user: { select: { id: true, name: true, avatarColor: true, kind: true } }, files: { select: { id: true, name: true, size: true } } },
    orderBy: { createdAt: "asc" },
    take: 200,
  });
  return (
    <Card title={`Chat with ${clientName}`} pad={false} actions={<Link href={`/app/messages?c=${conv.id}`} className="link text-sm">Open in inbox</Link>}>
      <div className="max-h-[60vh] overflow-y-auto">
        <MessageList messages={messages} meId={meId} />
      </div>
      <MessageComposer conversationId={conv.id} />
    </Card>
  );
}
