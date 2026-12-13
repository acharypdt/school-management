# Pragya Mitra — Authentication & Roles Design (Draft v1)

> **Status:** Design only. Is PR me koi code change nahi hai — sirf `docs/AUTH-DESIGN.md`.
> **Branch:** `feat/auth-design-doc` → `main` (base `6be6300`).
> **Scope:** School-scoped multi-role auth (school_admin, staff, teacher, parent, student) ka production-grade design, jise koi bhi agent seedha implement kar sake.
> **Non-goals:** Platform-level admin (abhi `PLATFORM_SETUP_TOKEN` header se chalta hai) ka redesign, billing/fees implementation, MFA (future), SSO.

---

## 0. Document map

| # | Section | Kya cover karta hai |
|---|---|---|
| 1 | Current state analysis | Abhi ka auth kya hai, limitations |
| 2 | Target model | Roles, permissions matrix, authorization principles |
| 3 | DB design | Draft DDL, links, tenant scoping, optional multi-role |
| 4 | Password hashing on Workers | Options + final recommendation + params |
| 5 | Session design | Cookies, expiry/renewal, rotation, logout, CSRF, rate limit |
| 6 | Provisioning flows | Bootstrap, staff invite, parent phone-claim, student login |
| 7 | Frontend impact | Auth gate, nav, localStorage, backward compat |
| 8 | Migration path | Phases, rollout, rollback |
| 9 | Security checklist | Authz, isolation tests, audit, secrets |
| 10 | Open questions | User se confirm karne wale |

---

## 1. Current state analysis

### 1.1 Kya hai (code-grounded)

Source of truth: `apps/api/src/app.ts`, `apps/api/src/middleware/session.ts`, `apps/api/src/db/schema.ts`, `packages/shared/src/auth.ts`, `apps/web/components/admin-auth-gate.tsx`, `apps/web/lib/api-client.ts`, `apps/web/app/page.tsx`.

- **Single auth model:** har school ka ek admin account. Identity `schools` table me hi hai:
  - `adminEmail` (globally unique — `schools_admin_email_key`),
  - `adminPasswordHash` (nullable; purane PIN-era schools ke liye null),
  - `adminPinHash` (legacy, migration window).
- **Login route:** `POST /api/auth/login` (`app.ts` ~422). Email se `getSchoolByEmail`, PBKDF2 verify, per-school brute-force lock (`failedLoginAttempts`, `lockedUntil`), audit `auth.login`, phir `startSession`.
- **Session:** signed JWT (HS256, `@pragya/shared` `createSessionToken`/`verifySessionToken`) + server-side row in `sessions` table (jti = PK). TTL `SESSION_TTL_SECONDS = 8 * 60 * 60` (8h). Cookie `pm_session`, HttpOnly, Secure (https ya domain set), SameSite = domain set ? `None` : `Lax`.
- **Middleware:** `createRequireSession(repository)` (`session.ts`) har request par token verify + `sessions` row check (revoked/expired/tenant match). `/api/admin/*` par `requireSession` lagta hai (`app.ts` ~796).
- **Tenant isolation:** session payload me `sub` (school id) + `subdomain`; har admin route `requireSessionSchool(repository, session.sub, session.subdomain)` se school verify karta hai. Cross-school patch par `TENANT_ISOLATION_VIOLATION`.
- **Password reset:** forgot/reset token (SHA-256 hash stored, single-use, 1h), email via Zoho/console stub. Reset par `revokeSchoolSessions` (saare devices logout).
- **Change password:** current password verify, update, revoke all school sessions, naya session issue (current device logged-in rehta hai).
- **Frontend:** `apps/web/app/page.tsx` `sessionSchool` state (from `/api/auth/me`), `authenticatedSchoolSubdomain = sessionSchool?.subdomain ?? null`. Har panel `isAuthenticated = authenticatedSchoolSubdomain === school.subdomain`. `AdminAuthGate` email+password form. localStorage keys sirf `pragya_mitra_active_subdomain_v2` + `pragya_mitra_lang_v2` (`STORAGE_KEYS`). Koi token client-side store nahi hota — cookie only.
- **Public (unauth) flows:** `/api/public-results` (admissionNo + phone match — parent phone-verified lookup), `/api/reference-lookup`, `/api/public/announcements`, `/api/public/timetable`. Rate-limited.
- **Audit:** `auditLogs` table, actor string `admin:${subdomain}` (no user id).
- **Rate limit:** Cloudflare Rate Limiting binding (IP-keyed) + in-memory fallback; scopes: platform, signup, login, forgot, reset, inquiry, lookup, result-lookup, announcements, timetable.
- **Hashing:** WebCrypto PBKDF2-SHA256, 100k iterations, 16-byte salt, 256-bit output (`packages/shared/src/auth.ts`).

### 1.2 Limitations (jo design solve karega)

1. **Ek hi admin per school** — `schools.adminEmail` globally unique; staff/teacher/parent/student login possible nahi.
2. **No identity table** — `staff_members` aur `parents` sirf data records hain, auth identity nahi. `students` bhi.
3. **No role concept in session** — `SessionPayload.role` literal `'school_admin'`; authorization = "logged-in admin of this school". Koi role-based gating nahi.
4. **Audit actor coarse** — `admin:${subdomain}`; kaunsa user action kiya pata nahi.
5. **No invitations** — admin naya staff/parent account kaise banaye, koi flow nahi.
6. **Parent access = anonymous phone lookup only** — no persistent parent session, no multi-child dashboard, no attendance/results history beyond one lookup.
7. **Student access none** — parent ke through ya public timetable only.
8. **Session management minimal** — device list, "logout all devices" (sirf password change/reset par), session metadata nahi.
9. **No per-user lockout** — lockout school-level hai (admin email par). Multi-user par per-account lockout chahiye.
10. **No role-based nav** — frontend sab panels ko same boolean se gate karta hai.

