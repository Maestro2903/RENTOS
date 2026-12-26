<p align="center">
  <img src="src/app/icon.svg" width="64" height="64" alt="RentOS" />
</p>

<h1 align="center">RentOS</h1>

<p align="center">
  Runs a PG, hostel or co-living property: beds, tenants, rent, late fines and repairs.<br />
  Owners get a dashboard. Tenants get a page to pay on.
</p>

<p align="center">
  <a href="#what-you-get"><strong>Features</strong></a> ·
  <a href="#how-it-works"><strong>How it works</strong></a> ·
  <a href="#quickstart"><strong>Quickstart</strong></a> ·
  <a href="#before-you-go-live"><strong>Going live</strong></a>
</p>

<p align="center">
  <img alt="Next.js 16" src="https://img.shields.io/badge/Next.js-16-000000?style=flat&logo=nextdotjs&logoColor=white" />
  <img alt="React 19" src="https://img.shields.io/badge/React-19-20232A?style=flat&logo=react&logoColor=61DAFB" />
  <img alt="TypeScript" src="https://img.shields.io/badge/TypeScript-strict-3178C6?style=flat&logo=typescript&logoColor=white" />
  <img alt="PostgreSQL" src="https://img.shields.io/badge/PostgreSQL-16-4169E1?style=flat&logo=postgresql&logoColor=white" />
  <img alt="Drizzle" src="https://img.shields.io/badge/Drizzle-ORM-C5F74F?style=flat&logo=drizzle&logoColor=black" />
</p>

<p align="center">
  <img src="docs/home.webp" alt="The owner's home page: this month's collection, pending dues, occupancy, what needs attention, the biggest dues and the latest payments" width="100%" />
</p>

## Why

Most PGs run on a notebook and a WhatsApp group. Who paid, who owes, which bed is free and whose geyser is broken all live in one person's head.

RentOS keeps that in one place. It posts the rent on the right day, adds the late fine, says who to remind and works out the settlement when someone leaves. **Every rupee is an entry in a passbook, and nothing is quietly edited later.**

## What you get

<table>
  <tr>
    <td width="50%" valign="top">
      <img src="docs/dues.webp" alt="The list of tenants with dues, what each amount is for, and buttons to remind or collect" />
      <p><b>Who owes what, and why</b><br />Rent, deposit, fines and bills on one line. Remind them on WhatsApp or record what they paid.</p>
    </td>
    <td width="50%" valign="top">
      <img src="docs/rooms.webp" alt="Rooms by floor, each bed coloured by whether it is taken, free, booked or under notice" />
      <p><b>Every bed at a glance</b><br />Taken, free, booked, leaving or blocked. The status comes from the stays, so it can't be out of date.</p>
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <img src="docs/tenant.webp" alt="One tenant's page with their rent, deposit and passbook" />
      <p><b>A passbook for each tenant</b><br />Every charge and payment in order, with a PDF receipt. A mistake is voided, never erased.</p>
    </td>
    <td width="50%" valign="top">
      <img src="docs/phone.webp" alt="The home page, the dues list and the tenant's own page on a phone" />
      <p><b>Made for a thumb</b><br />Owners and tenants both get a phone layout. Forms and menus come up from the bottom, and a pull down puts them away.</p>
    </td>
  </tr>
</table>

**And the rest of the property**

- **Joining:** a link where the tenant fills in their details, uploads documents and sets a PIN
- **Bills:** electricity and water meters, split between the people in the room
- **Moving out:** notice, room changes, and a settlement that takes the dues off the deposit
- **Repairs:** tenants raise a complaint with a photo, follow it and rate the fix
- **Team:** managers, staff and brokers, each with their own permissions
- **Everyday work:** leads, expenses, announcements, CSV import, and reports in CSV and PDF

## How it works

```mermaid
flowchart LR
  day["Every day at 1 am"] --> rent["Rent engine<br/>posts rent and late fines"]
  meter["Meter reading"] --> split["Split between<br/>the occupants"]
  rent --> ledger[("Ledger<br/>only ever added to")]
  split --> ledger
  pay["Tenant pays"] --> hook["Razorpay webhook<br/>checked and counted once"]
  hook --> ledger
  cash["Owner records cash"] --> ledger
  ledger --> out["Dues, passbook,<br/>receipts, reports"]
```

- **Balances are worked out, never stored.** What someone owes is always the sum of their entries. Money is whole paise, and the maths that spreads a payment over charges is tested with random amounts.
- **Running it twice is safe.** Each rent charge has its own key, so a missed or repeated daily run can't bill anyone twice.
- **The webhook decides, not the browser.** A payment counts when Razorpay confirms it, and the same message arriving again changes nothing.
- **Permissions are checked on the server.** Hiding a button is not security, so every action checks the person's role and their organisation.

| Part | Made with |
|---|---|
| Owner's app, tenant's page, payment page | Next.js 16 (App Router), React 19, Tailwind CSS, shadcn/ui |
| Database | PostgreSQL with Drizzle ORM, 12 migrations |
| Sign in | Auth.js for owners and staff; phone and PIN for tenants |
| Payments | Razorpay, or a pretend gateway when there are no keys |
| Receipts and reports | @react-pdf/renderer |
| Tests | Vitest and fast-check for the money, Playwright for the main journeys |

## Quickstart

You need Node 22 or newer, [pnpm](https://pnpm.io) and Docker for the database.

```bash
# 1. A database
docker run -d --name rentos-pg -p 5433:5432 \
  -e POSTGRES_USER=rentos -e POSTGRES_PASSWORD=rentos -e POSTGRES_DB=rentos postgres:16

# 2. Settings: put the output of `openssl rand -base64 32` in AUTH_SECRET
cp .env.example .env.local

# 3. The app, with a demo property in it
pnpm install
pnpm db:migrate
pnpm db:seed
pnpm dev
```

Open <http://localhost:3000>. The tenant's side is at <http://localhost:3000/t/login>.

### Demo logins

They exist only after `pnpm db:seed`, which makes a property called Sunrise Stays.

| Who | Sign in with |
|---|---|
| Owner | `owner@demo.rentos` / `demo-owner-123` |
| Caretaker, with fewer permissions | `staff@demo.rentos` / `demo-staff-123` |
| Tenant | `+919876543210` / PIN `1234` |

Without Razorpay keys the tenant's Pay button uses the pretend gateway: the whole flow runs, and no money moves.

### Commands

| Command | What it does |
|---|---|
| `pnpm dev` / `pnpm build` | Run it / build it |
| `pnpm db:generate` / `pnpm db:migrate` | Write a migration / apply them |
| `pnpm db:seed` | Reset the demo property |
| `pnpm test` / `pnpm test:e2e` | Unit tests / browser tests |
| `pnpm typecheck` / `pnpm lint` | Check the code |

## Before you go live

- **Set `CRON_SECRET`.** Without it, anyone who finds the address can start the daily rent run.
- **Move the uploads.** Documents and photos are saved in a folder on the server, which hosts like Vercel empty. Everything goes through `src/server/storage.ts`, so that is the one file to change.
- **Don't seed a live database.** The demo logins above are public.
- **Reminders are sent by you.** RentOS writes them each day and opens WhatsApp with the text ready. It doesn't send them by itself yet.
