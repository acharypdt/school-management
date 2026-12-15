# Multiventures को इस repo में merge करने की योजना (Postgres पर)

Status: **in progress** · शुरू: 2026-12-15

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
  इसलिए MV tables को उसी Postgres server पर अलग database **`pragnya`** में रखा जाएगा (root DB untouched)।

## Architecture (target)
| हिस्सा | कहाँ चलेगा |
| --- | --- |
| MV API (Hono) | MV का अपना Cloudflare Worker (जैसा पहले था) |
| MV public website (Next.js static export) | Cloudflare Pages, उसी Worker के assets |
| MV Flutter apps | Source इस repo में; build अपने CI से |
| Database | Neon Postgres (हमारा), schema `pragnya` |
| Root app | पहले जैसा: Next.js Pages + Hono/Neon API Worker |

## Milestones
1. **Schema Translation** (यह commit): SQLite migrations से final schema निकालकर
   Postgres DDL generate करना (`apps/multiventures/db_migrations_postgres/`),
   generator: `apps/multiventures/scripts/generate-postgres-schema.py`।
   - TEXT/TIMESTAMP/INTEGER/REAL/BOOLEAN/DECIMAL types map
   - PK, UNIQUE, FK (ON DELETE सहित), CHECK, indexes
   - seed rows (plugins, report_card_templates, subscription_plans)
2. **Postgres Adapter**: `api/lib/pg-d1.ts` में `MiniD1` implementation
   (`prepare/bind/first/all/run/batch`, `.meta.changes` compatibility) और
   `getDB(c)` को `c.env.DB` (D1) की जगह Postgres connection पर लगाना।
3. **SQL cleanup**: `INSERT OR IGNORE/REPLACE` → `ON CONFLICT`, `datetime('now')` → `now()`।
4. **Tooling/wiring**: `wrangler.toml` से `[[d1_databases]]` हटाना, `DATABASE_URL` binding;
   D1 migration की जगह Postgres migration script; deploy workflows और
   verification harnesses को D1 से Postgres पर shift करना।
5. **Verification**: CI में Postgres service के साथ typecheck, Next build और
   adapter/API integration tests; फिर Worker + Pages deploy।
6. **Flutter**: source रखें; Flutter SDK वाली machine/CI पर tests और web build।

## जो चीज़ें user से चाहिए होंगी (जब वहाँ पहुँचें)
- MV production Worker के secrets (`AUTH_SECRET`, `RAZORPAY_*`, `FCM_*`, `GEMINI_API_KEY`,
  `PLATFORM_*`, आदि) और Cloudflare deploy credentials। इनके बिना code पूरा हो सकता है
  पर production deploy नहीं।
- Flutter SDK वाली machine/runner (इस Android environment में Flutter नहीं है)।

## Rules
- Root app का deploy और behaviour नहीं टूटेगा।
- MV folder root pnpm workspace से excluded रहेगा (अपना npm/wrangler toolchain)।
- कोई भी secret commit नहीं होगा।
