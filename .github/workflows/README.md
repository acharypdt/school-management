# Workflows

| Workflow | Trigger | Needs secrets | What it proves |
|---|---|---|---|
| `ci.yml` | every push and pull request | no | Typecheck, lint, build, and the full test suite against a throwaway Postgres |
| `verify-neon.yml` | manual | yes | The same migrations and tests against the real Neon branch |

## Why CI runs its own Postgres

The isolation tests assert that row-level security actually blocks a
cross-tenant read. Mocking the database would prove nothing, so `ci.yml` starts
a real `postgres` service container. That means those tests run on every push
**without any secret**, and a broken RLS policy fails the build immediately.

Two guards run before the tests:

- every tenant table has RLS both **enabled** and **forced**;
- `pragya_app` does not have `BYPASSRLS` — if it did, every policy would be
  silently void.

## Secrets for `verify-neon.yml`

Add these under **Settings → Secrets and variables → Actions**. Create an
`environment` called `neon` too, so the real database can require a manual
approval.

| Secret | What it is |
|---|---|
| `MIGRATION_DATABASE_URL` | Neon **direct** connection string for the owner role. Migrations need it to create roles and policies. |
| `DATABASE_URL` | Neon **pooled** connection string (host contains `-pooler`) for the `pragya_app` role. |
| `AUTH_SECRET` | At least 32 characters. `openssl rand -base64 48` |

Use a **dedicated Neon branch** for this, never the production branch. The
workflow runs migrations, so it changes the schema of whatever it points at.