---

## 2. Target model

### 2.1 Roles (final recommendation)

| Role | Kaun | Kya kar sakta hai (high level) |
|---|---|---|
| `school_admin` | Principal/owner (signup se banta hai) | School ka poora control: settings, users/invites, staff, students, parents, leads, results, attendance, exams, timetable, announcements, audit, export, fees (future). |
| `staff` | Office/admin staff | Students, parents, leads, attendance, announcements read/write; results read; settings read; **no** user/role management, staff management, fees config. |
| `teacher` | Teaching staff (staff_members se link) | Apni assigned classes/subjects: attendance mark, results enter, timetable read/write (apne lessons), students read. Announcements read. |
| `parent` | Guardian (parents se link) | Apne linked bachchon ka: results, attendance, announcements, timetable read-only. Fees pay/view (future). |
| `student` | Enrolled student (students se link) | Apna: results, attendance, timetable, announcements read-only. (Optional, Phase 4.) |

**Not in scope (abhi):** `platform_admin` as session — abhi `PLATFORM_SETUP_TOKEN` header se chalta hai; future me alag platform console. `accountant` role — fees module aane par decide (open question §10).

**Principle:** deny-by-default. Har route explicit role allow-list. Tenant isolation (school_subdomain) har query par.

### 2.2 Permission matrix (modules × roles)

Legend: `R` read, `W` create/update, `D` delete, `A` admin/config, `-` no access. Scope notes in brackets.

| Module / Route group | school_admin | staff | teacher | parent | student |
|---|---|---|---|---|---|
| School settings (`/api/schools/:subdomain`) | R W | R | R | R (public info) | R |
| Users & invites (`/api/admin/users/*`) | A | - | - | - | - |
| Audit log (`/api/admin/audit`) | R | - | - | - | - |
| Data export (`/api/admin/export.*`) | A | - | - | - | - |
| Leads (`/api/admin/leads`) | R W D | R W | - | - | - |
| Students (`/api/admin/students`) | R W D | R W | R (assigned classes) | - (own child via parent portal) | - (self via student portal) |
| Results (`/api/admin/.../results`) | R W D | R | R W (assigned) | R (own children) | R (self) |
| Attendance (`/api/admin/.../attendance`) | R W D | R W | R W (assigned classes) | R (own children) | R (self) |
| Announcements (`/api/admin/announcements`) | R W D | R W | R W (class-scoped) | R (public+targeted) | R (public+targeted) |
| Staff (`/api/admin/staff`) | R W D | R | R (self profile) | - | - |
| Exams (`/api/admin/exams`) | R W D | R W | R W (assigned) | R | R |
| Timetable/Lessons (`/api/admin/lessons`) | R W D | R W | R W (assigned) | R | R |
| Parents (`/api/admin/parents`) | R W D | R W | R (linked) | R (self profile) | - |
| Fees (future) | A | R W | - | R (pay/view own) | R (view own) |

**Resource-level rules (must enforce in repository/app layer, not just route):**
- `teacher`: sirf `staff_members.classesAssigned` / `subjectsTaught` ke andar ka data read/write. Class list app layer se filter.
- `parent`: sirf `student_parents` se linked students.
- `student`: sirf apna record (`users.student_id`).
- `staff`: school-wide read/write jahan matrix me W hai (no class restriction).

### 2.3 Authorization principles

1. **Route-level allow-list:** middleware `requireRole(...roles)` session ke effective roles check kare. Deny → 403 `FORBIDDEN`.
2. **Tenant first:** `requireSessionSchool` jaisa check har protected route par (abhi admin par hai; all roles par extend).
3. **Resource-level second:** repository methods school_subdomain + (class/parent/student) filter.
4. **Never trust client role** — role session token + DB user se aata hai, request body se nahi.
5. **Audit har write par** — actor = `user:${userId}` (role snapshot included).

### 2.4 Multi-role decision

**Recommendation:** MVP me **single primary role per user** (`users.role`). Multi-role rare hai (e.g. teacher jo admin bhi ho) — uske liye admin alag account bana sakta hai ya role change. Ye current `SessionPayload.role` model se closest hai aur middleware simple rehta hai.

**Optional extension:** `user_roles` junction (§3.3) Phase 2+ me add kar sakte hain bina `users` drop kiye (effective roles = primary ∪ assignments). Migration non-breaking (additive). Decision gate: jab first real multi-role requirement aaye.

---

## 3. DB design (draft DDL)

> Style: Neon Postgres, Drizzle migrations (`apps/api/migrations/`). Neeche SQL migration-style blocks hain. Sab tables `school_subdomain` FK ke saath (tenant scoping). Additive migrations — purane columns (`schools.adminEmail` etc.) Phase 1 me retain (rollback safety).

### 3.1 `users` (per-school identity)

