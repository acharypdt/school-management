# प्रज्ञा मित्र · Pragya Mitra

मल्टी-टेनेंट स्कूल एडमिशन इन्क्वायरी प्लेटफ़ॉर्म।

- **Frontend:** Next.js 15 (static export) → Cloudflare Pages
- **API:** Hono.js → Cloudflare Workers
- **Database:** Neon PostgreSQL + Drizzle ORM
- **Shared domain logic:** `packages/shared` (pure TypeScript, Vitest से टेस्टेड)

## Repository layout

```
apps/
  web/        Next.js dashboard + public admission form (static export)
  api/        Hono Worker, Drizzle schema/repository, migrations, seed
  web-proxy/  Tenant subdomain proxy Worker (*.school.nasven.com → Pages)
  multiventures/  Pragnya Mitra multi-tenant management product: Next.js public
                  website + Hono/D1 API + Flutter apps (apna npm/wrangler setup;
                  root pnpm workspace se excluded — देखें apps/multiventures/SOURCE.md)
packages/
  shared/     Domain types, business engine, Zod schemas, auth helpers
```

## Features

- Public admission inquiry form with per-school feature flags
- JustDial-style schools directory on the bare domain: searchable school cards (name/city/class filters, classes offered, helpline, one-click admission form + WhatsApp) — deep links (`/@handle`) seedha concerned school par khulte hain
- Active announcements strip on the public form page (pinned first, public API se)
- Phone-verified reference-number status lookup
- WhatsApp notification: Cloud API se auto-send (template support), warna `wa.me` link
- Admin email+password login with HttpOnly signed session cookie, server-side revocable sessions (PBKDF2-SHA256 password hash, 100k iterations)
- Per-school lead pipeline, filters, search, notes and CSV export
- Enrolled students module: lead → student conversion (ek lead = ek student), per-school unique admission numbers, class/status/search filters, optimistic-locking edits, audit trail
- Student results: exam/subject marks with derived grade bands (CBSE A1–E) and percentage summaries, phone-verified parent result lookup by admission number
- Exams & assignments: exam entities results se link hote hain (exam delete par link null), type/class filters, optimistic-locking edits
- Timetable: weekly lessons (din × samay × vishay × teacher), teacher link, public class timetable week view
- Parents directory: guardians with per-school unique phones, many-to-many student links (ek bachcha kai abhibhavak, ek abhibhavak kai bachche)
- Fees: class-wise fee structures (amount paisa me, monthly/quarterly/annual/one-time), insert-only payment ledger with auto receipts (refund/adjustment signed entries), aur academic-year dues summary
- Daily attendance: single + bulk class register (upsert/re-mark), date-range history with attendance percentage summary, class day-register view
- Announcements: admin CRUD with audience targeting (ALL/students/parents/staff), pinning and expiry, public active-announcements listing
- Staff directory: per-school unique staff codes, teaching/non-teaching types, subjects/classes assignments, optimistic-locking edits
- Strict tenant isolation by `school_subdomain` on every query
- Platform-token protected onboarding of new schools (no code changes)
- School configuration panel: classes, visible form fields, features

## Local development

### 1. Requirements

- Node.js 20+
- pnpm 10+
- एक Neon PostgreSQL database (या कोई PostgreSQL 15+)

### 2. Install

```bash
pnpm install
```

### 3. Environment

```bash
cp .env.example .env
```

`.env` में भरें:

| Variable | Purpose |
| --- | --- |
| `DATABASE_URL` | Neon pooled connection string (`sslmode=require`) |
| `SESSION_SECRET` | 32+ character random secret for session HMAC |
| `PLATFORM_SETUP_TOKEN` | 16+ character token for creating new schools |
| `NEXT_PUBLIC_API_URL` | API worker URL (local: `http://localhost:8787`) |
| `NEXT_PUBLIC_APP_ORIGIN` | Public web app URL (UI labels aur school links ke liye) |
| `ALLOW_PUBLIC_SIGNUP` | `false` karne par self-service school signup band |
| `SIGNUP_INVITE_CODE` | Set hone par signup ke liye invite code zaroori |
| `MAX_LOGIN_ATTEMPTS` / `LOGIN_LOCK_MINUTES` | Login lockout tuning (default 5 / 15) |
| `NEXT_PUBLIC_TENANT_SUBDOMAINS` | legacy — code me use nahi hota; canonical URL `/@handle` hai |
| `WHATSAPP_TOKEN` / `WHATSAPP_PHONE_NUMBER_ID` | WhatsApp Cloud API (optional; dono set hon tab hi send hota hai) |
| `WHATSAPP_GRAPH_VERSION` | WhatsApp Graph API version (default `v21.0`) |
| `WHATSAPP_TEMPLATE_NAME` / `WHATSAPP_TEMPLATE_LANG` | Approved template — 24-hour window ke bahar zaroori |
| `ZOHO_CPAAS_API_KEY` / `ZOHO_FROM` | Zoho CPaaS email (optional; dono set hon tab hi forgot/reset password mail jaata hai, warna dev stub) |
| `APP_ORIGIN` | Public web origin — password reset links isi par bante hain (`NEXT_PUBLIC_APP_ORIGIN` fallback) |
| `SESSION_COOKIE_DOMAIN` | production me `.school.nasven.com`; localhost par khali chhodein |
| `RATE_LIMIT_WINDOW_MS` / `RATE_LIMIT_MAX` | optional rate-limit tuning |
| `ALLOWED_ORIGINS` | comma-separated allowed browser origins |

Worker local secrets के लिए `apps/api/.dev.vars` भी बना सकते हैं (देखें `apps/api/.dev.vars.example`)।

### 4. Database

```bash
pnpm db:generate     # schema बदलने पर migration generate करें
pnpm db:migrate      # migrations apply करें
```

> Production में कोई demo data seed नहीं होता। नया स्कूल platform token के
> साथ UI/API से बनाएँ, या self-signup चालू हो तो स्कूल खुद अपना tenant
> बना सकता है (email+password चुनकर — password 8+ chars, letter+digit ke saath)।

### 5. Run

```bash
pnpm dev       # Next.js → http://localhost:3000
pnpm dev:api   # Hono Worker → http://localhost:8787
```

`NEXT_PUBLIC_API_URL=http://localhost:8787` सेट करें।

## Tests & checks

```bash
pnpm test          # shared + API + web component tests
pnpm typecheck     # सभी packages
pnpm lint          # web ESLint
pnpm build         # static web export
pnpm --filter @pragya/api build  # API Worker bundle (wrangler dry run)
pnpm smoke         # deployed API par read-only smoke tests
```

`pnpm smoke` deployed API ke against chalta hai (default `https://api.school.nasven.com`).
Override karne ke liye `SMOKE_BASE_URL` aur `SMOKE_ORIGIN` env vars set karein. Ye script
CI deploy ke baad (`smoke-test` job) aur har 15 minute ke uptime check me chalta hai.

API tests fake repository के साथ पूरा HTTP surface cover करते हैं (auth, tenant isolation,
inquiry, lookup, lead updates, CSV, onboarding)। एक migration test PGlite (real PostgreSQL
engine) पर SQL apply करके FK, CHECK और unique constraints validate करता है। Shared tests
business engine और auth helpers cover करते हैं। Web component tests (Vitest + Testing Library,
jsdom) public admission form ka submit/consent/lookup flow aur admin dashboard ke
tenant-scoped lead edits (optimistic-locking version, filters, CSV, load-more) verify karte hain.

## API overview

