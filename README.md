# ClientOS

Client, project and billing management for agencies and freelancers, built as a **multi-tenant SaaS**.
One installation runs many businesses ("workspaces"). You, the platform owner, create a workspace for each buyer.
Each buyer gets their own team logins, clients, projects, invoices and files, fully separated from everyone else.
Their clients get a branded **client portal** to follow projects, approve work, pay invoices and open tickets.

> **Banglay shongkhepe:** Ei repo te frontend + backend + database (Next.js + MySQL) shob ache.
> Local e chalate niche "Run it on your computer" dekho. cPanel e host korte "Deploy on cPanel" section ta step by step follow koro.
> Login: super admin `admin@clientos.local` / `Admin@12345` (prothom login er porei password change korba).

---

## Contents

1. [Features](#features)
2. [Who sees what (roles)](#who-sees-what-roles)
3. [Tech stack](#tech-stack)
4. [Folder structure](#folder-structure)
5. [Environment variables](#environment-variables)
6. [Run it on your computer](#run-it-on-your-computer)
7. [Deploy on cPanel (shared hosting with Node.js)](#deploy-on-cpanel-shared-hosting-with-nodejs)
8. [If your hosting has no Node.js](#if-your-hosting-has-no-nodejs)
9. [Selling it: how to onboard a buyer](#selling-it-how-to-onboard-a-buyer)
10. [Default logins](#default-logins)
11. [Updating to a new version](#updating-to-a-new-version)
12. [Troubleshooting](#troubleshooting)
13. [Known limits and ideas for later](#known-limits-and-ideas-for-later)

---

## Features

**Team panel (`/app`)**

- **Dashboard**: revenue chart, outstanding money, my tasks, projects due this week, team workload, recent activity.
- **Projects**: status, priority, budget, fixed or hourly billing, team members, colour, start/due dates, card grid and timeline (Gantt) views.
  Each project has tabs for overview, task board, client brief, milestones and deliveries, files, project chat, time, docs and billing.
- **Deliveries and approvals**: deliver work (with files) per milestone; the client approves or asks for a revision from the portal. A revision request creates a high-priority task automatically.
- **Tasks**: Kanban board (drag and drop), list, calendar, timeline and workload views; subtasks, comments with attachments, due dates, estimates, "visible to client" flag.
- **Time tracking**: start/stop timer from any task, manual entries, weekly timesheet, billable hours, hours per project and per person.
- **Clients (CRM)**: contacts, status (active, VIP, inactive…), tags, account manager, billed/unpaid totals, client portal logins, "view portal as this client".
- **Leads pipeline**: drag-and-drop stages (new → won/lost), value, source, next follow-up, one-click convert to client.
- **Services catalogue**: fixed, hourly or monthly services, shown in the client portal for ordering.
- **Invoices and quotes**: line items, discount, tax/VAT, numbering with prefixes, send by email, public share link, print / save as PDF, quote → invoice conversion, manual payments (bKash, Nagad, Rocket, bank, cash, card, PayPal) with partial payments and overdue tracking.
- **Retainers (recurring billing)**: monthly / quarterly / yearly retainers that create invoices automatically (daily cron or a button).
- **Expenses** with categories, receipts and per-project costs.
- **Reports**: yearly profit & loss, revenue vs expenses by month, top clients, hours by member, project profitability.
- **Support tickets** with priorities, assignees, internal notes, attachments and response times.
- **Messages**: team channels, one chat per client and one per project (shared with the client).
- **Files** with storage usage per workspace, **Docs & notes** (internal or shared with the client), **Calendar** of tasks, projects, milestones, invoices, retainers and lead follow-ups.
- **Team** management with roles, **Activity log**, **global search**, **notifications** (in-app + optional email), **dark mode**, mobile-friendly layout.
- **Workspace settings**: business details, logo, brand colour, currency, tax, invoice/quote prefixes, payment instructions, invoice footer, portal welcome text.

**Client portal (`/portal`)**

- Dashboard with "needs your attention" (deliveries to review, quotes to answer), project progress, amount due.
- Projects with progress, milestones, visible tasks, **requirements/brief form with file upload**, deliveries to **approve or request changes**, files, project chat.
- Invoices and quotes (print/PDF, accept/decline quotes, see payments), support tickets, messages, files, shared documents, **order a service** from your catalogue.

**Super admin panel (`/super`)**

- Platform overview: workspaces, monthly plan revenue, users, trials and payments ending soon.
- Create / edit / suspend / delete workspaces, set plan, trial end and "paid until" dates, private billing notes.
- Plans with limits (team users, clients, active projects, storage) that are enforced inside each workspace.
- See every user, **log in as** any user (to help a customer), reset passwords, disable accounts, add more super admins.

---

## Who sees what (roles)

| Role | Where | Can do |
| --- | --- | --- |
| **Super admin** (you) | `/super` | Everything on the platform: workspaces, plans, all users, log in as anyone. |
| **Owner** | `/app` | Everything in their workspace, including money, settings and team. |
| **Admin** | `/app` | Same as owner. |
| **Manager** | `/app` | Clients, projects, leads, services, tasks, tickets, messages. No invoices/expenses/reports/settings. |
| **Member** | `/app` | Their projects and tasks, time tracking, tickets, messages, files, docs. |
| **Client** | `/portal` | Only their own company's projects, invoices, tickets, files and messages. |

Every database query is scoped to the signed-in user's workspace (and, for clients, to their own client record), and every
server action checks the role before changing anything.

---

## Tech stack

- **Next.js 16** (App Router, React 19, Server Actions) and **TypeScript**
- **MySQL 8 / MariaDB 10.6+** with **Prisma 7** (migrations + seed; pure-JS MariaDB driver, so no native query-engine binary is needed at runtime)
- **Tailwind CSS 4**, lucide icons
- Sessions stored in the database (HTTP-only cookie, hashed token), passwords hashed with bcrypt
- Optional email through any SMTP server (nodemailer)
- Uploaded files stored on the server's disk (`UPLOAD_DIR`), served only to signed-in users who are allowed to see them

---

## Folder structure

```
clientos/
├── prisma/
│   ├── schema.prisma          # database tables
│   ├── migrations/            # SQL migrations (also importable in phpMyAdmin)
│   └── seed.ts                # super admin, plans and the "Demo Agency" sample data
├── src/
│   ├── actions/               # server actions (all writes: auth, crm, work, billing, support, portal, super, workspace)
│   ├── app/
│   │   ├── (auth)/            # /login and /signup
│   │   ├── app/               # team panel  (/app/...)
│   │   ├── portal/            # client portal (/portal/...)
│   │   ├── super/             # super admin panel (/super/...)
│   │   ├── i/[token]/         # public invoice link
│   │   └── api/               # /api/health, /api/files/[id], /api/cron/renewals
│   ├── components/            # UI building blocks (forms, kanban, calendar, invoice, sidebar…)
│   ├── lib/                   # db, auth/permissions, billing, storage, mail, plan limits, formatting
│   └── generated/prisma/      # generated by `prisma generate` (not committed)
├── server.js                  # startup file for cPanel / Passenger (`node server.js`)
├── prisma.config.ts           # Prisma settings (reads DATABASE_URL from .env)
├── next.config.ts
├── .env.example               # copy to .env
└── package.json
```

---

## Environment variables

Copy `.env.example` to `.env` and fill it in. The important ones:

| Variable | Required | What it is |
| --- | --- | --- |
| `DATABASE_URL` | yes | `mysql://USER:PASSWORD@HOST:3306/DATABASE`. URL-encode special characters in the password (`@` → `%40`, `#` → `%23`). |
| `APP_URL` | yes | Public address without a trailing slash, e.g. `https://app.yourdomain.com`. Used in emails and invoice links; with `https://` the login cookie is marked Secure. |
| `UPLOAD_DIR` | no | Folder for uploaded files. Default `./uploads`. On cPanel you can use an absolute path outside `public_html`. |
| `MAX_UPLOAD_MB` | no | Largest single upload (default 25). |
| `ALLOW_SIGNUP` | no | `true` lets anyone create a 14-day trial workspace at `/signup`. Default `false`: only you create workspaces. |
| `TRIAL_DAYS` | no | Trial length for self-signup (default 14). |
| `CRON_SECRET` | for retainers | Secret key for the daily retainer-renewal URL. |
| `SUPERADMIN_EMAIL`, `SUPERADMIN_PASSWORD` | no | Used by the seed to create the first super admin. |
| `SEED_DEMO` | no | `false` skips the "Demo Agency" sample workspace when seeding. |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASS`, `MAIL_FROM` | no | Email. Leave `SMTP_HOST` empty to turn email off; in-app notifications still work. On cPanel you can use an email account you create in cPanel (host `mail.yourdomain.com`, port 465 with `SMTP_SECURE=true`, or 587). |
| `DB_POOL_SIZE` | no | Database connections per app process (default 5; keep it small on shared hosting). |
| `COOKIE_SECURE` | no | Force the Secure cookie flag on/off. By default it follows `APP_URL`. |

---

## Run it on your computer

**You need:** Node.js **20.9 or newer** (22 LTS recommended) and MySQL 8 or MariaDB 10.6+ (XAMPP / Laragon / MySQL installer / Docker all work).

1. **Get the code**
   ```bash
   git clone https://github.com/marajanim/ClientOS.git
   cd ClientOS
   ```
2. **Create a database** (phpMyAdmin, MySQL Workbench or the terminal):
   ```sql
   CREATE DATABASE clientos CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
   CREATE USER 'clientos'@'localhost' IDENTIFIED BY 'secret';
   GRANT ALL PRIVILEGES ON clientos.* TO 'clientos'@'localhost';
   ```
   (With XAMPP's default `root` user and no password, `DATABASE_URL="mysql://root:@127.0.0.1:3306/clientos"` also works.)
3. **Settings**
   ```bash
   cp .env.example .env      # on Windows: copy .env.example .env
   ```
   Edit `DATABASE_URL` in `.env`.
4. **Install, create the tables and add the sample data**
   ```bash
   npm install               # also runs `prisma generate`
   npm run db:migrate        # creates all tables
   npm run db:seed           # super admin + plans + Demo Agency sample data
   ```
5. **Start**
   ```bash
   npm run dev
   ```
   Open http://localhost:3000 and sign in with one of the [default logins](#default-logins).

To try the production build locally: `npm run build` then `npm start` (or `node server.js`).

Useful commands:

| Command | What it does |
| --- | --- |
| `npm run dev` | Development server with hot reload |
| `npm run build` | Production build |
| `npm start` / `node server.js` | Run the production build |
| `npm run db:migrate` | Apply database migrations (safe to run any time) |
| `npm run db:seed` | Add super admin, plans and demo data (skips anything that already exists) |
| `npm run db:studio` | Browse the database in your browser (Prisma Studio) |
| `npm run lint` / `npm run typecheck` | Code checks |

---

## Deploy on cPanel (shared hosting with Node.js)

This needs a cPanel plan that shows **"Setup Node.js App"** (CloudLinux / Phusion Passenger) with Node.js **20 or newer**.
Most Bangladeshi and international hosts that advertise "Node.js support" have it. If you don't see it, ask your host to enable it
or see [If your hosting has no Node.js](#if-your-hosting-has-no-nodejs).

### 1. Create the database

cPanel → **MySQL® Databases**:

1. Create a database, e.g. `cpuser_clientos`.
2. Create a user, e.g. `cpuser_clientos`, with a strong password.
3. **Add user to database** → tick **ALL PRIVILEGES**.

Your URL will be `mysql://cpuser_clientos:PASSWORD@localhost:3306/cpuser_clientos` (URL-encode special characters in the password).

### 2. Put the code on the server

Pick one:

- **Git (easiest to update):** cPanel → **Git™ Version Control** → *Create* → Clone URL `https://github.com/marajanim/ClientOS.git`,
  repository path e.g. `/home/cpuser/clientos`. (For a private repo, add a GitHub deploy key or use a personal access token in the URL.)
- **Terminal:** cPanel → **Terminal** → `git clone https://github.com/marajanim/ClientOS.git ~/clientos`
- **Upload:** download the repo as ZIP from GitHub, upload it with **File Manager** into `/home/cpuser/clientos` and extract.

Keep the app folder **outside `public_html`**.

### 3. Create the Node.js app

cPanel → **Setup Node.js App** → **Create Application**:

| Field | Value |
| --- | --- |
| Node.js version | 20.x or 22.x (newest available) |
| Application mode | Production |
| Application root | `clientos` (the folder from step 2) |
| Application URL | your domain or subdomain, e.g. `app.yourdomain.com` |
| Application startup file | `server.js` |

Add these **Environment variables** in the same screen (or put them in a `.env` file in the app folder; see `.env.example`):

```
DATABASE_URL = mysql://cpuser_clientos:PASSWORD@localhost:3306/cpuser_clientos
APP_URL      = https://app.yourdomain.com
UPLOAD_DIR   = /home/cpuser/clientos-uploads
CRON_SECRET  = some-long-random-text
ALLOW_SIGNUP = false
SUPERADMIN_EMAIL    = you@yourdomain.com
SUPERADMIN_PASSWORD = a-strong-password
SEED_DEMO = false
```

Click **Create**. cPanel shows a command like `source /home/cpuser/nodevenv/clientos/22/bin/activate && cd /home/cpuser/clientos`; copy it.

> Tip: also create the `.env` file in the app folder with the same values (File Manager → New File → `.env`).
> The database commands below read `.env`, and having both is the most reliable setup.

### 4. Install, create tables, build

Open cPanel → **Terminal**, paste the `source …` command from the Node.js app page, then:

```bash
npm install            # installs packages and generates the Prisma client
npm run db:migrate     # creates the tables
npm run db:seed        # creates your super admin + 3 plans (+ demo data if SEED_DEMO is not false)
npm run build          # production build (takes a few minutes)
```

No Terminal on your plan? On the **Setup Node.js App** page click **Run NPM Install**, then use **Run JS script** to run
`db:migrate`, `db:seed` and `build` one after another.

### 5. Start it

Back on **Setup Node.js App**, click **Restart**. Open your URL, sign in as the super admin and **change the password** (top-right menu → Profile).

### 6. SSL and domain

- cPanel → **Domains** (or Subdomains) → point the (sub)domain at the app (Setup Node.js App does this for the "Application URL").
- cPanel → **SSL/TLS Status** → **Run AutoSSL** so the site opens on `https://`. Make sure `APP_URL` starts with `https://`.

### 7. Daily retainer invoices (cron)

cPanel → **Cron Jobs** → add, once a day (e.g. 06:00):

```bash
curl -s "https://app.yourdomain.com/api/cron/renewals?key=YOUR_CRON_SECRET" > /dev/null
```

You can also press **Run renewals now** in the super admin overview or on the Retainers page.

### 8. Backups

- Database: cPanel → **Backup** or phpMyAdmin → Export.
- Files: the `UPLOAD_DIR` folder.

### Health check

`https://app.yourdomain.com/api/health` should return `{"ok":true,"db":"up",…}`.

---

## If your hosting has no Node.js

Next.js needs a running Node.js process, so plain PHP-only shared hosting can't run it. Options:

1. **Ask your host** to enable "Setup Node.js App" (CloudLinux) on your plan. Many do it for free or with a small upgrade.
2. **A small VPS** (DigitalOcean, Vultr, Hetzner, Contabo or a local BD VPS, 1 GB RAM is enough):
   ```bash
   # Ubuntu, as a sudo user
   curl -fsSL https://deb.nodesource.com/setup_22.x | sudo -E bash - && sudo apt install -y nodejs mysql-server nginx
   git clone https://github.com/marajanim/ClientOS.git && cd ClientOS && cp .env.example .env   # edit .env
   npm install && npm run db:migrate && npm run db:seed && npm run build
   sudo npm i -g pm2 && pm2 start server.js --name clientos && pm2 save && pm2 startup
   ```
   Then point Nginx at `http://127.0.0.1:3000` and add SSL with `certbot --nginx`.
3. **Vercel / Render / Railway + a remote MySQL** (your cPanel MySQL with "Remote MySQL" enabled, PlanetScale-compatible MySQL, Aiven, etc.).
   Set the same environment variables there. On serverless hosts (Vercel) the local disk is not permanent, so file uploads
   need a persistent disk host (Render/Railway with a volume) or a VPS.

**Database without terminal access:** you can create the tables by importing
`prisma/migrations/20261211221455_init/migration.sql` in phpMyAdmin. If you later get terminal access, run
`npx prisma migrate resolve --applied 20261211221455_init` once so future migrations apply cleanly.

---

## Selling it: how to onboard a buyer

1. Sign in as super admin → **Plans**: set your prices and limits (Starter / Pro / Agency are created for you).
2. **Workspaces → New workspace**: business name, the buyer's name, email and a starting password, plan, status
   (Trial or Active) and trial end / paid-until date.
3. Send the buyer the login URL, email and password, and ask them to change the password.
   They fill in **Settings** (logo, colour, currency, payment info), add their team under **Team** and their clients under **Clients**
   (each client can get a portal login from the client page).
4. Collect payment your own way (bKash, bank…). Then open the workspace and move **Paid until** forward and add a billing note.
   Set status to **Suspended** to block sign-in for unpaid workspaces; their data stays safe.
5. Need to help a customer? **All users → Log in as** opens their account (a yellow bar shows you are viewing as them;
   the client portal is read-only while you do this).

Want buyers to sign up by themselves? Set `ALLOW_SIGNUP=true`; `/signup` then creates a workspace with a trial.

---

## Default logins

Created by `npm run db:seed`. **Change these passwords after the first login** (Profile page), or set
`SUPERADMIN_EMAIL` / `SUPERADMIN_PASSWORD` before seeding.

| Who | Email | Password |
| --- | --- | --- |
| Super admin | `admin@clientos.local` | `Admin@12345` |
| Demo Agency owner | `owner@demo.local` | `Demo@12345` |
| Demo manager / members | `manager@demo.local`, `dev@demo.local`, `designer@demo.local` | `Demo@12345` |
| Demo client (portal) | `client@demo.local` | `Client@12345` |

On a live server, set `SEED_DEMO=false` before seeding, or delete the "Demo Agency" workspace from the super admin panel.

---

## Updating to a new version

```bash
cd ~/clientos && source /home/cpuser/nodevenv/clientos/22/bin/activate   # cPanel only
git pull
npm install
npm run db:migrate
npm run build
```

Then click **Restart** on the Setup Node.js App page (or `pm2 restart clientos` on a VPS).

---

## Troubleshooting

| Problem | Fix |
| --- | --- |
| `npm run build` is killed or runs out of memory on shared hosting | Run `npm run build` on your own computer (same Node version), then upload the `.next` folder to the server with File Manager/FTP and click Restart. |
| "Can't reach database server" / `ER_ACCESS_DENIED` | Check `DATABASE_URL` user, password (URL-encoded), database name and that the user has ALL PRIVILEGES on the database. Use `localhost` as host on cPanel. |
| 503 / "Incomplete response received from application" | Open the app's `stderr.log` (in the app folder) for the real error; usually a missing `.env` value or the build wasn't run. Run `npm run build`, then Restart. |
| Login works but you're sent back to the login page | `APP_URL` starts with `https://` but you opened `http://`, or the opposite. Use the same address, or set `COOKIE_SECURE=false` until SSL works. |
| Uploads fail | Make sure `UPLOAD_DIR` exists or can be created and is writable; big files may also hit your host's upload limit. |
| Emails not sent | Check the SMTP values; the app keeps working without email. |
| `prisma migrate deploy` can't download its engine on the host | Import `prisma/migrations/*/migration.sql` with phpMyAdmin instead (see above). |

---

## Known limits and ideas for later

- Payments are recorded manually (bKash/Nagad/bank/cash…). There is no online payment gateway yet; SSLCommerz or bKash
  checkout could be added on the invoice page.
- PDFs are made with the browser's **Print → Save as PDF** (the invoice page has a clean print layout).
- Real-time updates use page refreshes, not websockets (messages appear when the page reloads or after you act).
- One workspace per user account (a person who works for two buyers needs two emails).
- Interface language is English; currency, tax and time zone are set per workspace (default BDT and Asia/Dhaka).