```sql
-- Phase 1 migration (additive)
CREATE TABLE "users" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "school_subdomain" text NOT NULL
    REFERENCES "public"."schools"("subdomain") ON DELETE CASCADE ON UPDATE CASCADE,
  -- identity: at least one of email/phone must be set (app layer enforce + check)
  "email" text,
  "phone" text,
  "password_hash" text,            -- null = password not set yet (invite/reset flow)
  "full_name" text NOT NULL,
  "role" text NOT NULL
    CHECK ("role" IN ('school_admin','staff','teacher','parent','student')),
  "status" text NOT NULL DEFAULT 'ACTIVE'
    CHECK ("status" IN ('ACTIVE','INVITED','SUSPENDED','DELETED')),
  -- links to domain records (nullable, role ke hisaab se)
  "staff_member_id" uuid REFERENCES "public"."staff_members"("id") ON DELETE SET NULL,
  "parent_id" uuid REFERENCES "public"."parents"("id") ON DELETE SET NULL,
  "student_id" uuid REFERENCES "public"."students"("id") ON DELETE SET NULL,
  -- per-account brute force (schools wale columns jaisa)
  "failed_login_attempts" integer NOT NULL DEFAULT 0,
  "locked_until" timestamp with time zone,
  "password_changed_at" timestamp with time zone,
  "last_login_at" timestamp with time zone,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT "users_identity_present"
    CHECK ("email" IS NOT NULL OR "phone" IS NOT NULL)
);

CREATE UNIQUE INDEX "users_school_email_key"
  ON "users" ("school_subdomain", lower("email"))
  WHERE "email" IS NOT NULL;
CREATE UNIQUE INDEX "users_school_phone_key"
  ON "users" ("school_subdomain", "phone")
  WHERE "phone" IS NOT NULL;
CREATE INDEX "users_school_role_idx" ON "users" ("school_subdomain", "role");
CREATE INDEX "users_staff_member_idx" ON "users" ("staff_member_id") WHERE "staff_member_id" IS NOT NULL;
CREATE INDEX "users_parent_idx" ON "users" ("parent_id") WHERE "parent_id" IS NOT NULL;
CREATE INDEX "users_student_idx" ON "users" ("student_id") WHERE "student_id" IS NOT NULL;
```

**Identity uniqueness note:** login hamesha school context ke saath hota hai (active subdomain / selected school), isliye email/phone uniqueness per-school kaafi hai. Global uniqueness (current admin email) ko Phase 1 me relax kar sakte hain ya retain kar sakte hain — open question §10.4.

### 3.2 `sessions` — extend existing table (all roles)

```sql
-- Extend existing sessions table (additive, nullable for migration window)
ALTER TABLE "sessions" ADD COLUMN "user_id" uuid REFERENCES "public"."users"("id") ON DELETE CASCADE;
ALTER TABLE "sessions" ADD COLUMN "role" text;                 -- snapshot at login (audit/debug)
ALTER TABLE "sessions" ADD COLUMN "user_agent" text;
ALTER TABLE "sessions" ADD COLUMN "ip" text;
ALTER TABLE "sessions" ADD COLUMN "last_seen_at" timestamp with time zone;

CREATE INDEX "sessions_user_idx" ON "sessions" ("user_id") WHERE "user_id" IS NOT NULL;
CREATE INDEX "sessions_user_active_idx"
  ON "sessions" ("user_id", "expires_at")
  WHERE "revoked_at" IS NULL;
```

**Tradeoff — sessions DB vs KV:** §5.7.

Phase 1 backfill:
```sql
-- Backfill one admin user per existing school, then link sessions
INSERT INTO users (school_subdomain, email, password_hash, full_name, role, status, password_changed_at)
SELECT s.subdomain, s.admin_email, s.admin_password_hash, s.display_name_hi, 'school_admin', 'ACTIVE', now()
FROM schools s
WHERE s.admin_password_hash IS NOT NULL
ON CONFLICT DO NOTHING;

-- Link sessions created before user_id existed: resolve via school's admin user
UPDATE sessions se
SET user_id = u.id, role = 'school_admin'
FROM users u
WHERE se.user_id IS NULL
  AND u.school_subdomain = se.school_subdomain
  AND u.role = 'school_admin';
```

Phase 1 end state: `sessions.user_id` NOT NULL enforce (later migration) — tab tak nullable for safety.

### 3.3 `user_roles` (optional multi-role extension)

```sql
-- OPTIONAL: only if multi-role needed (Phase 2+). Additive.
CREATE TABLE "user_roles" (
  "user_id" uuid NOT NULL REFERENCES "public"."users"("id") ON DELETE CASCADE,
  "role" text NOT NULL
    CHECK ("role" IN ('school_admin','staff','teacher','parent','student')),
  "granted_by" uuid REFERENCES "public"."users"("id") ON DELETE SET NULL,
  "granted_at" timestamp with time zone DEFAULT now() NOT NULL,
  PRIMARY KEY ("user_id", "role")
);
CREATE INDEX "user_roles_role_idx" ON "user_roles" ("role");
```

If adopted: `users.role` becomes "primary role" (cached) ya drop karke `user_roles` authoritative. Recommendation: keep `users.role` as primary for fast session load; `user_roles` only additional. Effective roles = `{primary} ∪ assignments`.

### 3.4 `invitations`