| Method | Path | Auth | Purpose |
| --- | --- | --- | --- |
| `GET` | `/health` | public | health check |
| `GET` | `/api/health` | public | health + database readiness |
| `GET` | `/api/schools` | public | school switcher metadata (no password/hash) |
| `GET` | `/api/schools/:subdomain` | public | single school metadata |
| `POST` | `/api/schools` | `X-Platform-Admin-Token` | create tenant |
| `POST` | `/api/schools/signup` | public (signup enabled ho to) | self-service school signup |
| `PATCH` | `/api/schools/:subdomain` | session | update own school settings |
| `POST` | `/api/auth/login` | public + rate limit | email+password se HttpOnly session cookie set karein |
| `POST` | `/api/auth/forgot-password` | public | password reset link email karein |
| `POST` | `/api/auth/reset-password` | public (reset token) | naya password set karein |
| `POST` | `/api/auth/change-password` | session | current password se naya password set karein |
| `POST` | `/api/auth/logout` | public | session cookie clear + server-side revoke |
| `GET` | `/api/auth/me` | session | current school session |
| `POST` | `/api/inquiries` | public + rate limit | create admission lead |
| `POST` | `/api/reference-lookup` | public + rate limit | phone-verified status lookup |
| `POST` | `/api/public-results` | public + rate limit | admission number + phone verified results + summary |
| `GET` | `/api/admin/leads` | session | tenant-scoped leads + counts |
| `PATCH` | `/api/admin/leads/:id` | session | status/notes update; optional `expectedVersion` — stale edit 409 |
| `POST` | `/api/admin/leads/:id/convert-to-student` | session | admission lead ko enrolled student me badlo (409 agar pehle se bana hai) |
| `GET` | `/api/admin/leads/export.csv` | session | tenant-scoped CSV export |
| `POST` | `/api/admin/students` | session | naya student; admissionNo optional (server unique banata hai), duplicate par 409 |
| `GET` | `/api/admin/students` | session | class/status/search filters + pagination |
| `GET` | `/api/admin/students/:id` | session | ek student record |
| `PATCH` | `/api/admin/students/:id` | session | fields update; optional `expectedVersion` — stale edit 409 |
| `POST` | `/api/admin/students/:id/results` | session | exam/subject result jodo; grade/percentage auto-derive |
| `GET` | `/api/admin/students/:id/results` | session | results + summary (total, percentage, grade) |
| `PATCH` | `/api/admin/results/:id` | session | marks/subject update; grade recompute |
| `DELETE` | `/api/admin/results/:id` | session | result delete |
| `POST` | `/api/admin/exams` | session | exam/assignment banao (class wise ya saare schools ke liye) |
| `GET` | `/api/admin/exams` | session | type/class/search filters + pagination |
| `GET` | `/api/admin/exams/:id` | session | ek exam |
| `PATCH` | `/api/admin/exams/:id` | session | update; optional `expectedVersion` — stale edit 409 |
| `DELETE` | `/api/admin/exams/:id` | session | exam delete (results ka link null ho jata hai) |
| `POST` | `/api/admin/lessons` | session | timetable lesson banao (teacher link optional, class/time validate) |
| `GET` | `/api/admin/lessons` | session | list — din ke order me, class/day/search filters |
| `GET` | `/api/admin/lessons/:id` | session | ek lesson |
| `PATCH` | `/api/admin/lessons/:id` | session | update; merged samay validate, stale edit 409 |
| `DELETE` | `/api/admin/lessons/:id` | session | lesson delete |
| `GET` | `/api/public/timetable` | public + rate limit | class ka weekly timetable teacher naam ke saath (`?schoolSubdomain=&className=`) |
| `POST` | `/api/admin/parents` | session | naya abhibhavak; phone school me unique (duplicate par 409) |
| `GET` | `/api/admin/parents` | session | search + pagination |
| `GET` | `/api/admin/parents/:id` | session | ek abhibhavak |
| `PATCH` | `/api/admin/parents/:id` | session | update; stale edit 409, duplicate phone 409 |
| `DELETE` | `/api/admin/parents/:id` | session | delete (links cascade, students bache rehte hain) |
| `POST` | `/api/admin/students/:id/parents` | session | student ko abhibhavak se jodo (pehle se juda ho to 409) |
| `GET` | `/api/admin/students/:id/parents` | session | student ke saare abhibhavak |
| `DELETE` | `/api/admin/students/:id/parents/:parentId` | session | link todo |
| `GET` | `/api/admin/parents/:id/students` | session | abhibhavak ke saare bachche |
| `POST` | `/api/admin/fee-structures` | session | class-wise shulk sir banao (amount paisa me; duplicate naam/class/year par 409) |
| `GET` | `/api/admin/fee-structures` | session | class/year/active/search filters + pagination |
| `GET` | `/api/admin/fee-structures/:id` | session | ek shulk sir |
| `PATCH` | `/api/admin/fee-structures/:id` | session | update ya band/chalu (`active`); stale edit 409 |
| `POST` | `/api/admin/students/:id/fee-payments` | session | bhugtan/refund/samajonan ledger entry (insert-only; receipt `RCP-####` auto) |
| `GET` | `/api/admin/students/:id/fee-payments` | session | chhatr ki poori ledger + signed kul |
| `GET` | `/api/admin/fees/dues` | session | dues summary (expected beetey periods se, collected signed kul; `?academicYear=&asOf=&className=`) |
| `POST` | `/api/admin/students/:id/attendance` | session | ek din ki attendance mark (re-mark = update/upsert) |
| `POST` | `/api/admin/attendance/bulk` | session | poori class ka register ek saath; created/updated counts |
| `GET` | `/api/admin/students/:id/attendance` | session | date-range history + summary (percentage sathit) |
| `GET` | `/api/admin/attendance/register` | session | din ka class register (`?date=&className=`) |
| `PATCH` | `/api/admin/attendance/:id` | session | status/notes correction |
| `DELETE` | `/api/admin/attendance/:id` | session | attendance record delete |
| `POST` | `/api/admin/announcements` | session | announcement banao (audience/class/pin/expiry) |
| `GET` | `/api/admin/announcements` | session | list — pinned pehle; `?active=true` sirf chalu wali |
| `GET` | `/api/admin/announcements/:id` | session | ek announcement |
| `PATCH` | `/api/admin/announcements/:id` | session | update; optional `expectedVersion` — stale edit 409 |
| `DELETE` | `/api/admin/announcements/:id` | session | announcement delete |
| `GET` | `/api/public/announcements` | public + rate limit | active announcements (`?schoolSubdomain=&audience=PARENTS|STUDENTS`) |
| `POST` | `/api/admin/staff` | session | naya teacher/staff; code optional (server unique banata hai), duplicate par 409 |
| `GET` | `/api/admin/staff` | session | type/status/search filters + pagination |
| `GET` | `/api/admin/staff/:id` | session | ek staff record |
| `PATCH` | `/api/admin/staff/:id` | session | fields update; optional `expectedVersion` — stale edit 409 |
| `GET` | `/api/admin/audit` | session | tenant-scoped audit trail |
| `GET` | `/api/admin/export.json` | session | tenant-scoped DPDP JSON data export |

