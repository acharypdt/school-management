# Multiventures product (consolidated source)

यह code पहले अलग repository में था:

- **Repository:** `NavaSanganakah-Multiventures/school-management`
- **Branch:** `main` (merge ke waqt HEAD `f7e666e`)
- **Consolidated on:** 2026-12-15

## इसमें क्या है

| हिस्सा | क्या है |
| --- | --- |
| `app/`, `components/`, `public/` | Next.js 15 static public website (landing, register, reset) |
| `api/` | Hono API (Cloudflare Workers + D1): auth, students, exams, fees, billing, LMS, plugins, admin |
| `plugins/` | Pluggable feature modules (AI Assistant, LMS, AI Report Analyzer) |
| `flutter_apps/school_management_app` | Flutter app: Director, Principal, Teacher, Parent |
| `flutter_apps/super_admin_app` | Flutter app: platform Super Admin |
| `flutter_apps/shared` | Dono Flutter apps ka shared package |
| `db_migrations/` | D1 migrations (idempotent, school_id-scoped) |
| `scripts/`, `wrangler*.toml`, `schools.json` | Provisioning, deploy helpers, tenant registry |

## चलाना

```bash
cd apps/multiventures

# Next.js website
npm install
npm run dev        # next dev
npm run build      # static export -> out/

# Flutter apps (Flutter SDK चाहिए)
cd flutter_apps/school_management_app && flutter pub get && flutter run -d chrome
cd flutter_apps/super_admin_app && flutter pub get && flutter run -d chrome
```

## ज़रूरी बातें

- यह folder **root pnpm workspace से excluded** है (`pnpm-workspace.yaml`): इसका अपना
  `package.json`/`package-lock.json` और `wrangler` setup है, और dependencies
  (Next 15, Hono) root app se अलग versions पर चलती हैं। इसे root scripts नहीं छूते।
- इसका deployment अपने `wrangler.toml` workflows से होता है, root
  `.github/workflows/deploy.yml` (Cloudflare Pages) से नहीं।
- Nested `.github/` workflows GitHub पर नहीं चलते (GitHub सिर्फ repo root के
  `.github/workflows` पढ़ता है)।
- `.env.example` एक contract है; असली secrets कभी commit न करें।
