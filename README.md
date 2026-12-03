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

## API

All routes resolve the school from the request host, so `dps.pragyamitra.com`
and `sunrise.pragyamitra.com` share one deployment and one code path.
In local development pass `?tenant=dps` or set `DEFAULT_TENANT_SLUG`.

| Method | Route | Auth | Purpose |
|---|---|---|---|
| `GET` | `/api/school/[slug]` | public | Display name, classes, visible fields, enabled features |
| `POST` | `/api/enquiry` | public | Parent submits an enquiry, gets a reference number back |
| `GET` | `/api/enquiry` | admin | List and filter: `status`, `className`, `from`, `to`, `q`, `limit`, `offset` |
| `PATCH` | `/api/enquiry/[id]` | admin | Change `status` and/or `notes` |
| `GET` | `/api/enquiry/export` | admin | CSV of the same filtered set |

```bash
# public: submit an enquiry
curl -X POST https://dps.pragyamitra.com/api/enquiry \
  -H 'content-type: application/json' \
  -d '{"studentName":"आरव शर्मा","phone":"9876543210","className":"5"}'
# -> 201 {"referenceNumber":"PM-DPSX-261203-1042","whatsappSent":true}
```

### Status workflow

```
NEW ──► CONTACTED ──► VISITED ──► ADMITTED
 │           │            │           │
 └───────────┴────────────┴───────────┴──► LOST ──► NEW (reopen)
```

Forward one step at a time, or close to `LOST` from any active state.
Skipping stages and moving backwards are rejected with `422`. A lead can be
reopened from `LOST` to `NEW` deliberately.

### Admin authentication

Session cookie, signed with `AUTH_SECRET` (HMAC-SHA256). Passwords are hashed
with PBKDF2-HMAC-SHA256 at 210,000 iterations through Web Crypto — bcrypt and
argon2 are native modules that do not run on edge runtimes.

```
POST /api/auth/login    { email, password }  -> sets pragya_session
POST /api/auth/logout                        -> clears it
GET  /api/auth/me                            -> { signedIn, role }
```

`requireAdmin()` checks three things on every admin request:

1. the cookie signature is valid and has not expired;
2. **the session's school matches the school in the host** — a principal of
   school A holding a valid cookie cannot read school B by visiting B's
   subdomain. RLS alone would allow that, because the session sets the tenant
   context, so this check is what actually separates them;
3. the user still exists and is still active, so disabling an account takes
   effect immediately instead of when the cookie expires.

The cookie is `HttpOnly`, `SameSite=Lax`, and `Secure` in production. The
payload is signed, not encrypted — never put anything secret in it.

Create the first admin:

```bash
AUTH_SECRET=... npm run user:create -- vidyamandir principal@vidyamandir.test 'a-long-password'
```

Unknown emails still burn the same time as a real verification, so response
timing does not reveal which addresses have accounts.

### WhatsApp

Enquiries are always saved. The notification is best-effort: a failed send is
recorded in `enq_leads.whatsapp_error` and the parent still gets a reference
number, because losing the enquiry is worse than losing the notification.

Set `WHATSAPP_TOKEN` and `WHATSAPP_PHONE_NUMBER_ID` to enable sending. Without
them `whatsappSent` is `false` and nothing breaks. Meta requires an approved
message template for business-initiated messages outside the 24-hour window —
create one before going live.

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