## Deployment

### Neon

1. Neon project बनाएँ और pooled connection string लें।
2. Local से migration चलाएँ: `DATABASE_URL=... pnpm db:migrate`.

### Cloudflare Worker (API)

```bash
cd apps/api
pnpm exec wrangler login
pnpm exec wrangler secret put DATABASE_URL
pnpm exec wrangler secret put SESSION_SECRET
pnpm exec wrangler secret put PLATFORM_SETUP_TOKEN
# Optional: Zoho CPaaS (forgot/reset password mail) — ZOHO_CPAAS_API_KEY, ZOHO_FROM
# Optional: WhatsApp auto-send — WHATSAPP_TOKEN, WHATSAPP_PHONE_NUMBER_ID
# (pnpm exec wrangler secret put <NAME>). Na set hon to mail stub mode / wa.me fallback chalta hai.
pnpm exec wrangler deploy
```

`apps/api/wrangler.toml` mein `ALLOWED_ORIGINS` aur `SESSION_COOKIE_DOMAIN` apne domains ke
anusaar badlein. `wrangler.toml` ke `[[routes]]` block me `pattern = "api.school.nasven.com/*"`
aur `zone_name = "nasven.com"` set hai, isliye `wrangler deploy` khud hi DNS record aur TLS
certificate bana deta hai.

### Cloudflare Pages (web)

- Framework preset: **Next.js (Static HTML Export)**
- Root directory: repository root
- Build command: `pnpm --filter @pragya/web build`
- Build output directory: `apps/web/out`
- Environment variable: `NEXT_PUBLIC_API_URL=https://api.school.nasven.com`

`NEXT_PUBLIC_*` values build time पर bake होते हैं, इसलिए API URL बदलने पर frontend फिर से
deploy करें।

### GitHub Actions से automatic deploy

`.github/workflows/deploy.yml` CI सफल होने पर automatically production deploy करता है
(या Actions टैब से manually चलाया जा सकता है)। First deploy से पहले ये secrets जोड़ें:

