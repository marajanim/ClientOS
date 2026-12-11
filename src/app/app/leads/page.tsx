import { Plus } from "lucide-react";
import { requireStaff, can } from "@/lib/auth";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { staffOptions } from "@/lib/queries";
import { money, num, fmtDate } from "@/lib/format";
import { Avatar, Badge, PageHeader, Stat } from "@/components/ui";
import { ActionButton, Modal } from "@/components/forms";
import { LeadForm } from "@/components/entity-forms";
import { Kanban } from "@/components/kanban";
import { convertLeadAction, deleteLeadAction, moveLeadAction } from "@/actions/crm";
import Link from "next/link";

export const metadata = { title: "Leads" };
const STAGES = [
  { key: "NEW", label: "New" },
  { key: "CONTACTED", label: "Contacted" },
  { key: "QUALIFIED", label: "Qualified" },
  { key: "PROPOSAL", label: "Proposal sent" },
  { key: "WON", label: "Won" },
  { key: "LOST", label: "Lost" },
];

export default async function LeadsPage() {
  const s = await requireStaff();
  if (!can(s.user.role, "leads")) redirect("/app?denied=1");
  const [leads, staff] = await Promise.all([
    db.lead.findMany({ where: { workspaceId: s.workspaceId }, include: { owner: { select: { name: true, avatarColor: true } }, client: { select: { id: true, name: true } } }, orderBy: [{ position: "asc" }, { createdAt: "desc" }] }),
    staffOptions(s.workspaceId),
  ]);
  const cur = s.workspace.currency;
  const open = leads.filter((l) => !["WON", "LOST"].includes(l.status));
  const won = leads.filter((l) => l.status === "WON");
  const closed = leads.filter((l) => ["WON", "LOST"].includes(l.status)).length;
  return (
    <div>
      <PageHeader
        title="Leads pipeline"
        subtitle="Drag cards between stages. Convert a won lead into a client in one click."
        actions={
          <Modal trigger={<><Plus size={16} /> New lead</>} title="New lead" wide>
            <LeadForm staff={staff} />
          </Modal>
        }
      />
      <div className="mb-6 grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Stat label="Open leads" value={open.length} />
        <Stat label="Pipeline value" value={money(open.reduce((a, l) => a + num(l.value), 0), cur)} />
        <Stat label="Won value" value={money(won.reduce((a, l) => a + num(l.value), 0), cur)} tone="green" />
        <Stat label="Win rate" value={closed ? `${Math.round((won.length / closed) * 100)}%` : "—"} />
      </div>
      <Kanban
        columns={STAGES.map((st) => ({ ...st, footer: <span className="text-xs text-slate-500">{money(leads.filter((l) => l.status === st.key).reduce((a, l) => a + num(l.value), 0), cur)}</span> }))}
        onMove={moveLeadAction}
        items={leads.map((l) => ({
          id: l.id,
          column: l.status,
          node: (
            <div className="space-y-1.5">
              <div className="flex items-start justify-between gap-2">
                <p className="text-sm font-medium">{l.name}</p>
                {l.owner && <Avatar name={l.owner.name} color={l.owner.avatarColor} size={20} />}
              </div>
              {l.company && <p className="text-xs text-slate-500">{l.company}</p>}
              <div className="flex flex-wrap items-center gap-1 text-xs">
                {num(l.value) > 0 && <Badge tone="green">{money(l.value, cur)}</Badge>}
                {l.source && <Badge>{l.source}</Badge>}
                {l.nextFollowUp && <Badge tone={l.nextFollowUp < new Date() ? "red" : "amber"}>follow up {fmtDate(l.nextFollowUp)}</Badge>}
              </div>
              <div className="flex flex-wrap gap-1 pt-1">
                <Modal trigger="Edit" title="Edit lead" wide triggerClass="btn btn-ghost btn-sm">
                  <LeadForm lead={l} staff={staff} />
                </Modal>
                {l.client ? (
                  <Link href={`/app/clients/${l.client.id}`} className="btn btn-ghost btn-sm">
                    Client →
                  </Link>
                ) : (
                  l.status !== "LOST" && (
                    <ActionButton action={convertLeadAction} fields={{ id: l.id }} variant="ghost" confirm="Create a client from this lead and mark it won?">
                      Convert
                    </ActionButton>
                  )
                )}
                <ActionButton action={deleteLeadAction} fields={{ id: l.id }} variant="ghost" confirm="Delete this lead?">
                  Delete
                </ActionButton>
              </div>
            </div>
          ),
        }))}
      />
    </div>
  );
}
