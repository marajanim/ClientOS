import { runRenewals } from "@/lib/billing";

export const dynamic = "force-dynamic";

/**
 * Creates invoices for due retainers. Call it once a day from a cPanel cron job:
 *   curl -s "https://your-domain.com/api/cron/renewals?key=YOUR_CRON_SECRET"
 */
export async function GET(req: Request) {
  const key = new URL(req.url).searchParams.get("key") || req.headers.get("x-cron-key");
  if (!process.env.CRON_SECRET || key !== process.env.CRON_SECRET) {
    return Response.json({ ok: false, error: "unauthorized" }, { status: 401 });
  }
  const created = await runRenewals();
  return Response.json({ ok: true, created });
}
