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
packages/
  shared/     Domain types, business engine, Zod schemas, auth helpers
```

## Features

- Public admission inquiry form with per-school feature flags
- Phone-verified reference-number status lookup
- WhatsApp notification: Cloud API se auto-send (template support), warna `wa.me` link
- Admin login with HttpOnly signed session cookie (PBKDF2 PIN hash)
- Per-school lead pipeline, filters, search, notes and CSV export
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
| `NEXT_PUBLIC_TENANT_SUBDOMAINS` | `true` karne par school links `sub.school.nasven.com` par jaate hain (wildcard TLS cert chahiye) |
| `WHATSAPP_TOKEN` / `WHATSAPP_PHONE_NUMBER_ID` | WhatsApp Cloud API (optional; dono set hon tab hi send hota hai) |
| `WHATSAPP_TEMPLATE_NAME` / `WHATSAPP_TEMPLATE_LANG` | Approved template — 24-hour window ke bahar zaroori |
| `SESSION_COOKIE_DOMAIN` | production me `.school.nasven.com`; localhost par khali chhodein |
| `RATE_LIMIT_WINDOW_MS` / `RATE_LIMIT_MAX` | optional rate-limit tuning |
| `ALLOWED_ORIGINS` | comma-separated allowed browser origins |

Worker local secrets के लिए `apps/api/.dev.vars` भी बना सकते हैं (देखें `apps/api/.dev.vars.example`)।

### 4. Database

```bash
pnpm db:generate     # schema बदलने पर migration generate करें
pnpm db:migrate      # migrations apply करें
pnpm db:seed         # optional demo schools + leads
```

Demo seed के बाद उपलब्ध स्कूल:

| Subdomain | Demo PIN |
| --- | --- |
| `vidyamandir` | `1234` |
| `sunrise` | `5678` |
| `takshashila` | `9012` |

> Production में seed न चलाएँ। नया स्कूल प्लेटफ़ॉर्म टोकन के साथ UI/API से बनाएँ।

### 5. Run

```bash
pnpm dev       # Next.js → http://localhost:3000
pnpm dev:api   # Hono Worker → http://localhost:8787
```

`NEXT_PUBLIC_API_URL=http://localhost:8787` सेट करें।

## Tests & checks

```bash
pnpm test          # shared + API tests
pnpm typecheck     # सभी packages
pnpm lint          # web ESLint
pnpm build         # API bundle + static web export
pnpm smoke         # deployed API par read-only smoke tests
```

`pnpm smoke` deployed API ke against chalta hai (default `https://api.school.nasven.com`).
Override karne ke liye `SMOKE_BASE_URL` aur `SMOKE_ORIGIN` env vars set karein. Ye script
CI deploy ke baad (`smoke-test` job) aur har 15 minute ke uptime check me chalta hai.

API tests fake repository के साथ पूरा HTTP surface cover करते हैं (auth, tenant isolation,
inquiry, lookup, lead updates, CSV, onboarding)। एक migration test PGlite (real PostgreSQL
engine) पर SQL apply करके FK, CHECK और unique constraints validate करता है। Shared tests
business engine और auth helpers cover करते हैं।

## API overview

| Method | Path | Auth | Purpose |
| --- | --- | --- | --- |
| `GET` | `/health` | public | health check |
| `GET` | `/api/schools` | public | school switcher metadata (no PIN/hash) |
| `GET` | `/api/schools/:subdomain` | public | single school metadata |
| `POST` | `/api/schools` | `X-Platform-Admin-Token` | create tenant |
| `PATCH` | `/api/schools/:subdomain` | session | update own school settings |
| `POST` | `/api/auth/login` | public + rate limit | set HttpOnly session cookie |
| `POST` | `/api/auth/logout` | public | clear session cookie |
| `GET` | `/api/auth/me` | session | current school session |
| `POST` | `/api/inquiries` | public + rate limit | create admission lead |
| `POST` | `/api/reference-lookup` | public + rate limit | phone-verified status lookup |
| `GET` | `/api/admin/leads` | session | tenant-scoped leads + counts |
| `PATCH` | `/api/admin/leads/:id` | session | status/notes update |
| `GET` | `/api/admin/leads/export.csv` | session | tenant-scoped CSV export |

