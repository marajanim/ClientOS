import { notFound } from "next/navigation";
import { requireClient } from "@/lib/auth";
import { db } from "@/lib/db";
import { fmtDate, fmtDateTime, money, num } from "@/lib/format";
import { progressFor, projectConversation } from "@/lib/portal";
import { Card, EmptyState, KeyVal, PageHeader, Progress, StatusBadge, Tabs } from "@/components/ui";
import { ActionForm, SubmitButton } from "@/components/forms";
import { FileList, MessageList } from "@/components/lists";
import { MessageComposer } from "@/components/entity-forms";
import { clientSaveBriefAction, clientSendMessageAction, clientUploadAction, respondDeliveryAction } from "@/actions/portal";

export const metadata = { title: "Project" };

export default async function PortalProject({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ tab?: string }> }) {
  const [{ id }, sp] = await Promise.all([params, searchParams]);
  const s = await requireClient();
  const p = await db.project.findFirst({ where: { id, workspaceId: s.workspaceId, clientId: s.clientId }, include: { owner: { select: { name: true } }, milestones: { orderBy: { position: "asc" } } } });
  if (!p) notFound();
  const tab = sp.tab ?? "overview";
  const progress = (await progressFor([p.id])).get(p.id) ?? 0;
  const pending = await db.delivery.count({ where: { projectId: p.id, status: "PENDING" } });
  const base = `/portal/projects/${p.id}`;
  const readOnly = !!s.impersonatorId;
  return (
    <div>
      <PageHeader title={p.name} subtitle={p.description ?? undefined} actions={<StatusBadge status={p.status} />} />
      <Tabs
        active={tab}
        tabs={[
          { key: "overview", label: "Overview", href: base },
          { key: "brief", label: "Requirements", href: `${base}?tab=brief` },
          { key: "deliveries", label: `Deliveries${pending ? ` (${pending})` : ""}`, href: `${base}?tab=deliveries` },
          { key: "files", label: "Files", href: `${base}?tab=files` },
          { key: "messages", label: "Messages", href: `${base}?tab=messages` },
        ]}
      />
      {readOnly && <p className="mb-4 rounded-lg bg-amber-50 p-3 text-sm text-amber-800 dark:bg-amber-950/40 dark:text-amber-200">You are viewing as this client. Forms are read-only.</p>}
      {tab === "overview" && <Overview p={{ ...p, currency: s.workspace.currency }} progress={progress} />}
      {tab === "brief" && (
        <Card title="Your requirements" actions={p.status === "WAITING_CLIENT" ? <StatusBadge status="WAITING_CLIENT" label="waiting for you" /> : undefined}>
          <ActionForm action={clientSaveBriefAction} showSuccess className="space-y-3">
            <input type="hidden" name="projectId" value={p.id} />
            <textarea name="brief" rows={12} defaultValue={p.brief ?? ""} placeholder="Describe what you need: goals, pages/features, examples you like, content, logins, deadlines…" className="input" />
            <div className="flex flex-wrap items-center gap-3">
              <input type="file" name="files" multiple className="text-sm" />
              <SubmitButton>Save requirements</SubmitButton>
            </div>
          </ActionForm>
        </Card>
      )}
      {tab === "deliveries" && <Deliveries projectId={p.id} />}
      {tab === "files" && <Files projectId={p.id} clientId={s.clientId} />}
      {tab === "messages" && <Messages project={p} workspaceId={s.workspaceId} meId={s.user.id} />}
    </div>
  );
}

type P = { id: string; status: string; startDate: Date | null; dueDate: Date | null; budget: unknown; currency?: string; owner: { name: string } | null; milestones: { id: string; title: string; dueDate: Date | null; status: string; amount: unknown }[] };
async function Overview({ p, progress }: { p: P; progress: number }) {
  const tasks = await db.task.findMany({ where: { projectId: p.id, visibleToClient: true, parentId: null }, orderBy: [{ status: "asc" }, { dueDate: "asc" }] });
  return (
    <div className="grid gap-6 lg:grid-cols-3">
      <div className="space-y-6 lg:col-span-2">
        <Card title="Progress">
          <Progress value={progress} />
          <p className="mt-2 text-sm text-slate-500">{progress}% of tasks done</p>
        </Card>
        <Card title="Milestones">
          {p.milestones.length === 0 ? (
            <p className="text-sm text-slate-500">No milestones set.</p>
          ) : (
            <ol className="space-y-2">
              {p.milestones.map((m, i) => (
                <li key={m.id} className="flex items-center justify-between gap-2 text-sm">
                  <span>
                    {i + 1}. {m.title} <span className="text-slate-500">· due {fmtDate(m.dueDate)}</span>
                  </span>
                  <StatusBadge status={m.status === "REVISION" ? "IN_REVISION" : m.status === "APPROVED" ? "COMPLETED" : m.status} label={m.status.toLowerCase()} />
                </li>
              ))}
            </ol>
          )}
        </Card>
        {tasks.length > 0 && (
          <Card title="What we're working on">
            <ul className="divide-y divide-slate-100 dark:divide-slate-800">
              {tasks.map((t) => (
                <li key={t.id} className="flex items-center justify-between gap-2 py-2 text-sm">
                  <span className={t.status === "DONE" ? "text-slate-400 line-through" : ""}>{t.title}</span>
                  <StatusBadge status={t.status} />
                </li>
              ))}
            </ul>
          </Card>
        )}
      </div>
      <Card title="Details">
        <KeyVal
          items={[
            ["Status", <StatusBadge key="s" status={p.status} />],
            ["Project lead", p.owner?.name ?? "—"],
            ["Start", fmtDate(p.startDate)],
            ["Due", fmtDate(p.dueDate)],
            ...(num(p.budget) > 0 ? ([["Budget", money(p.budget, p.currency)]] as [string, string][]) : []),
          ]}
        />
      </Card>
    </div>
  );
}