| Name | Type | Purpose |
| --- | --- | --- |
| `CLOUDFLARE_API_TOKEN` | secret | Workers Scripts + Pages edit permissions |
| `CLOUDFLARE_ACCOUNT_ID` | secret | Cloudflare account ID |
| `DATABASE_URL` | secret | Neon pooled connection string |
| `SESSION_SECRET` | secret | 32+ character HMAC secret |
| `PLATFORM_SETUP_TOKEN` | secret | 16+ character onboarding token |
| `CLOUDFLARE_PAGES_PROJECT` | variable | Pages project name (default: `pragya-mitra-web`) |
| `NEXT_PUBLIC_API_URL` | variable | Public API origin (default: `https://api.school.nasven.com`) |
| `NEXT_PUBLIC_APP_ORIGIN` | variable | Public web origin (default: `https://school.nasven.com`) |
| `ZOHO_CPAAS_API_KEY` | secret (optional) | Zoho CPaaS API key — forgot/reset password mail ke liye |
| `ZOHO_FROM` | secret (optional) | Zoho CPaaS sender email |
| `PAGES_CUSTOM_DOMAIN` | variable (optional) | Pages custom domain (default: `school.nasven.com`) |

Secrets `gh secret set NAME` ya GitHub → Settings → Secrets and variables → Actions se jode ja
sakte hain. Deploy workflow pehle Neon migrations apply karta hai (`pnpm db:migrate`), phir
Worker secrets set karke Worker deploy karta hai aur aant me Pages par frontend deploy karta hai.
Deploy workflow me koi seed input nahi hai aur repo me koi seed script (`db:seed`) maujood
nahi hai — production data platform token ya self-signup se banta hai.
SQL migration idempotent hai (Drizzle migration table ke kaaran), isliye har deploy par chalana
safe hai. Workflow ke bina local se migrate karna ho to `DATABASE_URL=... pnpm db:migrate` chalayein.

Agar aapke domain `school.nasven.com` se alag hain to `apps/api/wrangler.toml` ke `[[routes]]`,
`ALLOWED_ORIGINS`, `SESSION_COOKIE_DOMAIN` aur upar wala `NEXT_PUBLIC_API_URL` badlein.

## Security notes

- password कभी browser या logs में नहीं भेजा जाता; DB में PBKDF2-SHA256 hash (100k iterations) रहता है।
- Session token HMAC-SHA256 signed, HttpOnly cookie में 8 घंटे के लिए; हर token का `jti`
  `sessions` table में registered है। Logout सिर्फ़ उसी device का session revoke करता है,
  password change/reset school के सारे sessions revoke करते हैं — चोरी हुई cookie revoke के
  बाद काम नहीं करती।
- CORS सिर्फ़ configured origins को allow करता है; cookies credentials के साथ भेजे जाते हैं।
- हर lead query `school_subdomain` से scoped है; cross-tenant update 404 देता है।
- Rate limiting production में Cloudflare edge binding (`RATE_LIMITER`, `wrangler.toml` के
  `[[ratelimits]]`) से चलती है, इसलिए limits isolates के बीच shared रहती हैं। Binding न हो
  (local dev) तो Worker per-isolate in-memory limiter पर fallback करता है।
- Public reference lookup ke liye reference number + usi phone number dono zaroori hain.
- `/api/schools` kabhi password ya password hash return nahi karta.
- Naye school ke liye admin password kam se kam 8 akshar ka, letter+digit ke saath hona zaroori hai (schema enforce karta hai).
- Brute-force protection: ek school ke 5 galat password attempts (`MAX_LOGIN_ATTEMPTS`) par account
  15 minute ke liye lock ho jata hai (`LOGIN_LOCK_MINUTES`); lock DB me `locked_until` column se
  rehta hai, isliye Worker restart se nahi hatta. Lock ke dauraan 429 + `Retry-After` milta hai.

## Notes

- यह app पूरी तरह client-rendered है और static export के रूप में deploy होती है; API अलग
  Worker पर चलता है।
- Android ARM64 पर `workerd` का prebuilt binary नहीं है, इसलिए स्थानीय `wrangler` build/deploy
  Linux/CI runner पर करें। `pnpm build` से पहले web build स्थानीय रूप से verify हो सकता है;
  API bundle के लिए CI workflow शामिल है।
