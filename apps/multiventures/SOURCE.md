# Multiventures product (consolidated source)

यह code पहले अलग repository में था:

- **Repository:** `NavaSanganakah-Multiventures/school-management`
- **Branch:** `main` (merge ke waqt HEAD `f7e666e`)
- **Consolidated on:** 2026-12-15

## इसमें क्या है

| हिस्सा | क्या है |
| --- | --- |
| `app/`, `components/`, `public/` | Next.js 15 static public website (landing, register, reset) |
| `api/` | Hono API (Cloudflare Worker): auth, students, exams, fees, billing, LMS, plugins, admin — data layer अब **Postgres (Neon)** है, D1 नहीं (`api/lib/pg-d1.ts` adapter) |
| `plugins/` | Pluggable feature modules (AI Assistant, LMS, AI Report Analyzer) |
| `flutter_apps/school_management_app` | Flutter app: Director, Principal, Teacher, Parent |
| `flutter_apps/super_admin_app` | Flutter app: platform Super Admin |
| `flutter_apps/shared` | Dono Flutter apps ka shared package |
| `db_migrations_postgres/` | Postgres DDL (generated from D1 migrations' final schema) |
| `db_migrations/` | Original D1 migrations — historical reference |
| `scripts/`, `wrangler*.toml`, `schools.json` | Provisioning, deploy helpers, tenant registry |

## चलाना

```bash
# Repo root se (workspace member hai, ek hi lockfile):
pnpm --filter @pragya/multiventures dev
pnpm --filter @pragya/multiventures build    # Next static export -> out/
pnpm --filter @pragya/multiventures test     # adapter tests (PGlite)

# Flutter apps (Flutter SDK चाहिए)
cd apps/multiventures/flutter_apps/school_management_app && flutter pub get && flutter run -d chrome
cd apps/multiventures/flutter_apps/super_admin_app && flutter pub get && flutter run -d chrome
```

## ज़रूरी बातें

- यह folder **root pnpm workspace का हिस्सा** है (एक lockfile, PR #44 से);
  अपना `package-lock.json` अब नहीं है। Dependencies (Next 15, Hono) root app se
  alag versions par chalti hain, lekin install root se hota hai।
- Data layer **Cloudflare D1 नहीं, Neon Postgres** है — और database **एक ही**
  है: root app वाली Neon database (`DATABASE_URL`)। MV के tables उसी में हैं;
  टकराने वाले `students`/`exams` merged superset tables हैं (दोनों apps के
  columns एक ही table में), इसलिए data भी एक ही जगह रहता है।
- Deployment **repo-root** `.github/workflows/multiventures-deploy.yml`
  (manual dispatch) se hota hai — nested `.github/workflows/` GitHub par nahi
  chalte, woh sirf reference hain।
- `.env.example` एक contract है; असली secrets कभी commit न करें।
- Consolidation plan aur remaining milestones:
  `docs/MULTIVENTURES-CONSOLIDATION-PLAN.md` (repo root)।