## Deployment

### Neon

1. Neon project बनाएँ और pooled connection string लें।
2. Local से migration चलाएँ: `DATABASE_URL=... pnpm db:migrate`.
3. चाहें तो demo data: `DATABASE_URL=... pnpm db:seed` (केवल demo/staging).

### Cloudflare Worker (API)

```bash
cd apps/api
pnpm exec wrangler login
pnpm exec wrangler secret put DATABASE_URL
pnpm exec wrangler secret put SESSION_SECRET
pnpm exec wrangler secret put PLATFORM_SETUP_TOKEN
pnpm exec wrangler deploy
```

`apps/api/wrangler.toml` mein `ALLOWED_ORIGINS` aur `SESSION_COOKIE_DOMAIN` apne domains ke
anusaar badlein. `wrangler.toml` ke `[[routes]]` block me `custom_domain = true` ke saath
`api.school.nasven.com` set hai, isliye `wrangler deploy` khud hi DNS record aur TLS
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
| `PAGES_CUSTOM_DOMAIN` | variable (optional) | Pages custom domain (default: `school.nasven.com`) |

Secrets `gh secret set NAME` ya GitHub → Settings → Secrets and variables → Actions se jode ja
sakte hain. Deploy workflow pehle Neon migrations apply karta hai (`pnpm db:migrate`), phir
Worker secrets set karke Worker deploy karta hai aur aant me Pages par frontend deploy karta hai.
Manual run par `seed_demo` input tick karne se demo schools + sample leads seed ho jate hain
(`pnpm db:seed` idempotent hai, dobara chalane par kuch nahi badalta).
SQL migration idempotent hai (Drizzle migration table ke kaaran), isliye har deploy par chalana
safe hai. Workflow ke bina local se migrate karna ho to `DATABASE_URL=... pnpm db:migrate` chalayein.

Agar aapke domain `school.nasven.com` se alag hain to `apps/api/wrangler.toml` ke `[[routes]]`,
`ALLOWED_ORIGINS`, `SESSION_COOKIE_DOMAIN` aur upar wala `NEXT_PUBLIC_API_URL` badlein.

## Security notes

- PIN कभी browser या logs में नहीं भेजा जाता; DB में PBKDF2-SHA256 hash (150k iterations) रहता है।
- Session token HMAC-SHA256 signed, HttpOnly cookie में 8 घंटे के लिए।
- CORS सिर्फ़ configured origins को allow करता है; cookies credentials के साथ भेजे जाते हैं।
- हर lead query `school_subdomain` से scoped है; cross-tenant update 404 देता है।
- Rate limiting per Worker isolate in-memory है। उच्च traffic production के लिए Cloudflare
  Rate Limiting binding या Durable Object based limiter उपयोग करें।
- Public reference lookup ke liye reference number + usi phone number dono zaroori hain.
- `/api/schools` kabhi `adminPin`/`adminPinHash` return nahi karta.
- Naye school ke liye admin PIN kam se kam 6 akshar ka hona zaroori hai (schema enforce karta hai).
- Brute-force protection: ek school ke 5 galat PIN attempts (`MAX_LOGIN_ATTEMPTS`) par account
  15 minute ke liye lock ho jata hai (`LOGIN_LOCK_MINUTES`); lock DB me `locked_until` column se
  rehta hai, isliye Worker restart se nahi hatta. Lock ke dauraan 429 + `Retry-After` milta hai.

## Notes

- यह app पूरी तरह client-rendered है और static export के रूप में deploy होती है; API अलग
  Worker पर चलता है।
- Android ARM64 पर `workerd` का prebuilt binary नहीं है, इसलिए स्थानीय `wrangler` build/deploy
  Linux/CI runner पर करें। `pnpm build` से पहले web build स्थानीय रूप से verify हो सकता है;
  API bundle के लिए CI workflow शामिल है।