```sql
CREATE TABLE "invitations" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "school_subdomain" text NOT NULL
    REFERENCES "public"."schools"("subdomain") ON DELETE CASCADE ON UPDATE CASCADE,
  "invited_by_user_id" uuid NOT NULL REFERENCES "public"."users"("id") ON DELETE CASCADE,
  "email" text,
  "phone" text,
  "role" text NOT NULL
    CHECK ("role" IN ('school_admin','staff','teacher','parent','student')),
  "staff_member_id" uuid REFERENCES "public"."staff_members"("id") ON DELETE SET NULL,
  "parent_id" uuid REFERENCES "public"."parents"("id") ON DELETE SET NULL,
  "student_id" uuid REFERENCES "public"."students"("id") ON DELETE SET NULL,
  "token_hash" text NOT NULL,
  "expires_at" timestamp with time zone NOT NULL,
  "accepted_at" timestamp with time zone,
  "accepted_user_id" uuid REFERENCES "public"."users"("id") ON DELETE SET NULL,
  "revoked_at" timestamp with time zone,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT "invitations_identity_present"
    CHECK ("email" IS NOT NULL OR "phone" IS NOT NULL),
  CONSTRAINT "invitations_token_hash_key" UNIQUE ("token_hash")
);

CREATE INDEX "invitations_school_created_idx" ON "invitations" ("school_subdomain", "created_at");
CREATE INDEX "invitations_pending_idx"
  ON "invitations" ("school_subdomain", "expires_at")
  WHERE "accepted_at" IS NULL AND "revoked_at" IS NULL;
```

Token handling: plaintext sirf email/SMS me; DB me `hashResetToken`-style SHA-256. Single-use (`accepted_at` set). Expiry 7 days (invite) / 1h (password reset).

### 3.5 Links to existing tables (alter)

```sql
-- Staff ↔ user (1:1 optional)
ALTER TABLE "staff_members" ADD COLUMN "user_id" uuid REFERENCES "public"."users"("id") ON DELETE SET NULL;
CREATE UNIQUE INDEX "staff_members_user_id_key" ON "staff_members" ("user_id") WHERE "user_id" IS NOT NULL;

-- Parent ↔ user (1:1 optional)
ALTER TABLE "parents" ADD COLUMN "user_id" uuid REFERENCES "public"."users"("id") ON DELETE SET NULL;
CREATE UNIQUE INDEX "parents_user_id_key" ON "parents" ("user_id") WHERE "user_id" IS NOT NULL;

-- Student ↔ user (1:1 optional, Phase 4)
ALTER TABLE "students" ADD COLUMN "user_id" uuid REFERENCES "public"."users"("id") ON DELETE SET NULL;
CREATE UNIQUE INDEX "students_user_id_key" ON "students" ("user_id") WHERE "user_id" IS NOT NULL;
```

### 3.6 Audit trail extension

```sql
ALTER TABLE "audit_logs" ADD COLUMN "actor_user_id" uuid REFERENCES "public"."users"("id") ON DELETE SET NULL;
ALTER TABLE "audit_logs" ADD COLUMN "actor_role" text;
CREATE INDEX "audit_logs_actor_user_idx" ON "audit_logs" ("actor_user_id") WHERE "actor_user_id" IS NOT NULL;
```

Backfill not possible for old rows (actor string only); leave null. New rows populate both `actor` (legacy string) and `actor_user_id`/`actor_role`.

### 3.7 Tenant scoping rules (every table)

- Har domain table (`students`, `staff_members`, `parents`, `leads`, `exams`, `lessons`, `announcements`, `attendance_records`, `student_results`, `audit_logs`, `users`, `sessions`, `invitations`) par `school_subdomain NOT NULL` + FK to `schools.subdomain` (cascade).
- Har query repository me `WHERE school_subdomain = ?` mandatory. Code review checklist: koi bhi `findById` bina school_subdomain ke nahi.
- Cross-tenant test: user A ka token se school B ka resource → 403/404 (prefer 404 to avoid enumeration for parent/student; admin ke liye 403 OK).

---

## 4. Password hashing on Cloudflare Workers

### 4.1 Constraints

- Cloudflare Workers me Node native modules (bcrypt, argon2 native) bundle nahi hote. WebCrypto (`crypto.subtle`) available hai.
- Workers CPU time limited; heavy KDF (argon2/scrypt pure-JS) request timeout risk.
- Current code already WebCrypto PBKDF2 100k se chal raha hai (production). So baseline proven.

### 4.2 Options compare

| Option | Workers compat | Strength | Cost/CPU | Verdict |
|---|---|---|---|---|
| WebCrypto PBKDF2-SHA256, 100k | Native, proven | Good (brute-force resistant for 8+ char) | ~low (current baseline) | **Recommended** |
| WebCrypto PBKDF2, 600k (cap) | Native | Stronger | 6x CPU, risk timeout | Only if CPU budget allow; not default |
| `@noble/hashes` scrypt/argon2 (pure JS) | Bundle OK but CPU heavy | Stronger (memory-hard) | High; may exceed Worker CPU limit | Not for request path; offline/Node scripts only |
| bcrypt (`bcryptjs` pure JS) | Bundle OK | Good | Moderate | Redundant; PBKDF2 already there |
| Native bcrypt (node) | Not bundleable | — | — | Reject |

### 4.3 Final recommendation

