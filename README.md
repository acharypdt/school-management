# प्रज्ञा मित्र — Pragya Mitra

Multi-tenant school admission enquiry system for small and mid-size schools.
One deployment, many schools, each on its own subdomain, each unable to see
another school's data.

**Status:** database and API layers are in progress. The UI is a working
prototype; it does not yet talk to the database.

---

## What it does

A school gets `schoolname.pragyamitra.com`. On that subdomain:

- **Parents** submit an admission enquiry without logging in.
- The enquiry is saved, and the school's WhatsApp number is notified.
- **The principal** signs in to see every enquiry, filter and search them,
  move each one along a status pipeline
  (`NEW → CONTACTED → VISITED → ADMITTED → LOST`), add notes, and export CSV.

Features are switched on per school (`tenant_modules`), so the same codebase
serves a school that wants only enquiries and one that later wants fees.

## Not in scope

Fees, attendance, exams, timetable, transport, library, teacher logins,
parent logins, mobile app, SMS, in-app payments, analytics.

## Architecture

```
Browser
   │
   ▼
Next.js (App Router) ──── API route handlers ────► Neon Postgres
                                  │                  tenants
                                  │                  users
                                  │                  tenant_modules
                                  │                  enq_leads  (RLS)
                                  ▼
                          WhatsApp Cloud API
```

**One hard rule:** UI components never touch the database. Every query goes
through an API route and then through `withTenant()`. That is what makes the
row-level security policy impossible to bypass from the browser.

## Tenant isolation

Each tenant-scoped table has RLS enabled **and forced**, with one policy:

```sql
USING (tenant_id = current_setting('app.tenant_id', true)::uuid)
```

`current_setting(..., true)` returns `NULL` when the setting is absent, and
`NULL = <anything>` is never true. So a query that forgets to set the tenant
returns **zero rows, never every tenant's rows**. The system fails closed.

`lib/db/with-tenant.ts` is the only place that sets the tenant, inside a
transaction, using `set_config('app.tenant_id', $1, true)`.

## Setup

```bash
npm install

# 1. Create a Neon project, then copy both connection strings into .env.local
cp .env.example .env.local

# 2. Create the schema, RLS policies and the app role
npm run db:migrate

# 3. Optional: two demo schools with sample leads
npm run db:seed

npm run dev
```

`DATABASE_URL` must use the `pragya_app` role. If you point it at the database
owner, row-level security is bypassed and every school sees every lead.

## Tests

```bash
npm test
```

`tests/tenant-isolation.test.ts` is the test that matters. It checks that one
school cannot read, write or modify another school's leads, and that an unset
tenant context returns nothing. Those tests are skipped when `DATABASE_URL` is
not set, so run them against a real database before deploying.

## Layout

```
app/                 Next.js App Router
  api/               route handlers (the only place that touches the database)
components/          UI
lib/
  db/                pool, withTenant(), row types
  pragya-engine.ts   pure domain logic (lead creation, filtering, CSV, counts)
rules/               domain rules, status workflow, tenant access guard
db/migrations/       SQL migrations
scripts/             migrate.mjs, seed.mjs
tests/               domain tests + database isolation tests
```

## Migrations

`npm run db:migrate` applies every `db/migrations/*.sql` in filename order and
records it in `_migrations`, so it is safe to re-run. Adding a migration means
adding a new numbered file — never editing one that has already been applied.