async function Deliveries({ projectId }: { projectId: string }) {
  const deliveries = await db.delivery.findMany({
    where: { projectId },
    include: { createdBy: { select: { name: true } }, milestone: { select: { title: true } }, files: { where: { visibleToClient: true }, select: { id: true, name: true, size: true, mimeType: true, createdAt: true, visibleToClient: true } } },
    orderBy: { createdAt: "desc" },
  });
  if (!deliveries.length) return <EmptyState title="Nothing delivered yet." hint="When the team delivers work, you can review it here and approve it or ask for changes." />;
  return (
    <ul className="space-y-4">
      {deliveries.map((d) => (
        <li key={d.id} className="card p-4">
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
            <p className="text-sm">
              <b className="font-medium">{d.createdBy.name}</b> delivered{d.milestone ? ` "${d.milestone.title}"` : ""} · <span className="text-slate-500">{fmtDateTime(d.createdAt)}</span>
            </p>
            <StatusBadge status={d.status === "REVISION_REQUESTED" ? "IN_REVISION" : d.status === "APPROVED" ? "COMPLETED" : "PENDING"} label={d.status === "PENDING" ? "waiting for your review" : d.status.replace("_", " ").toLowerCase()} />
          </div>
          <p className="prose-plain text-sm">{d.message}</p>
          {d.files.length > 0 && (
            <div className="mt-2">
              <FileList files={d.files} />
            </div>
          )}
          {d.status === "PENDING" ? (
            <div className="mt-4 grid gap-3 border-t border-slate-100 pt-4 sm:grid-cols-2 dark:border-slate-800">
              <ActionForm action={respondDeliveryAction} showSuccess confirm="Approve this delivery?">
                <input type="hidden" name="deliveryId" value={d.id} />
                <input type="hidden" name="decision" value="APPROVED" />
                <input type="hidden" name="feedback" value="" />
                <SubmitButton className="w-full">✓ Approve</SubmitButton>
              </ActionForm>
              <ActionForm action={respondDeliveryAction} showSuccess className="space-y-2">
                <input type="hidden" name="deliveryId" value={d.id} />
                <input type="hidden" name="decision" value="REVISION_REQUESTED" />
                <textarea name="feedback" rows={2} required placeholder="What should we change?" className="input" />
                <SubmitButton variant="secondary" className="w-full">
                  Ask for changes
                </SubmitButton>
              </ActionForm>
            </div>
          ) : (
            d.clientFeedback && (
              <div className="mt-3 rounded-lg bg-slate-50 p-3 text-sm dark:bg-slate-800/60">
                <p className="mb-1 text-xs font-medium text-slate-500">Your feedback · {fmtDateTime(d.respondedAt)}</p>
                <p className="prose-plain">{d.clientFeedback}</p>
              </div>
            )
          )}
        </li>
      ))}
    </ul>
  );
}

async function Files({ projectId, clientId }: { projectId: string; clientId: string }) {
  const files = await db.fileAsset.findMany({ where: { projectId, OR: [{ visibleToClient: true }, { uploadedBy: { clientId } }] }, include: { uploadedBy: { select: { name: true } } }, orderBy: { createdAt: "desc" } });
  return (
    <div className="grid gap-6 lg:grid-cols-3">
      <Card title="Project files" className="lg:col-span-2">
        <FileList files={files} />
      </Card>
      <Card title="Send files to the team">
        <ActionForm action={clientUploadAction} resetOnSuccess showSuccess className="space-y-3">
          <input type="hidden" name="projectId" value={projectId} />
          <input type="file" name="files" multiple required className="input text-sm" />
          <SubmitButton>Upload</SubmitButton>
        </ActionForm>
      </Card>
    </div>
  );
}

async function Messages({ project, workspaceId, meId }: { project: { id: string; name: string; clientId: string | null }; workspaceId: string; meId: string }) {
  const conv = await projectConversation(workspaceId, project);
  const messages = await db.message.findMany({ where: { conversationId: conv.id }, include: { user: { select: { id: true, name: true, avatarColor: true, kind: true } }, files: { select: { id: true, name: true, size: true } } }, orderBy: { createdAt: "asc" }, take: 200 });
  await db.conversationRead.upsert({ where: { conversationId_userId: { conversationId: conv.id, userId: meId } }, create: { conversationId: conv.id, userId: meId, lastReadAt: new Date() }, update: { lastReadAt: new Date() } });
  return (
    <Card title="Project chat" pad={false}>
      <div className="max-h-[60vh] overflow-y-auto">
        <MessageList messages={messages} meId={meId} />
      </div>
      <MessageComposer conversationId={conv.id} action={clientSendMessageAction} />
    </Card>
  );
}