- **Algorithm:** PBKDF2-HMAC-SHA256 via WebCrypto (`crypto.subtle`).
- **Iterations:** `100_000` (Workers max portable; current `PBKDF2_ITERATIONS`). Do not raise in Worker request path without load test.
- **Salt:** 16 bytes (128-bit), `crypto.getRandomValues`, per-password unique.
- **Output:** 256 bits (32 bytes).
- **Stored format:** `pbkdf2_sha256$<iterations>$<salt_b64url>$<hash_b64url>` (current). Iterations stored → future bump possible without breaking old hashes (verify uses stored count with cap).
- **Verify cap:** `10_000 ≤ iterations ≤ 600_000` (current `MAX_VERIFY_ITERATIONS`) — tampered DB row se DoS rokta hai.
- **Constant-time compare:** `constantTimeEqual` (current).
- **Pepper:** **No pepper in MVP.** Reason: pepper rotation invalidates all passwords; DB leak defense already via salt+iterations; secrets rotation complexity. If later needed, use versioned format `pbkdf2_sha256$v2$...` with `APP_PASSWORD_PEPPER` env and rehash on login (open question §10.6).
- **Password policy:** min 8 chars, at least 1 letter + 1 digit (current reset UI). Admin/staff same; parent/student min 6? Recommend 8 uniform (open question). Common password deny-list (top 1000) optional Phase 2.
- **Rehash on login:** if stored iterations < current target, verify then rehash silently (forward compatibility). Current code doesn't; add in implementation.

---

## 5. Session design

### 5.1 Cookie flags (current + recommended)

Current `setSessionCookie` (`session.ts`):
- `httpOnly: true`
- `secure: isHttps || Boolean(domain)` (cross-domain par hamesha Secure)
- `sameSite: domain ? 'None' : 'Lax'`
- `domain: domain || undefined`
- `path: '/'`
- `maxAge: SESSION_TTL_SECONDS`

Recommendation:
- Keep `HttpOnly`, `Secure` (production always https). Dev local http allowed only when no domain.
- `SameSite`: default `Lax` for same-registrable-domain deploy. Cross-origin (web on Pages, api on Workers different domain) par `None` + `Secure` (current domain mode). 
- Add `__Host-` prefix only if no domain + Secure (hardening, but cookie name change → migration; open question).
- `Path=/`.

### 5.2 Expiry & sliding renewal

- Current: absolute 8h, no sliding.
- Recommendation:
  - `school_admin` / `staff` / `teacher`: 8h absolute, sliding renewal on activity (max session lifetime 24h).
  - `parent` / `student`: 12h absolute, sliding renewal (max 7 days) — convenience for parents.
  - Sliding renewal: har authenticated request par agar `last_seen_at` > 30 min purana hai to `sessions.expires_at` += TTL (capped by max lifetime). Update `last_seen_at`. Reduces DB writes.
  - Absolute max lifetime stored as `sessions.created_at + maxLifetime`; renewal never exceed.
- Open question §10.5 (single TTL vs role-based).

### 5.3 Rotation on login

- Har login par naya `jti` (current `startSession` already). 
- **Session fixation protection:** login success par purana cookie (agar koi) ignore; naya token issue. Already.
- Do **not** revoke other sessions on normal login (multi-device). Password change/reset par revoke all (current). 
- Optional: "login from new device" audit entry.

### 5.4 Logout

- `POST /api/auth/logout` — single session revoke (current, by jti). Cookie delete.
- `POST /api/auth/logout-all` — revoke all sessions of current user (`WHERE user_id = ? AND revoked_at IS NULL`). New endpoint needed.
- Password change/reset → revoke all user sessions + issue new (current behavior for school; extend to user).
- Account suspend/delete → revoke all sessions.

### 5.5 CSRF strategy

Current defenses: SameSite=Lax (POST cross-site blocked) + `originGuard` (Origin check) + CORS. 

