import { redirect } from "next/navigation";
import { can, requireStaff } from "@/lib/auth";
import { db } from "@/lib/db";
import { fmtDate, num } from "@/lib/format";
import { mailEnabled } from "@/lib/mail";
import { Card, Field, KeyVal, PageHeader, StatusBadge } from "@/components/ui";
import { ActionForm, SubmitButton } from "@/components/forms";
import { updateWorkspaceSettingsAction } from "@/actions/workspace";

export const metadata = { title: "Settings" };

export default async function SettingsPage() {
  const s = await requireStaff();
  if (!can(s.user.role, "settings")) redirect("/app?denied=1");
  const ws = s.workspace;
  const [users, clients, projects] = await Promise.all([
    db.user.count({ where: { workspaceId: ws.id, kind: "STAFF", isActive: true } }),
    db.client.count({ where: { workspaceId: ws.id } }),
    db.project.count({ where: { workspaceId: ws.id, status: { notIn: ["COMPLETED", "CANCELLED"] } } }),
  ]);
  return (
    <div className="space-y-6">
      <PageHeader title="Workspace settings" subtitle="Your business details appear on invoices, quotes, emails and the client portal." />
      <div className="grid gap-6 xl:grid-cols-3">
        <Card title="Business profile & branding" className="xl:col-span-2">
          <ActionForm action={updateWorkspaceSettingsAction} showSuccess className="grid gap-3 sm:grid-cols-2">
            <Field label="Business name *" className="sm:col-span-2">
              <input name="name" required defaultValue={ws.name} className="input" />
            </Field>
            <Field label="Email">
              <input name="email" type="email" defaultValue={ws.email ?? ""} className="input" />
            </Field>
            <Field label="Phone">
              <input name="phone" defaultValue={ws.phone ?? ""} className="input" />
            </Field>
            <Field label="Website">
              <input name="website" defaultValue={ws.website ?? ""} className="input" />
            </Field>
            <Field label="Logo URL" hint="Link to a PNG/SVG of your logo (for example uploaded to your own site).">
              <input name="logoUrl" defaultValue={ws.logoUrl ?? ""} className="input" />
            </Field>
            <Field label="Address" className="sm:col-span-2">
              <textarea name="address" rows={2} defaultValue={ws.address ?? ""} className="input" />
            </Field>
            <Field label="Brand colour">
              <input name="brandColor" type="color" defaultValue={ws.brandColor} className="input h-[38px] !w-24 !p-1" />
            </Field>
            <Field label="Time zone">
              <input name="timezone" defaultValue={ws.timezone} className="input" />
            </Field>
            <h3 className="mt-3 font-semibold sm:col-span-2">Invoicing</h3>
            <Field label="Currency code" hint="BDT, USD, EUR, GBP, INR…">
              <input name="currency" defaultValue={ws.currency} className="input" />
            </Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Tax name">
                <input name="taxName" defaultValue={ws.taxName} className="input" />
              </Field>
              <Field label="Default tax %">
                <input name="taxRate" type="number" step="0.01" min="0" defaultValue={num(ws.taxRate)} className="input" />
              </Field>
            </div>
            <Field label="Invoice number prefix" hint={`Next: ${ws.invoicePrefix}${ws.nextInvoiceNumber}`}>
              <input name="invoicePrefix" defaultValue={ws.invoicePrefix} className="input" />
            </Field>
            <Field label="Quote number prefix" hint={`Next: ${ws.quotePrefix}${ws.nextQuoteNumber}`}>
              <input name="quotePrefix" defaultValue={ws.quotePrefix} className="input" />
            </Field>
            <Field label="How to pay you" hint="Shown on every invoice, e.g. bank account, bKash/Nagad merchant number." className="sm:col-span-2">
              <textarea name="paymentInfo" rows={3} defaultValue={ws.paymentInfo ?? ""} className="input" />
            </Field>
            <Field label="Invoice footer" className="sm:col-span-2">
              <input name="invoiceFooter" defaultValue={ws.invoiceFooter ?? ""} placeholder="Thank you for your business!" className="input" />
            </Field>
            <h3 className="mt-3 font-semibold sm:col-span-2">Client portal</h3>
            <Field label="Welcome message on the client dashboard" className="sm:col-span-2">
              <textarea name="portalWelcome" rows={3} defaultValue={ws.portalWelcome ?? ""} className="input" />
            </Field>
            <div className="sm:col-span-2">
              <SubmitButton>Save settings</SubmitButton>
            </div>
          </ActionForm>
        </Card>
        <div className="space-y-6">
          <Card title="Your plan">
            <KeyVal
              items={[
                ["Status", <StatusBadge key="s" status={ws.status} />],
                ["Plan", ws.plan?.name ?? "—"],
                ["Team seats", `${users} / ${ws.plan?.maxUsers ?? "∞"}`],
                ["Clients", `${clients} / ${ws.plan?.maxClients ?? "∞"}`],
                ["Active projects", `${projects} / ${ws.plan?.maxProjects ?? "∞"}`],
                ["Storage", `${ws.plan?.maxStorageMb ?? "—"} MB`],
                ...(ws.trialEndsAt ? ([["Trial ends", fmtDate(ws.trialEndsAt)]] as [string, string][]) : []),
                ...(ws.paidUntil ? ([["Paid until", fmtDate(ws.paidUntil)]] as [string, string][]) : []),
              ]}
            />
            <p className="mt-3 text-xs text-slate-500">To upgrade or renew, contact your ClientOS provider.</p>
          </Card>
          <Card title="Email">
            <p className="text-sm">{mailEnabled() ? "✅ Email notifications are on (SMTP configured)." : "Email is off. Notifications still show in the app. To send emails, the server admin sets SMTP_HOST, SMTP_USER and SMTP_PASS in the environment."}</p>
          </Card>
          <Card title="Client portal link">
            <p className="text-sm text-slate-600 dark:text-slate-400">Clients sign in at the same login page as your team. They only see their own projects, invoices, files and tickets.</p>
          </Card>
        </div>
      </div>
    </div>
  );
}
