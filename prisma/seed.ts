/**
 * Seed data for ClientOS.
 *
 *   npm run db:seed
 *
 * Always makes sure there is a super admin and three plans.
 * Also creates a "Demo Agency" workspace full of sample data, unless
 * SEED_DEMO=false is set. Safe to run more than once: existing records are kept.
 */
import "dotenv/config";
import { randomBytes } from "node:crypto";
import bcrypt from "bcryptjs";
import { PrismaMariaDb } from "@prisma/adapter-mariadb";
import { PrismaClient } from "../src/generated/prisma/client";

const raw = process.env.DATABASE_URL || "mysql://root:@127.0.0.1:3306/clientos";
const u = new URL(raw);
const db = new PrismaClient({
  adapter: new PrismaMariaDb({
    host: u.hostname,
    port: Number(u.port || 3306),
    user: decodeURIComponent(u.username),
    password: decodeURIComponent(u.password),
    database: decodeURIComponent(u.pathname.replace(/^\//, "")),
    connectionLimit: 2,
    allowPublicKeyRetrieval: true,
    timezone: "Z",
  }),
});

const hash = (pw: string) => bcrypt.hash(pw, 10);
const token = () => randomBytes(18).toString("base64url");
const DAY = 86400000;
/** A date `n` days from today at 10:00 Dhaka time. */
function day(n: number, hour = 10) {
  const d = new Date(Date.now() + n * DAY);
  d.setUTCHours(hour - 6, 0, 0, 0);
  return d;
}

async function main() {
  // ---------------------------------------------------------------- super admin
  const adminEmail = (process.env.SUPERADMIN_EMAIL || "admin@clientos.local").toLowerCase();
  const adminPassword = process.env.SUPERADMIN_PASSWORD || "Admin@12345";
  if (!(await db.user.findUnique({ where: { email: adminEmail } }))) {
    await db.user.create({ data: { email: adminEmail, name: "Platform Admin", passwordHash: await hash(adminPassword), kind: "SUPER_ADMIN", avatarColor: "#0f172a" } });
    console.log(`✔ Super admin: ${adminEmail} / ${adminPassword}`);
  } else console.log(`• Super admin ${adminEmail} already exists`);

  // ---------------------------------------------------------------- plans
  if ((await db.plan.count()) === 0) {
    await db.plan.createMany({
      data: [
        { name: "Starter", description: "For freelancers", priceMonthly: 990, maxUsers: 2, maxClients: 25, maxProjects: 15, maxStorageMb: 1024, sortOrder: 1 },
        { name: "Pro", description: "For small agencies", priceMonthly: 2490, maxUsers: 8, maxClients: 150, maxProjects: 100, maxStorageMb: 5120, sortOrder: 2 },
        { name: "Agency", description: "For growing teams", priceMonthly: 4990, maxUsers: 25, maxClients: 1000, maxProjects: 1000, maxStorageMb: 20480, sortOrder: 3 },
      ],
    });
    console.log("✔ Plans: Starter, Pro, Agency");
  }

  if (process.env.SEED_DEMO === "false") return;
  if (await db.workspace.findUnique({ where: { slug: "demo-agency" } })) {
    console.log("• Demo workspace already exists, skipping demo data");
    return;
  }

  // ---------------------------------------------------------------- workspace + team
  const pro = await db.plan.findFirst({ where: { name: "Pro" } });
  const ws = await db.workspace.create({
    data: {
      name: "Demo Agency",
      slug: "demo-agency",
      status: "ACTIVE",
      planId: pro?.id,
      paidUntil: day(30),
      email: "hello@demo-agency.test",
      phone: "+880 1700-000000",
      website: "https://demo-agency.test",
      address: "House 12, Road 5, Dhanmondi, Dhaka",
      brandColor: "#4f46e5",
      currency: "BDT",
      taxName: "VAT",
      taxRate: 0,
      paymentInfo: "bKash/Nagad (personal): 01700-000000\nBank: Demo Bank Ltd, A/C 0000000000, Dhanmondi branch",
      invoiceFooter: "Thank you for your business!",
      portalWelcome: "Welcome! Here you can follow your projects, approve deliveries, pay invoices and talk to our team.",
    },
  });
  const pw = await hash("Demo@12345");
  const owner = await db.user.create({ data: { email: "owner@demo.local", name: "Rafi Ahmed", passwordHash: pw, kind: "STAFF", role: "OWNER", workspaceId: ws.id, title: "Founder", avatarColor: "#4f46e5", hourlyRate: 1500 } });
  const manager = await db.user.create({ data: { email: "manager@demo.local", name: "Nusrat Jahan", passwordHash: pw, kind: "STAFF", role: "MANAGER", workspaceId: ws.id, title: "Project Manager", avatarColor: "#0891b2", hourlyRate: 1000 } });
  const dev = await db.user.create({ data: { email: "dev@demo.local", name: "Tanvir Hasan", passwordHash: pw, kind: "STAFF", role: "MEMBER", workspaceId: ws.id, title: "Web Developer", avatarColor: "#16a34a", hourlyRate: 800 } });
  const designer = await db.user.create({ data: { email: "designer@demo.local", name: "Sadia Islam", passwordHash: pw, kind: "STAFF", role: "MEMBER", workspaceId: ws.id, title: "UI Designer", avatarColor: "#db2777", hourlyRate: 800 } });

  // ---------------------------------------------------------------- services
  const [svcWeb, svcShop, svcSeo, svcCare] = await Promise.all([
    db.service.create({ data: { workspaceId: ws.id, name: "Business website", category: "Web", description: "5-page responsive website with contact form and basic SEO.", price: 35000, deliveryDays: 21 } }),
    db.service.create({ data: { workspaceId: ws.id, name: "E-commerce store", category: "Web", description: "Online shop with product catalogue, cart, bKash/SSLCommerz checkout.", price: 85000, deliveryDays: 45 } }),
    db.service.create({ data: { workspaceId: ws.id, name: "SEO monthly", category: "Marketing", description: "Keyword research, on-page fixes, 4 blog posts and a monthly report.", pricingType: "MONTHLY", price: 12000 } }),
    db.service.create({ data: { workspaceId: ws.id, name: "Website care plan", category: "Support", description: "Updates, backups, uptime monitoring and 2 hours of small changes.", pricingType: "MONTHLY", price: 5000 } }),
  ]);

  // ---------------------------------------------------------------- clients
  const greenleaf = await db.client.create({ data: { workspaceId: ws.id, name: "GreenLeaf Organics", contactName: "Karim Uddin", email: "karim@greenleaf.test", phone: "+880 1811-111111", website: "https://greenleaf.test", address: "Gulshan 2, Dhaka", status: "VIP", tags: "ecommerce,retainer", accountManagerId: manager.id } });
  const bistro = await db.client.create({ data: { workspaceId: ws.id, name: "Dhaka Bistro", contactName: "Farhana Akter", email: "farhana@dhakabistro.test", phone: "+880 1911-222222", status: "ACTIVE", tags: "restaurant", accountManagerId: manager.id } });
  const edu = await db.client.create({ data: { workspaceId: ws.id, name: "BrightPath Academy", contactName: "Imran Kabir", email: "imran@brightpath.test", status: "ACTIVE", tags: "education", accountManagerId: owner.id } });
  await db.client.create({ data: { workspaceId: ws.id, name: "Old Town Travels", contactName: "Rina Das", email: "rina@oldtown.test", status: "INACTIVE" } });
  const portalUser = await db.user.create({ data: { email: "client@demo.local", name: "Karim Uddin", passwordHash: await hash("Client@12345"), kind: "CLIENT", workspaceId: ws.id, clientId: greenleaf.id, avatarColor: "#65a30d" } });

  // ---------------------------------------------------------------- leads
  await db.lead.createMany({
    data: [
      { workspaceId: ws.id, name: "Shakil Rahman", company: "Rahman Textiles", email: "shakil@rahman.test", source: "Facebook", status: "NEW", value: 60000, ownerId: owner.id, nextFollowUp: day(1), position: 0 },
      { workspaceId: ws.id, name: "Mitu Sultana", company: "Mitu's Bakery", source: "Referral", status: "CONTACTED", value: 25000, ownerId: manager.id, nextFollowUp: day(2), position: 0 },
      { workspaceId: ws.id, name: "Arif Hossain", company: "Hossain Pharma", source: "Website", status: "PROPOSAL", value: 150000, ownerId: owner.id, nextFollowUp: day(4), notes: "Wants an inventory dashboard.", position: 0 },
      { workspaceId: ws.id, name: "Nabila Chowdhury", company: "Nabila Fashion", source: "Instagram", status: "QUALIFIED", value: 45000, ownerId: manager.id, position: 0 },
    ],
  });

  // ---------------------------------------------------------------- projects
  const shop = await db.project.create({
    data: {
      workspaceId: ws.id, clientId: greenleaf.id, serviceId: svcShop.id, name: "GreenLeaf online store", description: "New e-commerce site with bKash checkout and delivery tracking.",
      brief: "We sell organic vegetables and honey. Need: product catalogue, cart, bKash + cash on delivery, order tracking, Bangla/English.",
      status: "IN_PROGRESS", priority: "HIGH", startDate: day(-20), dueDate: day(12), budget: 85000, billingType: "FIXED", ownerId: manager.id, color: "#16a34a",
      members: { create: [{ userId: manager.id }, { userId: dev.id }, { userId: designer.id }] },
    },
  });
  const site = await db.project.create({
    data: {
      workspaceId: ws.id, clientId: bistro.id, serviceId: svcWeb.id, name: "Dhaka Bistro website", description: "Menu, table booking and gallery.",
      status: "DELIVERED", priority: "NORMAL", startDate: day(-30), dueDate: day(-2), budget: 35000, billingType: "FIXED", ownerId: owner.id, color: "#f59e0b",
      members: { create: [{ userId: dev.id }, { userId: designer.id }] },
    },
  });
  const lms = await db.project.create({
    data: {
      workspaceId: ws.id, clientId: edu.id, name: "BrightPath student portal", description: "Course pages, exam results and fee status for students.",
      status: "NOT_STARTED", priority: "NORMAL", startDate: day(5), dueDate: day(50), budget: 0, billingType: "HOURLY", hourlyRate: 1200, ownerId: owner.id, color: "#6366f1",
      members: { create: [{ userId: owner.id }, { userId: dev.id }] },
    },
  });
  const internal = await db.project.create({ data: { workspaceId: ws.id, name: "Agency website refresh", description: "Internal project.", status: "IN_PROGRESS", ownerId: designer.id, billingType: "NONE", dueDate: day(20), color: "#db2777", members: { create: [{ userId: designer.id }] } } });

  const ms1 = await db.milestone.create({ data: { projectId: shop.id, title: "Design (homepage + product page)", dueDate: day(-8), amount: 25000, status: "APPROVED", position: 0 } });
  const ms2 = await db.milestone.create({ data: { projectId: shop.id, title: "Development & checkout", dueDate: day(5), amount: 40000, status: "DELIVERED", position: 1 } });
  await db.milestone.create({ data: { projectId: shop.id, title: "Launch & training", dueDate: day(12), amount: 20000, status: "PENDING", position: 2 } });
  await db.delivery.create({ data: { projectId: shop.id, milestoneId: ms1.id, message: "Homepage and product page designs are ready (Figma link in the files).", status: "APPROVED", clientFeedback: "Looks great, go ahead!", respondedAt: day(-7), createdById: designer.id, createdAt: day(-9) } });
  await db.delivery.create({ data: { projectId: shop.id, milestoneId: ms2.id, message: "The store is live on our staging server: https://staging.greenleaf.test\nPlease test the cart and bKash checkout (sandbox), then approve or tell us what to change.", status: "PENDING", createdById: dev.id, createdAt: day(-1) } });
  await db.delivery.create({ data: { projectId: site.id, message: "Your website is ready for review at https://staging.dhakabistro.test", status: "PENDING", createdById: owner.id, createdAt: day(-2) } });

  // ---------------------------------------------------------------- tasks
  type T = { title: string; status: "TODO" | "IN_PROGRESS" | "REVIEW" | "DONE"; assigneeId?: string; due?: number; priority?: "LOW" | "NORMAL" | "HIGH" | "URGENT"; visible?: boolean; est?: number };
  async function tasks(projectId: string | null, list: T[]) {
    let pos = 0;
    const out = [];
    for (const t of list) {
      out.push(
        await db.task.create({
          data: {
            workspaceId: ws.id, projectId, title: t.title, status: t.status, assigneeId: t.assigneeId, createdById: owner.id, priority: t.priority ?? "NORMAL",
            dueDate: t.due !== undefined ? day(t.due, 18) : null, visibleToClient: t.visible ?? false, estimateHours: t.est, position: pos++, completedAt: t.status === "DONE" ? day(-3) : null,
          },
        }),
      );
    }
    return out;
  }
  const shopTasks = await tasks(shop.id, [
    { title: "Homepage design", status: "DONE", assigneeId: designer.id, due: -10, visible: true, est: 8 },
    { title: "Product page design", status: "DONE", assigneeId: designer.id, due: -9, visible: true, est: 6 },
    { title: "Set up WooCommerce / product import", status: "DONE", assigneeId: dev.id, due: -5, visible: true, est: 10 },
    { title: "bKash payment integration", status: "IN_PROGRESS", assigneeId: dev.id, due: 2, priority: "HIGH", visible: true, est: 12 },
    { title: "Order tracking page", status: "TODO", assigneeId: dev.id, due: 6, visible: true, est: 6 },
    { title: "Bangla translation", status: "REVIEW", assigneeId: manager.id, due: 1, visible: true },
    { title: "Speed test & image compression", status: "TODO", assigneeId: dev.id, due: 9 },
  ]);
  await db.task.create({ data: { workspaceId: ws.id, projectId: shop.id, parentId: shopTasks[3].id, title: "Get merchant API keys from client", status: "DONE", assigneeId: manager.id, completedAt: day(-1) } });
  await db.task.create({ data: { workspaceId: ws.id, projectId: shop.id, parentId: shopTasks[3].id, title: "Test sandbox payments", status: "TODO", assigneeId: dev.id } });
  await db.taskComment.create({ data: { taskId: shopTasks[3].id, userId: dev.id, body: "Sandbox works. Waiting for the live merchant keys." } });
  await tasks(site.id, [
    { title: "Menu page", status: "DONE", assigneeId: dev.id, due: -6, visible: true },
    { title: "Table booking form", status: "DONE", assigneeId: dev.id, due: -4, visible: true },
    { title: "Photo gallery", status: "DONE", assigneeId: designer.id, due: -3, visible: true },
  ]);
  await tasks(lms.id, [
    { title: "Kick-off call with Imran", status: "TODO", assigneeId: owner.id, due: 5 },
    { title: "Database design", status: "TODO", assigneeId: dev.id, due: 10 },
  ]);
  await tasks(internal.id, [{ title: "New portfolio section", status: "IN_PROGRESS", assigneeId: designer.id, due: 3 }]);
  await tasks(null, [
    { title: "Renew domain for demo-agency.test", status: "TODO", assigneeId: owner.id, due: 0, priority: "URGENT" },
    { title: "Send weekly update to GreenLeaf", status: "TODO", assigneeId: manager.id, due: -1 },
  ]);

  // ---------------------------------------------------------------- time
  const timeRows = [
    [dev.id, shop.id, shopTasks[2].id, -6, 240, "Product import script"],
    [dev.id, shop.id, shopTasks[3].id, -2, 180, "bKash sandbox"],
    [dev.id, shop.id, shopTasks[3].id, -1, 210, "Checkout flow"],
    [designer.id, shop.id, shopTasks[0].id, -12, 300, "Homepage mockups"],
    [designer.id, shop.id, shopTasks[1].id, -11, 240, "Product page"],
    [manager.id, shop.id, null, -3, 60, "Client call"],
    [dev.id, site.id, null, -5, 360, "Booking form"],
    [owner.id, lms.id, null, -1, 90, "Scoping"],
  ] as const;
  for (const [userId, projectId, taskId, d, minutes, description] of timeRows) {
    const startedAt = day(d, 11);
    await db.timeEntry.create({ data: { workspaceId: ws.id, userId, projectId, taskId, description, startedAt, endedAt: new Date(startedAt.getTime() + minutes * 60000), minutes } });
  }

  // ---------------------------------------------------------------- invoices, quotes, payments
  let invNo = 1001;
  let qtNo = 1001;
  async function invoice(o: { clientId: string; projectId?: string; type?: "INVOICE" | "QUOTE"; status: "DRAFT" | "SENT" | "PARTIAL" | "PAID" | "ACCEPTED"; issue: number; due?: number; items: [string, number, number, string?][]; paid?: [number, "BKASH" | "BANK" | "CASH" | "NAGAD", number, string?][] }) {
    const type = o.type ?? "INVOICE";
    const subtotal = o.items.reduce((a, [, q, p]) => a + q * p, 0);
    const amountPaid = (o.paid ?? []).reduce((a, [amt]) => a + amt, 0);
    const inv = await db.invoice.create({
      data: {
        workspaceId: ws.id, clientId: o.clientId, projectId: o.projectId, type, status: o.status, number: type === "INVOICE" ? `INV-${invNo++}` : `QT-${qtNo++}`,
        issueDate: day(o.issue), dueDate: o.due !== undefined ? day(o.due) : null, currency: "BDT", subtotal, discount: 0, taxRate: 0, taxAmount: 0, total: subtotal, amountPaid,
        publicToken: token(), sentAt: o.status === "DRAFT" ? null : day(o.issue), notes: type === "QUOTE" ? "This quote is valid for 30 days." : null,
        items: { create: o.items.map(([description, quantity, unitPrice, serviceId], i) => ({ description, quantity, unitPrice, amount: quantity * unitPrice, position: i, serviceId })) },
      },
    });
    for (const [amount, method, d, reference] of o.paid ?? []) await db.payment.create({ data: { workspaceId: ws.id, invoiceId: inv.id, amount, method, paidAt: day(d), reference } });
    return inv;
  }
  await invoice({ clientId: greenleaf.id, projectId: shop.id, status: "PAID", issue: -18, due: -11, items: [["Design milestone (homepage + product page)", 1, 25000, svcShop.id]], paid: [[25000, "BKASH", -12, "TrxID 9A7B6C"]] });
  await invoice({ clientId: greenleaf.id, projectId: shop.id, status: "PARTIAL", issue: -2, due: 5, items: [["Development & checkout milestone", 1, 40000, svcShop.id]], paid: [[20000, "BANK", -1, "Online transfer"]] });
  await invoice({ clientId: bistro.id, projectId: site.id, status: "SENT", issue: -25, due: -10, items: [["Business website (50% advance)", 1, 17500, svcWeb.id]] });
  await invoice({ clientId: bistro.id, projectId: site.id, status: "DRAFT", issue: 0, due: 7, items: [["Business website (final 50%)", 1, 17500, svcWeb.id], ["Extra gallery page", 1, 3000]] });
  for (let m = 5; m >= 1; m--) {
    await invoice({ clientId: greenleaf.id, status: "PAID", issue: -30 * m, due: -30 * m + 7, items: [["SEO monthly", 1, 12000, svcSeo.id]], paid: [[12000, m % 2 ? "BKASH" : "NAGAD", -30 * m + 3]] });
  }
  await invoice({ clientId: edu.id, projectId: lms.id, type: "QUOTE", status: "SENT", issue: -3, due: 27, items: [["Student portal: discovery & design", 1, 30000], ["Development (estimated 60 hours)", 60, 1200], ["Hosting setup", 1, 5000]] });
  await invoice({ clientId: greenleaf.id, type: "QUOTE", status: "SENT", issue: -1, due: 29, items: [["Facebook shop integration", 1, 15000]] });
  await db.workspace.update({ where: { id: ws.id }, data: { nextInvoiceNumber: invNo, nextQuoteNumber: qtNo } });

  // ---------------------------------------------------------------- retainers + expenses
  await db.subscription.create({ data: { workspaceId: ws.id, clientId: greenleaf.id, serviceId: svcSeo.id, name: "SEO monthly", amount: 12000, currency: "BDT", interval: "MONTHLY", startDate: day(-150), nextBillingDate: day(3) } });
  await db.subscription.create({ data: { workspaceId: ws.id, clientId: bistro.id, serviceId: svcCare.id, name: "Website care plan", amount: 5000, currency: "BDT", interval: "MONTHLY", startDate: day(-1), nextBillingDate: day(29) } });
  await db.expense.createMany({
    data: [
      { workspaceId: ws.id, date: day(-20), category: "Software", payee: "Figma", amount: 1800, currency: "BDT", createdById: owner.id },
      { workspaceId: ws.id, date: day(-15), category: "Hosting", payee: "Hosting provider", amount: 4500, currency: "BDT", projectId: shop.id, createdById: owner.id },
      { workspaceId: ws.id, date: day(-8), category: "Internet", payee: "ISP", amount: 1500, currency: "BDT", createdById: owner.id },
      { workspaceId: ws.id, date: day(-40), category: "Office", payee: "Rent", amount: 15000, currency: "BDT", createdById: owner.id },
    ],
  });

  // ---------------------------------------------------------------- tickets
  const t1 = await db.ticket.create({
    data: {
      workspaceId: ws.id, number: 1, clientId: greenleaf.id, projectId: shop.id, subject: "Product images look blurry on mobile", status: "OPEN", priority: "HIGH", assigneeId: dev.id, createdById: portalUser.id, lastReplyAt: day(-1),
      replies: { create: [{ userId: portalUser.id, body: "On my phone the honey product photos look blurry. Can you check?", createdAt: day(-1) }] },
    },
  });
  await db.ticketReply.create({ data: { ticketId: t1.id, userId: dev.id, body: "Looks like the thumbnails are too small. I'll regenerate them today.", isInternal: true, createdAt: day(-1, 14) } });
  await db.ticket.create({
    data: {
      workspaceId: ws.id, number: 2, clientId: bistro.id, subject: "Change opening hours on the website", status: "CLOSED", priority: "LOW", assigneeId: dev.id, lastReplyAt: day(-4), closedAt: day(-4), firstResponseAt: day(-5),
      replies: { create: [{ userId: owner.id, body: "Done, the new hours are live.", createdAt: day(-4) }] },
    },
  });
  await db.workspace.update({ where: { id: ws.id }, data: { nextTicketNumber: 3 } });

  // ---------------------------------------------------------------- messages
  const team = await db.conversation.create({ data: { workspaceId: ws.id, type: "TEAM", title: "general" } });
  await db.message.createMany({
    data: [
      { conversationId: team.id, userId: owner.id, body: "Good morning team! GreenLeaf checkout is the priority this week.", createdAt: day(-1, 9) },
      { conversationId: team.id, userId: dev.id, body: "On it. Sandbox payments already work.", createdAt: day(-1, 10) },
    ],
  });
  const shopChat = await db.conversation.create({ data: { workspaceId: ws.id, type: "PROJECT", title: shop.name, projectId: shop.id, clientId: greenleaf.id } });
  await db.message.createMany({
    data: [
      { conversationId: shopChat.id, userId: manager.id, body: "Hi Karim bhai, the staging store is ready. Please check the delivery in your portal.", createdAt: day(-1, 12) },
      { conversationId: shopChat.id, userId: portalUser.id, body: "Thanks! I'll check it tonight.", createdAt: day(-1, 13) },
    ],
  });
  await db.conversation.create({ data: { workspaceId: ws.id, type: "CLIENT", title: greenleaf.name, clientId: greenleaf.id } });

  // ---------------------------------------------------------------- docs
  await db.note.create({ data: { workspaceId: ws.id, title: "How to add products to your store", content: "1. Log in to the store dashboard.\n2. Go to Products → Add new.\n3. Add a title, price, photos and stock.\n4. Click Publish.\n\nCall us any time if you get stuck!", projectId: shop.id, clientId: greenleaf.id, visibleToClient: true, createdById: manager.id } });
  await db.note.create({ data: { workspaceId: ws.id, title: "Server & hosting details (internal)", content: "Staging: staging.greenleaf.test\nHosting renewal: every March.", projectId: shop.id, pinned: true, createdById: dev.id } });
  await db.note.create({ data: { workspaceId: ws.id, title: "Client onboarding checklist", content: "- Signed quote\n- 50% advance received\n- Brief filled in the portal\n- Logins and brand assets collected\n- Kick-off call booked", pinned: true, createdById: owner.id } });

  // ---------------------------------------------------------------- activity + notifications
  await db.activity.createMany({
    data: [
      { workspaceId: ws.id, userId: owner.id, action: "workspace.create", entityType: "workspace", message: "set up the workspace", createdAt: day(-30) },
      { workspaceId: ws.id, userId: designer.id, action: "delivery.create", entityType: "project", entityId: shop.id, message: `delivered "Design" on ${shop.name}`, createdAt: day(-9) },
      { workspaceId: ws.id, userId: portalUser.id, action: "delivery.respond", entityType: "project", entityId: shop.id, message: `approved the delivery for ${shop.name}`, createdAt: day(-7) },
      { workspaceId: ws.id, userId: dev.id, action: "delivery.create", entityType: "project", entityId: shop.id, message: `delivered "Development & checkout" on ${shop.name}`, createdAt: day(-1) },
    ],
  });
  await db.notification.create({ data: { userId: portalUser.id, workspaceId: ws.id, title: "New delivery on GreenLeaf online store", body: "Please review and approve.", link: `/portal/projects/${shop.id}?tab=deliveries` } });
  await db.notification.create({ data: { userId: owner.id, workspaceId: ws.id, title: "Karim Uddin opened ticket #1", body: "Product images look blurry on mobile", link: `/app/tickets/${t1.id}` } });

  console.log("✔ Demo workspace 'Demo Agency' with sample data");
  console.log("   Owner:   owner@demo.local / Demo@12345  (also manager@, dev@, designer@demo.local)");
  console.log("   Client:  client@demo.local / Client@12345");
}

main()
  .then(() => db.$disconnect())
  .catch(async (e) => {
    console.error(e);
    await db.$disconnect();
    process.exit(1);
  });