Recommendation:
- **Same-origin/same-registrable-domain deploy (default):** SameSite=Lax + originGuard sufficient. No CSRF token needed for cookie-authenticated POST. Custom header `X-Requested-With` optional extra.
- **Cross-origin deploy (domain set, SameSite=None):** SameSite=None cookies are sent cross-site → CSRF risk. Add **double-submit CSRF token**: server sets non-HttpOnly `pm_csrf` cookie + requires `X-CSRF-Token` header matching on state-changing requests. Or require custom header `X-Pragya-Client: 1` (browsers don't allow cross-origin custom headers without preflight; CORS restricts origins). Since `corsMiddleware` already allow-lists origins, custom header + CORS preflight is effective. Recommend: for cross-origin mode, require `X-Requested-With: fetch` (or app-specific) on all state-changing API calls; reject if missing. Simpler than CSRF token and already partially there via originGuard.
- Document: never use GET for state changes (already POST/PATCH/DELETE).

### 5.6 Rate limiting login

Current: IP-based CF binding + per-school account lock (DB columns on schools). 

For multi-user:
- **Per-account lockout** moves to `users` (`failedLoginAttempts`, `lockedUntil`) — same logic as current `recordLoginFailure`/`resetLoginFailures`, but keyed by `user.id`.
- **Per-IP rate limit** via CF binding stays (key `${scope}:${clientKey(c)}`), scope `login`. 
- **Per-(IP+account) composite** optional: key `login:${ip}:${email}` to slow distributed credential stuffing. Recommend add as second CF binding key (same binding, different key string) — cheap.
- **Enumeration prevention:** unknown user → dummy PBKDF2 verify (current `DUMMY_PASSWORD_HASH`), generic `INVALID_CREDENTIALS`, same timing. For multi-user, dummy verify on no-match.
- **Login lock message** generic (no "account locked" vs "bad password" distinction beyond existing). Keep current behavior.
- **Durable Objects** for stricter global counters: not needed; CF binding + DB lock enough. Mention as future if abuse.

### 5.7 Session storage tradeoff (DB vs KV)

| | DB (Neon Postgres) — current | Cloudflare KV |
|---|---|---|
| Revocation | Instant, transactional | Eventual consistency; revoke lag |
| Per-user session list | Easy SQL | Manual index |
| Latency | DB round-trip (already there) | Edge-fast |
| Cost/ops | One store | Extra binding |
| Auto-expiry | Manual cleanup job | Native TTL |

**Recommendation:** Keep **DB sessions**. Reasons: revocation correctness (logout/password change) matters more than edge latency; DB already in path; simpler ops. Optional: KV cache of "session valid?" with 60s TTL for hot path — only if latency SLO demands; adds invalidation complexity. Not in MVP.

---

## 6. Provisioning flows

### 6.1 (a) School bootstrap (pahla admin)

Current: `POST /api/schools/signup` (self-service, invite code optional) aur `POST /api/schools` (platform token). `createTenant` creates school with `adminPasswordHash`; `startSession` issues admin session. 

**Target (Phase 1):** signup/platform create ke baad:
1. Create `schools` row (as now).
2. Create `users` row: `role='school_admin'`, `email=adminEmail`, `password_hash=adminPasswordHash`, `full_name=displayName`, `status='ACTIVE'`.
3. `startSession` uses `user.id` as `sub`, `roles=['school_admin']`; insert `sessions` row with `user_id`.
4. Return school + (optionally) user summary.

**Migration for existing schools:** backfill user per school (§3.2). Existing admin sessions revoked on deploy (one-time re-login) OR dual-verify old tokens. Recommendation: revoke all sessions on Phase 1 deploy (clean cutover, simpler). Notify users via banner.

### 6.2 (b) Admin invites staff

New endpoints (Phase 2):
- `POST /api/admin/users/invites` (school_admin) body `{ email?, phone?, role, staffMemberId? }`.
  - Validate role in {staff, teacher} (admin cannot invite admin? open question — recommend school_admin only via platform/bootstrap; invites for staff/teacher/parent/student).
  - Create `invitations` row with token (SHA-256 hash), expiry 7 days.
  - Send email/SMS with accept link `{APP_ORIGIN}/accept-invite?token=...`.
  - Audit `user.invited`.
- `POST /api/auth/accept-invite` body `{ token, password, fullName? }`.
  - Verify token hash, not expired/used/revoked.
  - Create `users` row (role from invitation, status ACTIVE), link `staff_member_id` if provided.
  - If no staff_member_id and role teacher/staff, optionally create `staff_members` record (open question: admin pre-creates staff then invites vs invite creates staff). Recommend: admin pre-creates staff record, then "enable login" sends invite linking it — keeps staff directory authoritative.
  - Mark invitation accepted, audit `user.invite_accepted`.
  - Issue session.
- `POST /api/admin/users/invites/:id/revoke` (school_admin) — set revoked_at.
- `GET /api/admin/users` (school_admin) — list users + invitations.

### 6.3 (c) Parent phone-verified account (compatible with `/api/public-results`)

Existing: `/api/public-results` admissionNo + phone match → returns results, no session.

**Target (Phase 3):** keep public-results as anonymous lookup (backward compat). Add parent portal:

Option A (recommended, lower friction): **Self-claim with phone verification + password set.**
1. Parent opens "Parent login" → "Create account".
2. Enters school subdomain + admissionNo + phone (same as public-results verification).
3. Server verifies student exists + phone matches + (optionally) links to `parents` record (by phone).
4. If no `parents` record, create one from student's parentName/phone (or require admin to have created parent). Recommend: require admin-created parent link for data integrity; self-claim only if `parents` record exists with matching phone.
5. Send OTP to phone (requires SMS provider) OR allow immediate password set after verification (current trust level). 
   - **MVP (Phase 3a):** immediate password set after phone+admission match (same trust as public-results; no SMS cost). 
   - **Hardened (Phase 3b):** OTP via SMS provider (open question).
6. Create `users` row role=parent, link `parent_id`, `student` link via `student_parents`.
7. Parent logs in with phone+password; portal shows all linked children (via `student_parents`).

**Compatibility:** `/api/public-results` unchanged. Parent portal is separate (`/api/parent/*` routes) requiring session with role parent. Parent can still use anonymous lookup.

**Resource scoping:** `/api/parent/children`, `/api/parent/children/:studentId/results`, `/api/parent/children/:studentId/attendance`, `/api/parent/announcements`. Server resolves allowed studentIds from `student_parents` where `parent_id = user.parent_id`.

### 6.4 (d) Student login (optional, Phase 4)

- Recommend **defer** unless school demands. Minors + credential management burden.
- If enabled: admin creates student user (or invite) with role=student, link `student_id`. Credentials: school-provided username (admissionNo) + password set by admin or parent. 
- Access only own results/attendance/timetable/announcements. No write.
- Alternative: students access via parent portal only (recommended default).

---

## 7. Frontend impact

### 7.1 Auth model shift

Current: `sessionSchool: PublicSchool | null`, `authenticatedSchoolSubdomain`. Panels gate on subdomain equality.

Target: introduce `AuthSession`:
```ts
interface AuthSession {
  user: { id: string; fullName: string; role: Role; roles: Role[] };
  school: PublicSchool;
}
```
- `currentSession()` (`api-client.ts`) calls `/api/auth/me` → returns `{ user, school }` (new response shape; keep `school` for backward compat).
- `authenticatedSchoolSubdomain` becomes `authSession?.school.subdomain ?? null`; `userRole = authSession?.user.role`.
- Panels receive `userRole` (or `authSession`) instead of just boolean; gate features by role + subdomain.

### 7.2 Role-aware nav / gate

- `AdminAuthGate` → generic `AuthGate` with `allowedRoles: Role[]` prop. Show login if no session or role not allowed.
- Nav visibility: each panel registered with `minRole`/`roles`. Example:
  - Leads, Settings, Users, Audit, Export → school_admin (staff? leads R/W for staff but nav show if role in {school_admin,staff}).
  - Students/Parents/Attendance/Results → school_admin, staff, teacher.
  - Staff/Exams/Timetable → school_admin, staff, teacher (write) / others read.
- Read-only mode for parent/student portals: separate route/layout, not admin nav.

### 7.3 localStorage keys

Current keys (v2): `pragya_mitra_active_subdomain_v2`, `pragya_mitra_lang_v2`.

Recommendation:
- **Keep existing keys** (backward compatible). No rename.
- Add only if needed: `pragya_mitra_active_role_v1` (optional; role can be derived from session). Prefer deriving from session to avoid stale.
- **One-time migration OK?** Yes: Phase 1 can invalidate all sessions (force re-login). localStorage keys unaffected. No client data migration required. Document in release notes.
- Do not store tokens/roles in localStorage (XSS risk) — session is HttpOnly cookie.

### 7.4 API client changes (implementation note)

- `login(email,password)` → returns `{ user, school }`. Keep `school` field for compat.
- Add `loginPhone(phone,password)` (parent/student) and `acceptInvite`, `logoutAll`, `listUsers`, `createInvite`.
- `currentSession()` parses user if present; if old response (school only), treat as school_admin (transitional). Implementation can handle both.

---

## 8. Migration path (phases)

### Phase 1 — Users table + admin migrate (no auth break)

**Goal:** admin auth moves from `schools` to `users`, but existing admin experience unchanged.

Steps:
1. DB migration: create `users`; alter `sessions` add `user_id`/`role` (nullable); alter `audit_logs` add actor fields; backfill users + sessions (§3.2).
2. Code: signup/platform create user; login looks up `users` by (school, email) with role school_admin; fallback to `schools.adminPasswordHash` if no user (safety during rollout); session payload `roles`.
3. Keep `schools.adminEmail/adminPasswordHash` columns (do not drop) for rollback.
4. Deploy API → deploy web. On deploy, optionally revoke all sessions (force re-login) — recommended for clean cutover.
5. Rollback: revert code; DB additive columns/tables remain (old code ignores). No data loss.

**Risk:** old `SessionPayload.role` literal check in `verifySessionToken` (`candidate.role !== 'school_admin'`). New payload uses `roles: Role[]`. Need update shared auth to accept both during transition or version token. Recommendation: update `SessionPayload` to `roles: Role[]` and `role` (primary) in Phase 1; verify requires `roles` includes session's primary. Old tokens (role only) fail → force re-login (acceptable). Document.

### Phase 2 — Staff logins + invites + authorization

Steps:
1. DB: `invitations`, `user_roles` (optional), alter staff/parents/students add `user_id`.
2. Code: invite endpoints, accept-invite, `/api/admin/users`, role middleware, permission matrix enforcement, teacher class scoping.
3. Frontend: role-aware nav, `AuthGate` allowedRoles, admin user management screen.
4. Migrate existing staff: admin can "enable login" per staff member (creates invite).
5. Rollback: revert code; invites/users tables remain empty/unused.

### Phase 3 — Parent portal

Steps:
1. Parent claim flow (§6.3) with anonymous public-results retained.
2. New `/api/parent/*` routes + frontend parent layout.
3. Link `parents.user_id`.
4. Rollback: revert; parent users remain (harmless).

### Phase 4 — Student login (optional)

Steps:
1. Enable only if school opts in (feature flag `features.studentLogin`).
2. Admin creates student users; student portal read-only.
3. Rollback: disable flag.

### Rollout notes (all phases)

- DB migration first (additive), then API deploy, then web deploy.
- Feature flags to gate new flows (`features.staffLogin`, `features.parentPortal`, `features.studentLogin`) default false; enable per school.
- Monitor: login error rates, 403 rates, session count.
- Rollback is code-revert only; DB stays additive (old code ignores new tables/columns). Never drop columns in same phase.

---

## 9. Security checklist

**Authentication**
- [ ] Password hashing per §4 (PBKDF2 100k, salt, constant-time).
- [ ] Login generic errors + timing equalization (dummy hash) for unknown users.
- [ ] Per-account lockout on `users` (not school) + per-IP CF rate limit.
- [ ] Secure/HttpOnly/SameSite cookies per §5.1.
- [ ] Session row check every request (revocation works).

**Authorization**
- [ ] Every protected route has `requireSession` + `requireRole(allow-list)`.
- [ ] Tenant isolation: `school_subdomain` match on session vs resource.
- [ ] Resource-level scoping: teacher classes, parent linked students, student self.
- [ ] Deny-by-default; new routes must declare roles.

**Tenant isolation tests (must add)**
- [ ] User of school A cannot read/write school B students/leads/results/attendance/announcements/staff/parents/exams/lessons.
- [ ] Parent cannot read another child's results even same school.
- [ ] Teacher cannot mark attendance for unassigned class.
- [ ] Cross-tenant session token (tampered subdomain) rejected.

**Audit**
- [ ] `actor` + `actor_user_id` + `actor_role` on every write.
- [ ] Login/logout/password change/invite accept audited.
- [ ] Audit log read restricted to school_admin.

**Secrets & rotation**
- [ ] `SESSION_SECRET` rotation plan: rotate secret → all JWT invalid → force re-login; announce.
- [ ] `PLATFORM_SETUP_TOKEN` rotation: update secret + redeploy; old token stops working.
- [ ] `DATABASE_URL` rotation via Neon.
- [ ] Password pepper (if added later) versioned in hash format.
- [ ] No secrets in logs; `ALLOW_EMAIL_STUB_LOG` false in prod.

**Data protection**
- [ ] Password hashes never in exports/audit details.
- [ ] DPDP export includes user list? Decide (privacy). Recommend include user ids/roles but not hashes.
- [ ] Account deletion → cascade sessions/invites; anonymize audit actor? Keep audit (compliance) but mark user deleted.

**Frontend**
- [ ] No token/role in localStorage.
- [ ] Role-based nav hide, but server is authority.
- [ ] CSRF per §5.5 for cross-origin mode.

---

## 10. Open questions (user se confirm)

1. **Roles list final?** Kya `accountant` alag role chahiye fees module ke liye, ya school_admin hi manage kare? (§2.1)
2. **Multi-role MVP me?** Single primary role (recommended) ya from day 1 `user_roles` junction? (§2.4)
3. **Parent auth method:** password set after phone+admission verification (MVP) vs SMS OTP (hardened). SMS provider available/cost? (§6.3)
4. **Student login at all?** Parent portal enough, ya students ko apna portal? Age/privacy. (§6.4)
5. **Session TTL:** single 8h all roles (simpler) vs role-based (admin 8h, parent 12h+sliding). (§5.2)
6. **Email uniqueness:** global (current) vs per-school for users? Multi-school same email possible? (§3.1)
7. **Invites:** admin pre-creates staff record then "enable login" (recommended) vs invite creates staff record. (§6.2)
8. **Cross-origin deploy:** web + api same registrable domain (Lax, no CSRF token) vs separate domains (None + custom header). Current `SESSION_COOKIE_DOMAIN` optional. (§5.1/§5.5)
9. **Old session cutover:** Phase 1 par sab sessions revoke (force re-login) vs dual-verify old tokens. (§8 Phase 1)
10. **Cookie name hardening:** `__Host-` prefix adopt karna hai? (name change → migration). (§5.1)
11. **Password policy:** min 8 uniform (recommended) vs parent/student min 6. (§4.3)
12. **Platform admin:** session-based platform console kab? Abhi token header OK. (§1)

---

## Appendix A — Files read (current state)

- `apps/api/src/app.ts` (auth routes, admin routes, middleware usage, audit actor)
- `apps/api/src/middleware/session.ts` (cookie flags, session store interface, TTL)
- `apps/api/src/db/schema.ts` (schools, sessions, password_resets, staff, parents, students, audit_logs)
- `apps/api/src/db/repository.ts` (session store, school lookup by email, parent phone lookup patterns)
- `packages/shared/src/auth.ts` (PBKDF2, JWT session token create/verify)
- `apps/web/components/admin-auth-gate.tsx` (login UX)
- `apps/web/lib/api-client.ts` (cookie-based requests, login/logout/currentSession)
- `apps/web/app/page.tsx` (`STORAGE_KEYS`, authenticatedSchoolSubdomain)
- `apps/api/migrations/0014_*.sql` (latest migration style)
- `.github/workflows/ci.yml`, `.github/workflows/deploy.yml` (CI/CD, secrets, migrate step)
- `.env.example` (env vars)

## Appendix B — ASCII: login + session flow (target)

```
Browser (web)                API (Worker)                DB (Neon)
   |  POST /auth/login         |                           |
   |  {email,password}         |                           |
   |-------------------------->|  find user by school+email |
   |                           |-------------------------->|
   |                           |  verify PBKDF2            |
   |                           |  lockout check            |
   |                           |  create jti               |
   |                           |  insert sessions row      |
   |                           |-------------------------->|
   |  Set-Cookie: pm_session   |                           |
   |<--------------------------|                           |
   |                           |                           |
   |  GET /admin/students      |                           |
   |  Cookie: pm_session       |                           |
   |-------------------------->|  verify JWT               |
   |                           |  findSession(jti)         |
   |                           |-------------------------->|
   |                           |  load user + roles        |
   |                           |  requireRole + tenant     |
   |                           |  query students           |
   |                           |-------------------------->|
   |  200 {students}           |                           |
   |<--------------------------|                           |
```

## Appendix C — ASCII: invite flow

```
school_admin UI  --POST /admin/users/invites-->  API  --insert--> invitations(token_hash, expiry)
                                                    |
                                                    +-- email/SMS link --> invitee
invitee browser  --POST /auth/accept-invite-->  API  --verify token--> create users row (role)
                                                    --link staff_member_id-->
                                                    --issue session-->
```

---

*End of design document. Implementation ke liye pehle §10 open questions resolve karo, phir Phase 1 se start.*
