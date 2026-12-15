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

## Status
- [x] **Milestone 1 — Schema**: Postgres DDL generated (`db_migrations_postgres/`) और
      PGlite पर validate हुआ।
- [x] **Milestone 2 — Adapter**: `api/lib/pg-d1.ts` (`MiniD1` surface) + PGlite integration
      test (`api/lib/pg-d1.test.ts`); `getDB`/`getDBFromEnv` अब `DATABASE_URL` को
      प्राथमिकता देते हैं। PR #44 में merge (2026-12-15)।
- [x] **Milestone 3 — SQL cleanup**: `INSERT OR ...`/`datetime()` sites बदले गए
      (PR #44 में); adapter का पूरा surface `MiniD1` है, कोई `.raw()`/`.values()`
      D1-call नहीं बचा।
- [ ] **Milestone 4 — Wiring**: `wrangler.toml`/`wrangler.admin.toml` से `[[d1_databases]]`
      हटाना, `DATABASE_URL` secret, D1 migration steps की जगह
      `scripts/migrate-postgres.ts`; provisioning scripts और verify harnesses को
      Postgres पर shift करना। *(wrangler + deploy workflows हो गए;
      provisioning scripts और D1 harnesses जानबूझकर legacy रखे हैं —
      dedicated-Worker provisioning को shared-Postgres tenancy में बदलना
      अलग redesign है।)*
- [ ] **Milestone 5 — Verification + Deploy**: CI में Postgres service के साथ
      typecheck, Next build और adapter/API tests; फिर MV Worker + Pages deploy।
- [ ] **Milestone 6 — Flutter**: source रखें; Flutter SDK वाली machine/CI पर tests और web build।

## दिशा
Data layer पहले से `pg-d1` पर है; अब wiring को D1 से हटाकर Postgres पर लाना बाकी है।

## जो चीज़ें user से चाहिए होंगी (जब वहाँ पहुँचें)
- MV production Worker के secrets (`AUTH_SECRET`, `RAZORPAY_*`, `FCM_*`, `GEMINI_API_KEY`,
  `PLATFORM_*`, आदि) और Cloudflare deploy credentials। इनके बिना code पूरा हो सकता है
  पर production deploy नहीं।
- Flutter SDK वाली machine/runner (इस Android environment में Flutter नहीं है)।

## Rules
- Root app का deploy और behaviour नहीं टूटेगा।
- MV folder root pnpm workspace से excluded रहेगा (अपना npm/wrangler toolchain)।
- कोई भी secret commit नहीं होगा।
