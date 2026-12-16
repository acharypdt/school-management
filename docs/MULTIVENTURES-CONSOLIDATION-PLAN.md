# Multiventures को इस repo में merge करने की योजना (Postgres पर)

Status: **production live — ek hi domain family (2026-12-16)** · शुरू: 2026-12-15 ·
Deploy runs: `49569761975` (platform+admin+schools), `49689497415` (single-domain),
`49678679836`/`49688411570` (unified API + proxy fix)

## लक्ष्य
`NavaSanganakah-Multiventures/school-management` का पूरा code इस repo में एक जगह रहे
(Next.js web + Hono API + Flutter apps) और उसका data layer **Cloudflare D1 नहीं,
हमारा Neon Postgres** हो। Style और design हमारे current repo के हिसाब से रहे।

## मौजूदा स्थिति (facts)
- MV API: ~36k lines, 192 routes, 507 `db.prepare(...)` call sites, 5 `db.batch(...)`.
- सारा DB access **एक ही accessor** से: `getDB(c)` → `MiniD1`
  (`apps/multiventures/api/db.ts`), यानी एक adapter से पूरा data layer बदला जा सकता है।
- 42 D1 migrations → final schema: 58 tables, 127 indexes, 33 CHECK constraints,
  कोई view/trigger/composite PK/composite FK नहीं। सिर्फ 3 tables में seed data है।
- D1/SQLite-specific SQL code में कम है: `INSERT OR IGNORE/REPLACE` (14), `datetime('now')` (3)।
- हमारे Postgres DB में root app के 16 tables हैं; `students` और `exams` नाम टकराते हैं,
  इसलिए दोनों को **एक ही database (root Neon) में merged superset tables** के रूप
  में रखा गया है — data preserved, कोई table drop नहीं (2026-12-15 decision)।

## Architecture (target)
| हिस्सा | कहाँ चलेगा |
| --- | --- |
| MV API (Hono) | MV का अपना Cloudflare Worker (जैसा पहले था) |
| MV public website (Next.js static export) | Cloudflare Pages, उसी Worker के assets |
| MV Flutter apps | Source इस repo में; build अपने CI से |
| Database | Neon Postgres (root app वाली **एक ही database**) — MV tables उसी में; `students`/`exams` merged superset |
| Root app | पहले जैसा: Next.js Pages + Hono/Neon API Worker |

## Status
- [x] **Milestone 1 — Schema**: Postgres DDL generated (`db_migrations_postgres/`) और
      PGlite पर validate हुआ।
- [x] **Milestone 2 — Adapter**: `api/lib/pg-d1.ts` (`MiniD1` surface) + PGlite integration
      test (`api/lib/pg-d1.test.ts`); `getDB`/`getDBFromEnv` अब `DATABASE_URL` को
      प्राथमिकता देते हैं। PR #44 में merge (2026-12-15)।
- [x] **Milestone 3 — SQL cleanup**: `INSERT OR ...`/`datetime()` sites बदले गए
      (PR #44 में); adapter का पूरा surface `MiniD1` है, कोई `.raw()`/`.values()`
      D1-call नहीं बचा।
- [x] **Milestone 4 — Wiring**: `wrangler.toml`/`wrangler.admin.toml` से `[[d1_databases]]`
      हटे, `DATABASE_URL` secret wiring हुआ, D1 migration steps की जगह
      `scripts/migrate-postgres.ts` (PR #45)। Dedicated schools भी shared-Postgres
      model पर आए (PR #51): generator से D1/KV हटे, `deploy-dedicated.mjs` अब
      `DATABASE_URL` secrets-file में डालता है। *(Legacy `provision-school.mjs`
      और D1 verify harnesses (`test:d1`) जानबूझकर reference के रूप में रखे हैं —
      production path में इस्तेमाल नहीं होते।)*
- [x] **Milestone 5 — Verification + Deploy**: root CI में MV typecheck/test/lint/build;
      repo-root manual workflow `multiventures-deploy.yml` से platform
      (pragnya.nasven.com), admin (admin.pragnya.nasven.com) और 7 dedicated school
      Workers production में deploy हुए — सभी `/api/health` smoke पास (2026-12-15)।
- [x] **Milestone 6 — Flutter**: दोनों apps का source इस repo में है; CI/deploy
      workflow Flutter web builds करता है (super_admin + school_management)।

## दिशा
पूरा consolidation production में live है। बचा हुआ (optional hardening):
legacy D1 scripts/harnesses की सफ़ाई, और MV के अपने secrets
(`RAZORPAY_*`, `FCM_*`, `GEMINI_API_KEY`, `PLATFORM_ADMIN_*`) set करना —
इनके बिना payments/push/AI features degraded रहेंगे, बाकी सब चलता है।

## जो चीज़ें user से चाहिए होंगी (जब वहाँ पहुँचें)
- MV production Worker के secrets (`AUTH_SECRET`, `RAZORPAY_*`, `FCM_*`, `GEMINI_API_KEY`,
  `PLATFORM_*`, आदि) और Cloudflare deploy credentials। इनके बिना code पूरा हो सकता है
  पर production deploy नहीं।
- Flutter SDK वाली machine/runner (इस Android environment में Flutter नहीं है)।

## Rules
- Root app का deploy और behaviour नहीं टूटेगा।
- MV folder root pnpm workspace से excluded रहेगा (अपना npm/wrangler toolchain)।
- कोई भी secret commit नहीं होगा।
