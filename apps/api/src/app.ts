import { Hono } from 'hono';
import { secureHeaders } from 'hono/secure-headers';
import { getCookie } from 'hono/cookie';
import type { Context } from 'hono';
import {
  createAdmissionLead,
  createSessionToken,
  exportLeadsToCsv,
  filterSchoolLeads,
  generateResetToken,
  hashPassword,
  hashResetToken,
  normalizeSubdomain,
  registerSchoolByConfig,
  summarizeAttendance,
  summarizeResults,
  toPublicSchool,
  toDateKey,
  verifyPassword,
  verifySessionToken,
  type AdmissionLead,
  type CreateLeadInput,
  type NewSchoolConfigInput,
  type RegisterSchoolApiInput,
  type SchoolConfig,
  type SchoolStudent,
} from '@pragya/shared';
import {
  announcementQuerySchema,
  attendanceQuerySchema,
  bulkAttendanceSchema,
  changePasswordSchema,
  createAnnouncementSchema,
  createAttendanceSchema,
  createExamSchema,
  createFeePaymentSchema,
  createFeeStructureSchema,
  createLeadSchema,
  createLessonSchema,
  createParentSchema,
  createResultSchema,
  createStaffSchema,
  createStudentSchema,
  examQuerySchema,
  feeDuesQuerySchema,
  feeStructureQuerySchema,
  forgotPasswordSchema,
  isoDateSchema,
  leadQuerySchema,
  parentQuerySchema,
  lessonQuerySchema,
  linkParentSchema,
  loginSchema,
  publicResultLookupSchema,
  referenceLookupSchema,
  registerSchoolSchema,
  resetPasswordSchema,
  signupSchema,
  staffQuerySchema,
  studentQuerySchema,
  updateAnnouncementSchema,
  updateAttendanceSchema,
  updateExamSchema,
  updateFeeStructureSchema,
  updateLeadSchema,
  updateLessonSchema,
  updateParentSchema,
  updateResultSchema,
  updateStaffSchema,
  updateSchoolSchema,
  updateStudentSchema,
} from '@pragya/shared';
import { createDb } from './db/client';
import {
  DrizzleRepository,
  AnnouncementConflictError,
  DuplicateAdmissionError,
  DuplicateFeeStructureError,
  DuplicatePhoneError,
  DuplicateReceiptError,
  DuplicateReferenceError,
  DuplicateStaffCodeError,
  ExamConflictError,
  FeeStructureConflictError,
  isUniqueViolation,
  LeadConflictError,
  LessonConflictError,
  ParentConflictError,
  StaffConflictError,
  StudentConflictError,
  toSchoolConfig,
  type Repository,
  type SchoolRecord,
} from './db/repository';
import type { Env } from './env';
import { validateEnv } from './env';
import { AppError, handleError, jsonError } from './lib/errors';
import { createRateLimiter, clientKey } from './lib/rate-limit';
import { corsMiddleware, originGuard } from './lib/cors';
import { createWhatsAppClient, type WhatsAppClient } from './lib/whatsapp';
import {
  buildResetUrl,
  createConsoleEmailClient,
  createEmailClient,
  type EmailClient,
} from './lib/email';
import type { RateLimitBinding } from './lib/rate-limit';
import {
  createRequireSession,
  deleteSessionCookie,
  SESSION_COOKIE,
  SESSION_TTL_SECONDS,
  setSessionCookie,
  type AppEnv,
} from './middleware/session';

const MAX_REFERENCE_ATTEMPTS = 6;

// Valid-format PBKDF2 hash that never matches any password. Used only to burn
// the same CPU time on unknown-email logins (timing side-channel defense).
const DUMMY_PASSWORD_HASH =
  'pbkdf2_sha256$100000$AAECAwQFBgcICQoLDA0ODw$AAECAwQFBgcICQoLDA0ODxAREhMUFRYXGBkaGxwdHh8';

const PASSWORD_RESET_TTL_MS = 60 * 60 * 1000;

export interface AppOptions {
  /** Tests ya custom transport ke liye override; null = WhatsApp band. */
  whatsapp?: WhatsAppClient | null;
  /** Tests ke liye override; undefined = env se banao (Zoho ya console stub). */
  email?: EmailClient;
}

/**
 * Password badalne ke baad saare sessions revoke karo — ek baar retry ke saath.
 * neon-http par interactive transaction nahi hota, isliye order + retry hi
 * available suraksha hai: password pehle badalta hai, revoke uske baad turant
 * (aur fail par ek retry) — warna chori hua session reset ke baad bhi chal sakta tha.
 */
async function revokeAllSchoolSessions(
  repository: Repository,
  subdomain: string,
  context: string
): Promise<void> {
  try {
    await repository.revokeSchoolSessions(subdomain);
  } catch (firstError) {
    console.error(`[${context}] revokeSchoolSessions pehli baar fail, retry kar rahe hain:`, firstError);
    try {
      await repository.revokeSchoolSessions(subdomain);
    } catch (secondError) {
      console.error(`[${context}] revokeSchoolSessions retry ke baad bhi fail:`, secondError);
    }
  }
}

export function createApp(env: Env, injectedRepository?: Repository, options?: AppOptions) {
  const warnings = validateEnv(env);
  if (warnings.length > 0) console.warn('API configuration warnings:', warnings);

  const repository =
    injectedRepository ??
    new DrizzleRepository(
      createDb(env.DATABASE_URL || 'postgresql://invalid:invalid@localhost:5432/invalid')
    );

  // Har protected route par signed token + server-side session row dono check
  // hote hain (logout/password-change se revocation turant asar karti hai).
  const requireSession = createRequireSession(repository);

  const rateLimiter = createRateLimiter({
    windowMs: numericEnv(env.RATE_LIMIT_WINDOW_MS, 60_000),
    max: numericEnv(env.RATE_LIMIT_MAX, 30),
  });

  // Per-account brute-force protection (IP rate limit ke upar).
  const maxLoginAttempts = numericEnv(env.MAX_LOGIN_ATTEMPTS, 5);
  const loginLockMs = numericEnv(env.LOGIN_LOCK_MINUTES, 15) * 60_000;

  const whatsapp = options?.whatsapp === undefined ? createWhatsAppClient(env) : options.whatsapp;

  // Zoho configured ho to asli mail, warna console stub (dev/tests).
  const emailClient: EmailClient =
    options?.email ??
    createEmailClient(env) ??
    createConsoleEmailClient({
      allowTokenLog:
        (env as Env & { ALLOW_EMAIL_STUB_LOG?: string }).ALLOW_EMAIL_STUB_LOG === 'true',
    });

  async function auditLogExport(subdomain: string): Promise<void> {
    await audit(subdomain, 'school.data_exported', 'school', subdomain, { format: 'json' });
  }

  /** Audit trail me entry likho; failure se user ka kaam na ruke. */
  async function audit(
    subdomain: string,
    action: string,
    entityType: string,
    entityId: string,
    details: Record<string, unknown> = {}
  ): Promise<void> {
    try {
      await repository.recordAudit({
        schoolSubdomain: subdomain,
        actor: `admin:${subdomain}`,
        action,
        entityType,
        entityId,
        details,
      });
    } catch (error) {
      console.error('Audit write failed', error);
    }
  }

  /**
   * Naya session banao: jti generate karke signed token + server-side row +
   * cookie, taaki token ko revoke kiya ja sake.
   */
  async function startSession(c: Context<AppEnv>, record: SchoolRecord): Promise<void> {
    const jti = crypto.randomUUID();
    const token = await createSessionToken(
      { sub: record.id, subdomain: record.subdomain, role: 'school_admin', jti },
      env.SESSION_SECRET,
      SESSION_TTL_SECONDS
    );
    await repository.createSession({
      id: jti,
      schoolSubdomain: record.subdomain,
      expiresAt: new Date(Date.now() + SESSION_TTL_SECONDS * 1000),
    });
    setSessionCookie(c, token, env);
  }

  /**
   * WhatsApp delivery ko background me bhejo (response block kiye bina).
   * Lead pehle hi save ho chuki hoti hai; delivery fail ho to sirf
   * `whatsappNotified` false reh jata hai, parent ko turant reference milta hai.
   */
  function scheduleWhatsApp(
    lead: AdmissionLead,
    school: SchoolConfig,
    ctx?: { waitUntil(promise: Promise<unknown>): void }
  ): void {
    const run = async (): Promise<void> => {
      if (!whatsapp || !school.features.whatsappNotification) {
        if (lead.whatsappNotified) {
          await repository.markWhatsAppNotified(lead.schoolSubdomain, lead.id, false);
        }
        return;
      }
      try {
        const result = await whatsapp.send(school.whatsappNumber, {
          body: lead.whatsappMessageText,
          studentName: lead.studentName,
          className: lead.className,
          referenceNumber: lead.referenceNumber,
        });
        if (!result.sent) {
          if (result.reason === 'api_error') {
            console.warn('WhatsApp delivery failed:', result.error);
          }
          await repository.markWhatsAppNotified(lead.schoolSubdomain, lead.id, false);
          return;
        }
        await repository.markWhatsAppNotified(lead.schoolSubdomain, lead.id, true);
      } catch (error) {
        console.warn('WhatsApp delivery crashed:', error);
        await repository.markWhatsAppNotified(lead.schoolSubdomain, lead.id, false).catch(() => undefined);
      }
    };
    if (ctx) {
      ctx.waitUntil(run());
    } else {
      void run();
    }
  }

  const app = new Hono<AppEnv>();

  app.use('*', secureHeaders());
  app.use('*', corsMiddleware(env.ALLOWED_ORIGINS ?? ''));
  app.use('*', originGuard(env.ALLOWED_ORIGINS ?? ''));
  app.onError((error, c) => handleError(c, error));
  app.notFound((c) => jsonError(c, 404, 'NOT_FOUND', 'अनुरोधित रास्ता नहीं मिला।'));

  // Liveness probe: sasta aur DB-free, uptime monitors ke liye.
  app.get('/health', (c) => c.json({ ok: true, service: 'pragya-mitra-api' }));

  // Readiness probe: DB connectivity bhi verify karta hai.
  app.get('/api/health', async (c) => {
    const databaseUp = await repository.ping();
    return c.json(
      {
        ok: databaseUp,
        service: 'pragya-mitra-api',
        database: databaseUp ? 'up' : 'down',
        timestamp: new Date().toISOString(),
      },
      databaseUp ? 200 : 503
    );
  });

  app.get('/api/schools', async (c) => {
    const records = await repository.listSchools();
    // Public directory: 30s browser/CDN cache. Signup/create ke turant baad
    // web cache invalidate karta hai; purana response zyada se zyada 30s tak.
    c.header('Cache-Control', 'public, max-age=30');
    return c.json({ schools: records.map((record) => toPublicSchool(toSchoolConfig(record))) });
  });

  app.get('/api/schools/:subdomain', async (c) => {
    const record = await repository.getSchool(c.req.param('subdomain'));
    if (!record) throw new AppError(404, 'SCHOOL_NOT_FOUND', 'यह स्कूल नहीं मिला।');
    return c.json({ school: toPublicSchool(toSchoolConfig(record)) });
  });

  app.post('/api/schools', async (c) => {
    await enforceRateLimit(rateLimiter, c, 'platform', env.RATE_LIMITER);
    await requirePlatformToken(c, env);

    const input = registerSchoolSchema.parse(await readJson(c));
    const created = await createTenant(input);
    return c.json({ school: toPublicSchool(toSchoolConfig(created)) }, 201);
  });

  /**
   * Self-service signup: school khud apna tenant bana sakta hai. Platform token ki
   * zaroorat nahi; rate limit + optional invite code se abuse rokа jaata hai.
   */
  app.post('/api/schools/signup', async (c) => {
    await enforceRateLimit(rateLimiter, c, 'signup', env.RATE_LIMITER);

    if ((env.ALLOW_PUBLIC_SIGNUP ?? 'true').toLowerCase() === 'false') {
      throw new AppError(
        403,
        'SIGNUP_DISABLED',
        'स्वयं-पंजीकरण अभी बंद है। कृपया प्लेटफ़ॉर्म एडमिन से संपर्क करें।'
      );
    }

    const input = signupSchema.parse(await readJson(c));
    const inviteCode = env.SIGNUP_INVITE_CODE?.trim();
    if (inviteCode && input.inviteCode.trim() !== inviteCode) {
      throw new AppError(403, 'INVALID_INVITE_CODE', 'आमंत्रण कोड गलत है।');
    }

    const created = await createTenant(input);
    await audit(created.subdomain, 'school.created', 'school', created.id, { via: 'self_signup' });
    await startSession(c, created);

    return c.json({ school: toPublicSchool(toSchoolConfig(created)) }, 201);
  });

  async function createTenant(input: RegisterSchoolApiInput): Promise<SchoolRecord> {
    const existing = await repository.listSchools();
    if (existing.some((record) => record.subdomain === normalizeSubdomain(input.subdomain))) {
      throw new AppError(409, 'DUPLICATE_SUBDOMAIN', `सबडोमेन '${input.subdomain}' पहले से पंजीकृत है।`);
    }
    const normalizedEmail = input.adminEmail.trim().toLowerCase();
    if (existing.some((record) => record.adminEmail.trim().toLowerCase() === normalizedEmail)) {
      throw new AppError(409, 'DUPLICATE_EMAIL', 'यह ईमेल पहले से किसी स्कूल के नाम पर पंजीकृत है।');
    }

    const configInput: NewSchoolConfigInput = {
      subdomain: input.subdomain,
      displayNameHi: input.displayNameHi,
      displayNameEn: input.displayNameEn || input.displayNameHi,
      cityHi: input.cityHi || 'भारत',
      cityEn: input.cityEn || input.cityHi || 'India',
      whatsappNumber: input.whatsappNumber,
      adminPin: '',
      adminEmail: normalizedEmail,
      classes: input.classes,
      visibleFields: input.visibleFields,
      features: input.features,
    };

    const nextSchools = registerSchoolByConfig(
      existing.map((record) => toSchoolConfig(record)),
      configInput
    );
    const createdConfig = nextSchools[nextSchools.length - 1];
    const adminPasswordHash = await hashPassword(input.adminPassword);

    let created: SchoolRecord;
    try {
      created = await repository.createSchool({
        subdomain: createdConfig.subdomain,
        displayNameHi: createdConfig.displayNameHi,
        displayNameEn: createdConfig.displayNameEn,
        cityHi: createdConfig.cityHi,
        cityEn: createdConfig.cityEn,
        whatsappNumber: createdConfig.whatsappNumber,
        adminPinHash: null,
        adminPasswordHash,
        adminEmail: createdConfig.adminEmail,
        classes: createdConfig.classes,
        visibleFields: createdConfig.visibleFields,
        features: createdConfig.features,
        createdAt: createdConfig.createdAt,
      });
    } catch (error) {
      if (isUniqueViolation(error)) {
        throw new AppError(
          409,
          'DUPLICATE_SUBDOMAIN',
          `सबडोमेन '${input.subdomain}' पहले से पंजीकृत है।`
        );
      }
      throw error;
    }

    return created;
  }

  app.patch('/api/schools/:subdomain', requireSession, async (c) => {
    const session = c.get('session');
    const requested = normalizeSubdomain(c.req.param('subdomain'));
    if (requested !== normalizeSubdomain(session.subdomain)) {
      throw new AppError(
        403,
        'TENANT_ISOLATION_VIOLATION',
        'आप दूसरे स्कूल की सेटिंग्स नहीं बदल सकते।'
      );
    }

    const current = await repository.getSchool(session.subdomain);
    if (!current) throw new AppError(404, 'SCHOOL_NOT_FOUND', 'यह स्कूल नहीं मिला।');
    const input = updateSchoolSchema.parse(await readJson(c));

    const updated = await repository.updateSchool(session.subdomain, {
      displayNameHi: input.displayNameHi,
      displayNameEn: input.displayNameEn || input.displayNameHi,
      cityHi: input.cityHi,
      cityEn: input.cityEn || current.cityEn || input.cityHi,
      whatsappNumber: input.whatsappNumber,
      classes: input.classes,
      visibleFields: input.visibleFields,
      features: input.features,
      updatedAt: new Date().toISOString(),
    });
    if (!updated) throw new AppError(404, 'SCHOOL_NOT_FOUND', 'यह स्कूल नहीं मिला।');

    await audit(session.subdomain, 'school.settings_updated', 'school', session.subdomain, {
      classes: input.classes.length,
      features: input.features,
    });

    return c.json({ school: toPublicSchool(toSchoolConfig(updated)) });
  });

  app.post('/api/auth/login', async (c) => {
    await enforceRateLimit(rateLimiter, c, 'login', env.RATE_LIMITER);
    const input = loginSchema.parse(await readJson(c));
    const record = await repository.getSchoolByEmail(input.email);
    if (!record) {
      // Timing equalization: unknown email par bhi ek PBKDF2 verify chalao.
      await verifyPassword(input.password, DUMMY_PASSWORD_HASH).catch(() => false);
      throw new AppError(401, 'INVALID_CREDENTIALS', 'ईमेल या पासवर्ड गलत है।');
    }

    if (!record.adminPasswordHash) {
      // Password abhi set nahi hai (purani PIN-era school) — lekin distinct
      // PASSWORD_NOT_SET error enumeration leak karega, isliye unknown-email
      // jaisa hi generic response. Timing bhi equalize karo (dummy verify).
      await verifyPassword(input.password, DUMMY_PASSWORD_HASH).catch(() => false);
      throw new AppError(401, 'INVALID_CREDENTIALS', 'ईमेल या पासवर्ड गलत है।');
    }

    const lockedUntilMs = record.lockedUntil ? new Date(record.lockedUntil).getTime() : 0;
    if (lockedUntilMs > Date.now()) {
      const retryAfter = Math.max(1, Math.ceil((lockedUntilMs - Date.now()) / 1000));
      c.header('Retry-After', String(retryAfter));
      throw new AppError(
        429,
        'LOGIN_LOCKED',
        `बहुत ज़्यादा गलत प्रयास। कृपया ${Math.ceil(retryAfter / 60)} मिनट बाद पुनः प्रयास करें।`
      );
    }

    const valid = await verifyPassword(input.password, record.adminPasswordHash);
    if (!valid) {
      const outcome = await repository.recordLoginFailure(
        record.subdomain,
        maxLoginAttempts,
        loginLockMs
      );
      if (outcome.lockedUntil) {
        c.header('Retry-After', String(Math.ceil(loginLockMs / 1000)));
        throw new AppError(
          429,
          'LOGIN_LOCKED',
          `बहुत ज़्यादा गलत प्रयास। खाता ${Math.round(loginLockMs / 60_000)} मिनट के लिए लॉक कर दिया गया है।`
        );
      }
      const remaining = Math.max(1, maxLoginAttempts - outcome.attempts);
      throw new AppError(
        401,
        'INVALID_CREDENTIALS',
        `ईमेल या पासवर्ड गलत है। ${remaining} प्रयास शेष हैं।`
      );
    }

    await repository.resetLoginFailures(record.subdomain);
    await audit(record.subdomain, 'auth.login', 'school', record.id);
    await startSession(c, record);

    return c.json({ school: toPublicSchool(toSchoolConfig(record)) });
  });

  /**
   * Forgot password: hamesha generic 200 (email enumeration rokne ke liye).
   * Token banta hai, sirf hash DB me jata hai; asli link Zoho email se jayega
   * (abhi console stub — Zoho secrets set hote hi auto-live).
   */
  app.post('/api/auth/forgot-password', async (c) => {
    await enforceRateLimit(rateLimiter, c, 'forgot', env.RATE_LIMITER);
    const input = forgotPasswordSchema.parse(await readJson(c));
    const record = await repository.getSchoolByEmail(input.email);
    if (record) {
      const token = generateResetToken();
      const tokenHash = await hashResetToken(token);
      await repository.createPasswordReset(
        record.subdomain,
        tokenHash,
        new Date(Date.now() + PASSWORD_RESET_TTL_MS)
      );
      const resetUrl = buildResetUrl(env.APP_ORIGIN, token);
      const execCtx = safeExecutionCtx(c);
      const send = () =>
        emailClient
          .sendPasswordReset({
            to: record.adminEmail,
            schoolName: record.displayNameHi,
            resetUrl,
          })
          .catch((e) => console.warn('Password reset mail failed:', e));
      if (execCtx) execCtx.waitUntil(send());
      else void send();
      await audit(record.subdomain, 'auth.password_reset_requested', 'school', record.id);
    }
    return c.json({ ok: true });
  });

  /** Reset password using the emailed token (single-use, 1h expiry). */
  app.post('/api/auth/reset-password', async (c) => {
    await enforceRateLimit(rateLimiter, c, 'reset', env.RATE_LIMITER);
    const input = resetPasswordSchema.parse(await readJson(c));
    const tokenHash = await hashResetToken(input.token);
    const reset = await repository.findPasswordReset(tokenHash);
    if (!reset || reset.usedAt || new Date(reset.expiresAt).getTime() <= Date.now()) {
      throw new AppError(400, 'INVALID_RESET_TOKEN', 'लिंक अमान्य या समाप्त हो गया है। कृपया नया लिंक मंगाएँ।');
    }
    const record = await repository.getSchool(reset.subdomain);
    if (!record) {
      throw new AppError(400, 'INVALID_RESET_TOKEN', 'लिंक अमान्य या समाप्त हो गया है। कृपया नया लिंक मंगाएँ।');
    }
    const consumed = await repository.consumePasswordReset(tokenHash);
    if (!consumed) {
      throw new AppError(400, 'INVALID_RESET_TOKEN', 'लिंक अमान्य या समाप्त हो गया है। कृपया नया लिंक मंगाएँ।');
    }
    await repository.updateAdminPassword(record.subdomain, await hashPassword(input.newPassword));
    await repository.resetLoginFailures(record.subdomain);
    await repository.invalidatePasswordResets(record.subdomain);
    // Password reset ka matlab: har purana session (kisi bhi device ka) band.
    await revokeAllSchoolSessions(repository, record.subdomain, 'password_reset');
    await audit(record.subdomain, 'auth.password_reset', 'school', record.id);
    return c.json({ ok: true });
  });

  app.post('/api/auth/logout', async (c) => {
    const token = getCookie(c, SESSION_COOKIE);
    if (token) {
      const session = await verifySessionToken(token, env.SESSION_SECRET);
      if (session) {
        // Cookie hamesha delete hoti hai; revoke fail ho to bhi client logout
        // rahe (aur DB down ho to middleware khud fail-closed hai).
        try {
          await repository.revokeSession(session.jti);
        } catch (error) {
          console.warn('Session revoke failed during logout', error);
        }
      }
    }
    deleteSessionCookie(c, env);
    return c.json({ ok: true });
  });

  /** Logged-in admin apna password badal sakta hai (current password verify karke). */
  app.post('/api/auth/change-password', requireSession, async (c) => {
    const session = c.get('session');
    const input = changePasswordSchema.parse(await readJson(c));

    const record = await repository.getSchool(session.subdomain);
    if (!record || record.id !== session.sub) {
      throw new AppError(401, 'INVALID_SESSION', 'सेशन अमान्य है। कृपया पुनः लॉगिन करें।');
    }
    if (!record.adminPasswordHash) {
      throw new AppError(401, 'PASSWORD_NOT_SET', 'पासवर्ड अभी सेट नहीं है। "पासवर्ड भूल गए?" से सेट करें।');
    }

    const valid = await verifyPassword(input.currentPassword, record.adminPasswordHash);
    if (!valid) {
      throw new AppError(401, 'INVALID_CURRENT_PASSWORD', 'वर्तमान पासवर्ड गलत है।');
    }

    await repository.updateAdminPassword(record.subdomain, await hashPassword(input.newPassword));
    await repository.invalidatePasswordResets(record.subdomain);
    await repository.resetLoginFailures(record.subdomain);
    // Password badla to baaki sab devices logout; current device ke liye naya
    // session issue karke user ko logged-in rakho.
    await revokeAllSchoolSessions(repository, record.subdomain, 'password_reset');
    await startSession(c, record);
    await audit(record.subdomain, 'auth.password_changed', 'school', record.id);

    return c.json({ ok: true });
  });

  app.get('/api/auth/me', requireSession, async (c) => {
    const session = c.get('session');
    const record = await repository.getSchool(session.subdomain);
    if (!record || record.id !== session.sub) {
      throw new AppError(401, 'INVALID_SESSION', 'सेशन अमान्य है।');
    }
    return c.json({ school: toPublicSchool(toSchoolConfig(record)) });
  });

  app.post('/api/inquiries', async (c) => {
    await enforceRateLimit(rateLimiter, c, 'inquiry', env.RATE_LIMITER);
    const input = createLeadSchema.parse(await readJson(c));
    const record = await repository.getSchool(input.schoolSubdomain);
    if (!record) throw new AppError(404, 'SCHOOL_NOT_FOUND', 'यह स्कूल नहीं मिला।');

    const school = toSchoolConfig(record);
    if (!school.features.admissionInquiry) {
      throw new AppError(
        403,
        'FEATURE_DISABLED',
        'इस स्कूल के लिए ऑनलाइन एडमिशन इन्क्वायरी वर्तमान में बंद है।'
      );
    }

    let lastError: unknown;
    for (let attempt = 0; attempt < MAX_REFERENCE_ATTEMPTS; attempt += 1) {
      const leadInput: CreateLeadInput = {
        schoolSubdomain: input.schoolSubdomain,
        studentName: input.studentName,
        parentName: input.parentName,
        phone: input.phone,
        className: input.className,
        message: input.message,
        now: new Date(),
      };
      const lead = createAdmissionLead(school, leadInput, randomSeed());
      try {
        const saved = await repository.createLead(lead);
        // WhatsApp background me jayega (5s timeout ke saath); parent ko
        // reference turant milega — delivery ka natija DB me baad me likha jayega.
        let execCtx: { waitUntil(p: Promise<unknown>): void } | undefined;
        try {
          execCtx = c.executionCtx;
        } catch {
          execCtx = undefined; // test harness / non-Worker runtime
        }
        scheduleWhatsApp(saved, school, execCtx);
        return c.json({ lead: { ...saved, whatsappNotified: whatsapp ? saved.whatsappNotified : false } }, 201);
      } catch (error) {
        if (error instanceof DuplicateReferenceError) {
          lastError = error;
          continue;
        }
        throw error;
      }
    }

    console.error('Could not generate a unique reference number', lastError);
    throw new AppError(503, 'REFERENCE_GENERATION_FAILED', 'कृपया पुनः प्रयास करें।');
  });

  app.post('/api/reference-lookup', async (c) => {
    await enforceRateLimit(rateLimiter, c, 'lookup', env.RATE_LIMITER);
    const input = referenceLookupSchema.parse(await readJson(c));
    const record = await repository.getSchool(input.schoolSubdomain);
    if (!record) throw new AppError(404, 'SCHOOL_NOT_FOUND', 'यह स्कूल नहीं मिला।');

    const school = toSchoolConfig(record);
    if (!school.features.referenceStatusLookup) {
      throw new AppError(403, 'FEATURE_DISABLED', 'रेफरेंस स्टेटस ट्रैकर इस स्कूल में बंद है।');
    }

    const lead = await repository.findLeadByReference(
      input.schoolSubdomain,
      input.referenceNumber
    );
    const phoneMatches =
      lead &&
      lastTenDigits(lead.phone) === lastTenDigits(input.phone) &&
      lastTenDigits(lead.phone).length === 10;

    if (!lead || !phoneMatches) {
      throw new AppError(
        404,
        'REFERENCE_NOT_FOUND',
        'इस रेफरेंस नंबर और फ़ोन नंबर से कोई आवेदन नहीं मिला।'
      );
    }

    return c.json({
      referenceNumber: lead.referenceNumber,
      studentName: lead.studentName,
      className: lead.className,
      status: lead.status,
      notes: lead.notes,
      createdAt: lead.createdAt,
    });
  });

  /**
   * Parent ke liye phone-verified result lookup. Reference lookup jaisa hi
   * pattern: admission number + wahi phone jo record par hai, warna generic
   * 404 (koi enumeration nahi). Rate-limited hai.
   */
  app.post('/api/public-results', async (c) => {
    await enforceRateLimit(rateLimiter, c, 'result-lookup', env.RATE_LIMITER);
    const input = publicResultLookupSchema.parse(await readJson(c));
    const record = await repository.getSchool(input.schoolSubdomain);
    if (!record) throw new AppError(404, 'SCHOOL_NOT_FOUND', 'यह स्कूल नहीं मिला।');

    const student = await repository.findStudentByAdmissionNo(
      input.schoolSubdomain,
      input.admissionNo
    );
    const phoneMatches =
      student &&
      lastTenDigits(student.phone) === lastTenDigits(input.phone) &&
      lastTenDigits(student.phone).length === 10;

    if (!student || !phoneMatches) {
      throw new AppError(
        404,
        'RESULT_NOT_FOUND',
        'इस एडमिशन नंबर और फ़ोन नंबर से कोई परिणाम नहीं मिला।'
      );
    }

    const results = await repository.listResultsByStudent(
      input.schoolSubdomain,
      student.id
    );
    return c.json({
      admissionNo: student.admissionNo,
      studentName: student.studentName,
      className: student.className,
      results,
      summary: summarizeResults(results),
    });
  });

  /**
   * Public announcements: sirf active (published + expiry ke andar) wali,
   * 'ALL' + requested audience (PARENTS default / STUDENTS) tak seemit.
   * STAFF-only announcements kabhi public listing me nahi aati.
   */
  app.get('/api/public/announcements', async (c) => {
    await enforceRateLimit(rateLimiter, c, 'announcements', env.RATE_LIMITER);
    const subdomain = c.req.query('schoolSubdomain');
    if (!subdomain) {
      throw new AppError(400, 'SCHOOL_SUBDOMAIN_REQUIRED', 'स्कूल सबडोमेन आवश्यक है।');
    }
    const record = await repository.getSchool(subdomain);
    if (!record) throw new AppError(404, 'SCHOOL_NOT_FOUND', 'यह स्कूल नहीं मिला।');

    const requested = c.req.query('audience');
    const publicAudience = requested === 'STUDENTS' ? 'STUDENTS' : 'PARENTS';
    const limit = clampPageSize(c.req.query('limit'));
    const pageResult = await repository.listAnnouncementsPage(subdomain, {
      publicAudience,
      activeOnly: true,
      limit,
      offset: 0,
    });
    return c.json({ announcements: pageResult.announcements });
  });

  /**
   * Public weekly timetable: ek class ke saare lessons, din ke order me,
   * teacher ke naam ke saath. Rate-limited.
   */
  app.get('/api/public/timetable', async (c) => {
    await enforceRateLimit(rateLimiter, c, 'timetable', env.RATE_LIMITER);
    const subdomain = c.req.query('schoolSubdomain');
    if (!subdomain) {
      throw new AppError(400, 'SCHOOL_SUBDOMAIN_REQUIRED', 'स्कूल सबडोमेन आवश्यक है।');
    }
    const className = c.req.query('className');
    if (!className) {
      throw new AppError(400, 'CLASS_REQUIRED', 'कक्षा (className) आवश्यक है।');
    }
    const record = await repository.getSchool(subdomain);
    if (!record) throw new AppError(404, 'SCHOOL_NOT_FOUND', 'यह स्कूल नहीं मिला।');

    const pageResult = await repository.listLessonsPage(subdomain, {
      className,
      limit: 500,
      offset: 0,
    });
    const teacherIds = [
      ...new Set(
        pageResult.lessons
          .map((lesson) => lesson.teacherId)
          .filter((id): id is string => id !== null)
      ),
    ];
    const teacherNames = new Map<string, string>();
    for (const teacherId of teacherIds) {
      const teacher = await repository.findStaffById(subdomain, teacherId);
      if (teacher) teacherNames.set(teacherId, teacher.fullName);
    }
    const lessons = pageResult.lessons.map((lesson) => ({
      ...lesson,
      teacherName: lesson.teacherId ? (teacherNames.get(lesson.teacherId) ?? null) : null,
    }));
    return c.json({ className, lessons });
  });

  app.use('/api/admin/*', requireSession);

  app.get('/api/admin/audit', async (c) => {
    const session = c.get('session');
    await requireSessionSchool(repository, session.sub, session.subdomain);
    const limit = clampPageSize(c.req.query('limit'));
    const entries = await repository.listAudit(session.subdomain, limit);
    return c.json({ entries });
  });

  app.get('/api/admin/leads', async (c) => {
    const session = c.get('session');
    const school = await requireSessionSchool(repository, session.sub, session.subdomain);
    const query = parseLeadQuery(c);
    const limit = clampPageSize(c.req.query('limit'));
    const offset = clampOffset(c.req.query('offset'));
    // Page + total + dashboard counts — teenon SQL se, poora dataset JS me
    // nahi aata (bade school par bhi instant).
    const [pageResult, counts] = await Promise.all([
      repository.listLeadsPage(session.subdomain, {
        className: query.className,
        status: query.status,
        dateRange: query.dateRange,
        searchQuery: query.searchQuery,
        limit,
        offset,
      }),
      repository.getDashboardCounts(session.subdomain, school.classes),
    ]);

    return c.json({
      leads: pageResult.leads,
      counts,
      totalCount: pageResult.totalCount,
      limit,
      offset,
      hasMore: offset + pageResult.leads.length < pageResult.totalCount,
    });
  });

  app.patch('/api/admin/leads/:id', async (c) => {
    const session = c.get('session');
    await requireSessionSchool(repository, session.sub, session.subdomain);
    const input = updateLeadSchema.parse(await readJson(c));
    const leadId = c.req.param('id');
    if (!leadId) throw new AppError(400, 'INVALID_LEAD_ID', 'लीड आईडी आवश्यक है।');

    let updated: AdmissionLead | null;
    try {
      updated = await repository.updateLead(session.subdomain, leadId, {
        status: input.status,
        notes: input.notes,
        updatedAt: new Date().toISOString(),
        expectedVersion: input.expectedVersion,
      });
    } catch (error) {
      if (error instanceof LeadConflictError) {
        throw new AppError(
          409,
          'LEAD_CONFLICT',
          'यह लीड अभी किसी और ने बदल दी है। ताज़ा जानकारी देखकर फिर बदलें।'
        );
      }
      throw error;
    }
    if (!updated) throw new AppError(404, 'LEAD_NOT_FOUND', 'लीड नहीं मिली।');

    await audit(session.subdomain, 'lead.updated', 'lead', leadId, {
      status: input.status ?? null,
      notesChanged: input.notes !== undefined,
    });

    return c.json({ lead: updated });
  });

  // ─── Enrolled students (admission ke baad ka asal school record) ───

  app.post('/api/admin/students', async (c) => {
    const session = c.get('session');
    const school = await requireSessionSchool(repository, session.sub, session.subdomain);
    const input = createStudentSchema.parse(await readJson(c));
    if (!school.classes.includes(input.className)) {
      throw new AppError(400, 'INVALID_CLASS', 'कृपया मान्य कक्षा चुनें।');
    }

    const nowIso = new Date().toISOString();
    const base: Omit<SchoolStudent, 'id' | 'admissionNo'> = {
      schoolSubdomain: session.subdomain,
      leadId: null,
      referenceNumber: null,
      studentName: input.studentName,
      parentName: input.parentName,
      phone: input.phone,
      className: input.className,
      status: input.status,
      dateOfBirth: input.dateOfBirth ?? null,
      gender: input.gender ?? null,
      address: input.address,
      bloodGroup: input.bloodGroup ?? null,
      notes: input.notes,
      version: 0,
      enrolledAt: nowIso,
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    let student: SchoolStudent;
    if (input.admissionNo) {
      try {
        student = await repository.createStudent({
          ...base,
          id: crypto.randomUUID(),
          admissionNo: input.admissionNo.trim().toUpperCase(),
        });
      } catch (error) {
        if (error instanceof DuplicateAdmissionError) {
          throw new AppError(
            409,
            'ADMISSION_EXISTS',
            'यह एडमिशन नंबर इस स्कूल में पहले से मौजूद है।'
          );
        }
        throw error;
      }
    } else {
      // Generated number collision astronomically rare; phir bhi 3 retry rakhe hain.
      let created: SchoolStudent | null = null;
      for (let attempt = 0; attempt < 3 && !created; attempt += 1) {
        try {
          created = await repository.createStudent({
            ...base,
            id: crypto.randomUUID(),
            admissionNo: generateAdmissionNo(session.subdomain),
          });
        } catch (error) {
          if (!(error instanceof DuplicateAdmissionError)) throw error;
        }
      }
      if (!created) {
        throw new AppError(409, 'ADMISSION_EXISTS', 'एडमिशन नंबर नहीं बन सका। कृपया फिर कोशिश करें।');
      }
      student = created;
    }

    await audit(session.subdomain, 'student.created', 'student', student.id, {
      admissionNo: student.admissionNo,
      className: student.className,
    });
    return c.json({ student }, 201);
  });

  app.get('/api/admin/students', async (c) => {
    const session = c.get('session');
    await requireSessionSchool(repository, session.sub, session.subdomain);
    const query = parseStudentQuery(c);
    const limit = clampPageSize(c.req.query('limit'));
    const offset = clampOffset(c.req.query('offset'));
    const pageResult = await repository.listStudentsPage(session.subdomain, {
      className: query.className,
      status: query.status,
      searchQuery: query.searchQuery,
      limit,
      offset,
    });

    return c.json({
      students: pageResult.students,
      totalCount: pageResult.totalCount,
      limit,
      offset,
      hasMore: offset + pageResult.students.length < pageResult.totalCount,
    });
  });

  app.get('/api/admin/students/:id', async (c) => {
    const session = c.get('session');
    await requireSessionSchool(repository, session.sub, session.subdomain);
    const studentId = c.req.param('id');
    if (!studentId) throw new AppError(400, 'INVALID_STUDENT_ID', 'छात्र आईडी आवश्यक है।');
    const student = await repository.findStudentById(session.subdomain, studentId);
    if (!student) throw new AppError(404, 'STUDENT_NOT_FOUND', 'छात्र रिकॉर्ड नहीं मिला।');
    return c.json({ student });
  });

  app.patch('/api/admin/students/:id', async (c) => {
    const session = c.get('session');
    const school = await requireSessionSchool(repository, session.sub, session.subdomain);
    const input = updateStudentSchema.parse(await readJson(c));
    const studentId = c.req.param('id');
    if (!studentId) throw new AppError(400, 'INVALID_STUDENT_ID', 'छात्र आईडी आवश्यक है।');
    if (input.className !== undefined && !school.classes.includes(input.className)) {
      throw new AppError(400, 'INVALID_CLASS', 'कृपया मान्य कक्षा चुनें।');
    }

    let updated: SchoolStudent | null;
    try {
      updated = await repository.updateStudent(session.subdomain, studentId, {
        studentName: input.studentName,
        parentName: input.parentName,
        phone: input.phone,
        className: input.className,
        status: input.status,
        dateOfBirth: input.dateOfBirth,
        gender: input.gender,
        address: input.address,
        bloodGroup: input.bloodGroup,
        notes: input.notes,
        updatedAt: new Date().toISOString(),
        expectedVersion: input.expectedVersion,
      });
    } catch (error) {
      if (error instanceof StudentConflictError) {
        throw new AppError(
          409,
          'STUDENT_CONFLICT',
          'यह छात्र रिकॉर्ड अभी किसी और ने बदल दिया है। ताज़ा जानकारी देखकर फिर बदलें।'
        );
      }
      throw error;
    }
    if (!updated) throw new AppError(404, 'STUDENT_NOT_FOUND', 'छात्र रिकॉर्ड नहीं मिला।');

    await audit(session.subdomain, 'student.updated', 'student', studentId, {
      fields: Object.keys(input).filter((key) => key !== 'expectedVersion'),
    });
    return c.json({ student: updated });
  });

  /**
   * Admission lead → enrolled student. Lead ki details copy hoti hain,
   * admission number = lead ka reference number. Ek lead se ek hi student
   * banta hai (dobara convert par 409).
   */
  app.post('/api/admin/leads/:id/convert-to-student', async (c) => {
    const session = c.get('session');
    await requireSessionSchool(repository, session.sub, session.subdomain);
    const leadId = c.req.param('id');
    if (!leadId) throw new AppError(400, 'INVALID_LEAD_ID', 'लीड आईडी आवश्यक है।');

    const lead = await repository.findLeadById(session.subdomain, leadId);
    if (!lead) throw new AppError(404, 'LEAD_NOT_FOUND', 'लीड नहीं मिली।');

    const existing = await repository.findStudentByLeadId(session.subdomain, leadId);
    if (existing) {
      throw new AppError(
        409,
        'STUDENT_ALREADY_EXISTS',
        `इस लीड का छात्र पहले से बना हुआ है (${existing.admissionNo})।`
      );
    }

    const nowIso = new Date().toISOString();
    let student: SchoolStudent;
    try {
      student = await repository.createStudent({
        id: crypto.randomUUID(),
        schoolSubdomain: session.subdomain,
        admissionNo: lead.referenceNumber,
        leadId: lead.id,
        referenceNumber: lead.referenceNumber,
        studentName: lead.studentName,
        parentName: lead.parentName,
        phone: lead.phone,
        className: lead.className,
        status: 'ACTIVE',
        dateOfBirth: null,
        gender: null,
        address: '',
        bloodGroup: null,
        notes: lead.notes,
        version: 0,
        enrolledAt: nowIso,
        createdAt: nowIso,
        updatedAt: nowIso,
      });
    } catch (error) {
      if (error instanceof DuplicateAdmissionError) {
        throw new AppError(
          409,
          'ADMISSION_EXISTS',
          'यह एडमिशन नंबर इस स्कूल में पहले से मौजूद है।'
        );
      }
      throw error;
    }

    await audit(session.subdomain, 'student.converted_from_lead', 'student', student.id, {
      leadId: lead.id,
      referenceNumber: lead.referenceNumber,
    });
    return c.json({ student }, 201);
  });

  // ─── Student results (exam/subject marks) ───

  app.post('/api/admin/students/:id/results', async (c) => {
    const session = c.get('session');
    await requireSessionSchool(repository, session.sub, session.subdomain);
    const studentId = c.req.param('id');
    if (!studentId) throw new AppError(400, 'INVALID_STUDENT_ID', 'छात्र आईडी आवश्यक है।');
    const student = await repository.findStudentById(session.subdomain, studentId);
    if (!student) throw new AppError(404, 'STUDENT_NOT_FOUND', 'छात्र रिकॉर्ड नहीं मिला।');

    const input = createResultSchema.parse(await readJson(c));

    let examId: string | null = null;
    let examName = input.examName;
    if (input.examId) {
      const exam = await repository.findExamById(session.subdomain, input.examId);
      if (!exam) throw new AppError(404, 'EXAM_NOT_FOUND', 'परीक्षा नहीं मिली।');
      examId = exam.id;
      if (!examName) examName = exam.title;
    }

    const nowIso = new Date().toISOString();
    const result = await repository.createResult({
      id: crypto.randomUUID(),
      schoolSubdomain: session.subdomain,
      studentId: student.id,
      examId,
      subject: input.subject,
      examName,
      term: input.term,
      marksObtained: input.marksObtained,
      maxMarks: input.maxMarks,
      notes: input.notes,
      recordedAt: nowIso,
      createdAt: nowIso,
      updatedAt: nowIso,
    });

    await audit(session.subdomain, 'result.created', 'result', result.id, {
      studentId: student.id,
      subject: result.subject,
      examName: result.examName,
      marksObtained: result.marksObtained,
      maxMarks: result.maxMarks,
    });
    return c.json({ result }, 201);
  });

  app.get('/api/admin/students/:id/results', async (c) => {
    const session = c.get('session');
    await requireSessionSchool(repository, session.sub, session.subdomain);
    const studentId = c.req.param('id');
    if (!studentId) throw new AppError(400, 'INVALID_STUDENT_ID', 'छात्र आईडी आवश्यक है।');
    const student = await repository.findStudentById(session.subdomain, studentId);
    if (!student) throw new AppError(404, 'STUDENT_NOT_FOUND', 'छात्र रिकॉर्ड नहीं मिला।');

    const results = await repository.listResultsByStudent(session.subdomain, student.id, {
      examName: c.req.query('examName') || undefined,
      term: c.req.query('term') || undefined,
      searchQuery: c.req.query('searchQuery') || undefined,
    });
    return c.json({ results, summary: summarizeResults(results) });
  });

  app.patch('/api/admin/results/:id', async (c) => {
    const session = c.get('session');
    await requireSessionSchool(repository, session.sub, session.subdomain);
    const resultId = c.req.param('id');
    if (!resultId) throw new AppError(400, 'INVALID_RESULT_ID', 'परिणाम आईडी आवश्यक है।');
    const input = updateResultSchema.parse(await readJson(c));

    const current = await repository.findResultById(session.subdomain, resultId);
    if (!current) throw new AppError(404, 'RESULT_NOT_FOUND', 'परिणाम नहीं मिला।');

    const mergedObtained = input.marksObtained ?? current.marksObtained;
    const mergedMax = input.maxMarks ?? current.maxMarks;
    if (mergedObtained > mergedMax) {
      throw new AppError(400, 'INVALID_MARKS', 'प्राप्त अंक पूर्णांक से ज़्यादा नहीं हो सकते।');
    }

    if (input.examId) {
      const exam = await repository.findExamById(session.subdomain, input.examId);
      if (!exam) throw new AppError(404, 'EXAM_NOT_FOUND', 'परीक्षा नहीं मिली।');
    }

    const updated = await repository.updateResult(session.subdomain, resultId, {
      subject: input.subject,
      examName: input.examName,
      examId: input.examId,
      term: input.term,
      marksObtained: input.marksObtained,
      maxMarks: input.maxMarks,
      notes: input.notes,
      updatedAt: new Date().toISOString(),
    });
    if (!updated) throw new AppError(404, 'RESULT_NOT_FOUND', 'परिणाम नहीं मिला।');

    await audit(session.subdomain, 'result.updated', 'result', resultId, {
      fields: Object.keys(input),
    });
    return c.json({ result: updated });
  });

  app.delete('/api/admin/results/:id', async (c) => {
    const session = c.get('session');
    await requireSessionSchool(repository, session.sub, session.subdomain);
    const resultId = c.req.param('id');
    if (!resultId) throw new AppError(400, 'INVALID_RESULT_ID', 'परिणाम आईडी आवश्यक है।');

    const deleted = await repository.deleteResult(session.subdomain, resultId);
    if (!deleted) throw new AppError(404, 'RESULT_NOT_FOUND', 'परिणाम नहीं मिला।');

    await audit(session.subdomain, 'result.deleted', 'result', resultId, {});
    return c.json({ ok: true });
  });

  // ─── Attendance (roz ka register) ───

  app.post('/api/admin/students/:id/attendance', async (c) => {
    const session = c.get('session');
    await requireSessionSchool(repository, session.sub, session.subdomain);
    const studentId = c.req.param('id');
    if (!studentId) throw new AppError(400, 'INVALID_STUDENT_ID', 'छात्र आईडी आवश्यक है।');
    const student = await repository.findStudentById(session.subdomain, studentId);
    if (!student) throw new AppError(404, 'STUDENT_NOT_FOUND', 'छात्र रिकॉर्ड नहीं मिला।');

    const input = createAttendanceSchema.parse(await readJson(c));
    const nowIso = new Date().toISOString();
    const { record, created } = await repository.upsertAttendance({
      id: crypto.randomUUID(),
      schoolSubdomain: session.subdomain,
      studentId: student.id,
      date: input.date,
      status: input.status,
      notes: input.notes,
      recordedBy: `admin:${session.subdomain}`,
      createdAt: nowIso,
      updatedAt: nowIso,
    });

    await audit(session.subdomain, 'attendance.marked', 'attendance', record.id, {
      studentId: student.id,
      date: record.date,
      status: record.status,
      created,
    });
    return c.json({ record, created }, created ? 201 : 200);
  });

  /**
   * Poori class ka register ek saath. Pehle saare students validate hote hain
   * (ek bhi galat/missing ho to kuch save nahi hota), phir har entry upsert.
   */
  app.post('/api/admin/attendance/bulk', async (c) => {
    const session = c.get('session');
    await requireSessionSchool(repository, session.sub, session.subdomain);
    const input = bulkAttendanceSchema.parse(await readJson(c));

    // Duplicate studentId entries me aakhiri entry jeet-ti hai.
    const deduped = new Map(input.entries.map((entry) => [entry.studentId, entry]));
    // Ek hi query me saare students validate karo (pehle per-entry query thi —
    // 500 entries par ~500 round-trips). Ek bhi missing ho to kuch save nahi.
    const foundStudents = await repository.listStudentsByIds(session.subdomain, [...deduped.keys()]);
    const foundIds = new Set(foundStudents.map((student) => student.id));
    for (const studentId of deduped.keys()) {
      if (!foundIds.has(studentId)) throw new AppError(404, 'STUDENT_NOT_FOUND', 'छात्र रिकॉर्ड नहीं मिला।');
    }

    const nowIso = new Date().toISOString();
    const records = [];
    let createdCount = 0;
    for (const entry of deduped.values()) {
      const { record, created } = await repository.upsertAttendance({
        id: crypto.randomUUID(),
        schoolSubdomain: session.subdomain,
        studentId: entry.studentId,
        date: input.date,
        status: entry.status,
        notes: entry.notes,
        recordedBy: `admin:${session.subdomain}`,
        createdAt: nowIso,
        updatedAt: nowIso,
      });
      records.push(record);
      if (created) createdCount += 1;
    }

    await audit(session.subdomain, 'attendance.bulk_marked', 'attendance', input.date, {
      date: input.date,
      entries: records.length,
      created: createdCount,
      updated: records.length - createdCount,
    });
    return c.json({
      records,
      created: createdCount,
      updated: records.length - createdCount,
    });
  });

  app.get('/api/admin/students/:id/attendance', async (c) => {
    const session = c.get('session');
    await requireSessionSchool(repository, session.sub, session.subdomain);
    const studentId = c.req.param('id');
    if (!studentId) throw new AppError(400, 'INVALID_STUDENT_ID', 'छात्र आईडी आवश्यक है।');
    const student = await repository.findStudentById(session.subdomain, studentId);
    if (!student) throw new AppError(404, 'STUDENT_NOT_FOUND', 'छात्र रिकॉर्ड नहीं मिला।');

    const query = parseAttendanceQuery(c);
    const records = await repository.listAttendanceByStudent(session.subdomain, student.id, {
      from: query.from,
      to: query.to,
      status: query.status,
    });
    return c.json({ records, summary: summarizeAttendance(records) });
  });

  /** Din ka register: class ke saare students + unki aaj ki sthiti (null = mark nahi hua). */
  app.get('/api/admin/attendance/register', async (c) => {
    const session = c.get('session');
    await requireSessionSchool(repository, session.sub, session.subdomain);
    const dateParam = c.req.query('date');
    if (!dateParam) throw new AppError(400, 'INVALID_DATE', 'तिथि (date) आवश्यक है।');
    const parsedDate = isoDateSchema.safeParse(dateParam);
    if (!parsedDate.success) {
      throw new AppError(400, 'INVALID_DATE', 'कृपया मान्य तिथि दर्ज करें (YYYY-MM-DD)।');
    }
    const className = c.req.query('className') || undefined;

    // Register poori class ke liye hai: 500-cap par rukna totals galat karega,
    // isliye totalCount tak saare pages lao.
    const students: Awaited<ReturnType<typeof repository.listStudentsPage>>['students'] = [];
    let totalStudents = Number.POSITIVE_INFINITY;
    let offset = 0;
    while (students.length < totalStudents) {
      const pageResult = await repository.listStudentsPage(session.subdomain, {
        className,
        limit: 500,
        offset,
      });
      totalStudents = pageResult.totalCount;
      students.push(...pageResult.students);
      if (pageResult.students.length === 0) break;
      offset += pageResult.students.length;
    }
    const dayRecords = await repository.listAttendanceByDate(session.subdomain, parsedDate.data);
    const byStudent = new Map(dayRecords.map((record) => [record.studentId, record]));
    const entries = students.map((student) => {
      const record = byStudent.get(student.id) ?? null;
      return { student, record, status: record?.status ?? null };
    });

    return c.json({
      date: parsedDate.data,
      className: className ?? null,
      totalStudents,
      markedCount: entries.filter((entry) => entry.record !== null).length,
      entries,
    });
  });

  app.patch('/api/admin/attendance/:id', async (c) => {
    const session = c.get('session');
    await requireSessionSchool(repository, session.sub, session.subdomain);
    const attendanceId = c.req.param('id');
    if (!attendanceId) throw new AppError(400, 'INVALID_ATTENDANCE_ID', 'उपस्थिति आईडी आवश्यक है।');
    const input = updateAttendanceSchema.parse(await readJson(c));

    const updated = await repository.updateAttendance(session.subdomain, attendanceId, {
      status: input.status,
      notes: input.notes,
      updatedAt: new Date().toISOString(),
    });
    if (!updated) throw new AppError(404, 'ATTENDANCE_NOT_FOUND', 'उपस्थिति रिकॉर्ड नहीं मिला।');

    await audit(session.subdomain, 'attendance.updated', 'attendance', attendanceId, {
      fields: Object.keys(input),
    });
    return c.json({ record: updated });
  });

  app.delete('/api/admin/attendance/:id', async (c) => {
    const session = c.get('session');
    await requireSessionSchool(repository, session.sub, session.subdomain);
    const attendanceId = c.req.param('id');
    if (!attendanceId) throw new AppError(400, 'INVALID_ATTENDANCE_ID', 'उपस्थिति आईडी आवश्यक है।');

    const deleted = await repository.deleteAttendance(session.subdomain, attendanceId);
    if (!deleted) throw new AppError(404, 'ATTENDANCE_NOT_FOUND', 'उपस्थिति रिकॉर्ड नहीं मिला।');

    await audit(session.subdomain, 'attendance.deleted', 'attendance', attendanceId, {});
    return c.json({ ok: true });
  });

  // ─── Announcements ───

  app.post('/api/admin/announcements', async (c) => {
    const session = c.get('session');
    const school = await requireSessionSchool(repository, session.sub, session.subdomain);
    const input = createAnnouncementSchema.parse(await readJson(c));
    if (input.className && !school.classes.includes(input.className)) {
      throw new AppError(400, 'INVALID_CLASS', 'कृपया मान्य कक्षा चुनें।');
    }

    const nowIso = new Date().toISOString();
    const announcement = await repository.createAnnouncement({
      id: crypto.randomUUID(),
      schoolSubdomain: session.subdomain,
      title: input.title,
      body: input.body,
      audience: input.audience,
      className: input.className ?? null,
      pinned: input.pinned,
      publishedAt: nowIso,
      expiresAt: input.expiresAt ?? null,
      createdBy: `admin:${session.subdomain}`,
      version: 0,
      createdAt: nowIso,
      updatedAt: nowIso,
    });

    await audit(session.subdomain, 'announcement.created', 'announcement', announcement.id, {
      audience: announcement.audience,
      pinned: announcement.pinned,
      className: announcement.className,
    });
    return c.json({ announcement }, 201);
  });

  app.get('/api/admin/announcements', async (c) => {
    const session = c.get('session');
    await requireSessionSchool(repository, session.sub, session.subdomain);
    const query = parseAnnouncementQuery(c);
    const limit = clampPageSize(c.req.query('limit'));
    const offset = clampOffset(c.req.query('offset'));
    const pageResult = await repository.listAnnouncementsPage(session.subdomain, {
      audience: query.audience,
      className: query.className,
      searchQuery: query.searchQuery,
      activeOnly: c.req.query('active') === 'true',
      limit,
      offset,
    });

    return c.json({
      announcements: pageResult.announcements,
      totalCount: pageResult.totalCount,
      limit,
      offset,
      hasMore: offset + pageResult.announcements.length < pageResult.totalCount,
    });
  });

  app.get('/api/admin/announcements/:id', async (c) => {
    const session = c.get('session');
    await requireSessionSchool(repository, session.sub, session.subdomain);
    const announcementId = c.req.param('id');
    if (!announcementId) throw new AppError(400, 'INVALID_ANNOUNCEMENT_ID', 'सूचना आईडी आवश्यक है।');
    const announcement = await repository.findAnnouncementById(session.subdomain, announcementId);
    if (!announcement) throw new AppError(404, 'ANNOUNCEMENT_NOT_FOUND', 'सूचना नहीं मिली।');
    return c.json({ announcement });
  });

  app.patch('/api/admin/announcements/:id', async (c) => {
    const session = c.get('session');
    const school = await requireSessionSchool(repository, session.sub, session.subdomain);
    const input = updateAnnouncementSchema.parse(await readJson(c));
    const announcementId = c.req.param('id');
    if (!announcementId) throw new AppError(400, 'INVALID_ANNOUNCEMENT_ID', 'सूचना आईडी आवश्यक है।');
    if (input.className && !school.classes.includes(input.className)) {
      throw new AppError(400, 'INVALID_CLASS', 'कृपया मान्य कक्षा चुनें।');
    }

    let updated;
    try {
      updated = await repository.updateAnnouncement(session.subdomain, announcementId, {
        title: input.title,
        body: input.body,
        audience: input.audience,
        className: input.className,
        pinned: input.pinned,
        expiresAt: input.expiresAt,
        updatedAt: new Date().toISOString(),
        expectedVersion: input.expectedVersion,
      });
    } catch (error) {
      if (error instanceof AnnouncementConflictError) {
        throw new AppError(
          409,
          'ANNOUNCEMENT_CONFLICT',
          'यह सूचना अभी किसी और ने बदल दी है। ताज़ा जानकारी देखकर फिर बदलें।'
        );
      }
      throw error;
    }
    if (!updated) throw new AppError(404, 'ANNOUNCEMENT_NOT_FOUND', 'सूचना नहीं मिली।');

    await audit(session.subdomain, 'announcement.updated', 'announcement', announcementId, {
      fields: Object.keys(input).filter((key) => key !== 'expectedVersion'),
    });
    return c.json({ announcement: updated });
  });

  app.delete('/api/admin/announcements/:id', async (c) => {
    const session = c.get('session');
    await requireSessionSchool(repository, session.sub, session.subdomain);
    const announcementId = c.req.param('id');
    if (!announcementId) throw new AppError(400, 'INVALID_ANNOUNCEMENT_ID', 'सूचना आईडी आवश्यक है।');

    const deleted = await repository.deleteAnnouncement(session.subdomain, announcementId);
    if (!deleted) throw new AppError(404, 'ANNOUNCEMENT_NOT_FOUND', 'सूचना नहीं मिली।');

    await audit(session.subdomain, 'announcement.deleted', 'announcement', announcementId, {});
    return c.json({ ok: true });
  });

  // ─── Staff & teachers ───

  app.post('/api/admin/staff', async (c) => {
    const session = c.get('session');
    const school = await requireSessionSchool(repository, session.sub, session.subdomain);
    const input = createStaffSchema.parse(await readJson(c));
    if (input.classesAssigned.some((cls) => !school.classes.includes(cls))) {
      throw new AppError(400, 'INVALID_CLASS', 'कृपया मान्य कक्षा चुनें।');
    }

    const nowIso = new Date().toISOString();
    const base = {
      schoolSubdomain: session.subdomain,
      fullName: input.fullName,
      designation: input.designation,
      staffType: input.staffType,
      phone: input.phone,
      email: input.email ?? null,
      qualification: input.qualification ?? null,
      subjectsTaught: input.subjectsTaught,
      classesAssigned: input.classesAssigned,
      dateOfBirth: input.dateOfBirth ?? null,
      joinedAt: input.joinedAt ?? null,
      status: input.status,
      notes: input.notes,
      version: 0,
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    let member;
    if (input.staffCode) {
      try {
        member = await repository.createStaffMember({
          ...base,
          id: crypto.randomUUID(),
          staffCode: input.staffCode.trim().toUpperCase(),
        });
      } catch (error) {
        if (error instanceof DuplicateStaffCodeError) {
          throw new AppError(
            409,
            'STAFF_CODE_EXISTS',
            'यह स्टाफ कोड इस स्कूल में पहले से मौजूद है।'
          );
        }
        throw error;
      }
    } else {
      let created = null;
      for (let attempt = 0; attempt < 3 && !created; attempt += 1) {
        try {
          created = await repository.createStaffMember({
            ...base,
            id: crypto.randomUUID(),
            staffCode: generateStaffCode(session.subdomain),
          });
        } catch (error) {
          if (!(error instanceof DuplicateStaffCodeError)) throw error;
        }
      }
      if (!created) {
        throw new AppError(409, 'STAFF_CODE_EXISTS', 'स्टाफ कोड नहीं बन सका। कृपया फिर कोशिश करें।');
      }
      member = created;
    }

    await audit(session.subdomain, 'staff.created', 'staff', member.id, {
      staffCode: member.staffCode,
      staffType: member.staffType,
    });
    return c.json({ staff: member }, 201);
  });

  app.get('/api/admin/staff', async (c) => {
    const session = c.get('session');
    await requireSessionSchool(repository, session.sub, session.subdomain);
    const query = parseStaffQuery(c);
    const limit = clampPageSize(c.req.query('limit'));
    const offset = clampOffset(c.req.query('offset'));
    const pageResult = await repository.listStaffPage(session.subdomain, {
      staffType: query.staffType,
      status: query.status,
      searchQuery: query.searchQuery,
      limit,
      offset,
    });

    return c.json({
      staff: pageResult.staff,
      totalCount: pageResult.totalCount,
      limit,
      offset,
      hasMore: offset + pageResult.staff.length < pageResult.totalCount,
    });
  });

  app.get('/api/admin/staff/:id', async (c) => {
    const session = c.get('session');
    await requireSessionSchool(repository, session.sub, session.subdomain);
    const staffId = c.req.param('id');
    if (!staffId) throw new AppError(400, 'INVALID_STAFF_ID', 'स्टाफ आईडी आवश्यक है।');
    const member = await repository.findStaffById(session.subdomain, staffId);
    if (!member) throw new AppError(404, 'STAFF_NOT_FOUND', 'स्टाफ रिकॉर्ड नहीं मिला।');
    return c.json({ staff: member });
  });

  app.patch('/api/admin/staff/:id', async (c) => {
    const session = c.get('session');
    const school = await requireSessionSchool(repository, session.sub, session.subdomain);
    const input = updateStaffSchema.parse(await readJson(c));
    const staffId = c.req.param('id');
    if (!staffId) throw new AppError(400, 'INVALID_STAFF_ID', 'स्टाफ आईडी आवश्यक है।');
    if (
      input.classesAssigned !== undefined &&
      input.classesAssigned.some((cls) => !school.classes.includes(cls))
    ) {
      throw new AppError(400, 'INVALID_CLASS', 'कृपया मान्य कक्षा चुनें।');
    }

    let updated;
    try {
      updated = await repository.updateStaffMember(session.subdomain, staffId, {
        fullName: input.fullName,
        designation: input.designation,
        staffType: input.staffType,
        phone: input.phone,
        email: input.email,
        qualification: input.qualification,
        subjectsTaught: input.subjectsTaught,
        classesAssigned: input.classesAssigned,
        dateOfBirth: input.dateOfBirth,
        joinedAt: input.joinedAt,
        status: input.status,
        notes: input.notes,
        updatedAt: new Date().toISOString(),
        expectedVersion: input.expectedVersion,
      });
    } catch (error) {
      if (error instanceof StaffConflictError) {
        throw new AppError(
          409,
          'STAFF_CONFLICT',
          'यह स्टाफ रिकॉर्ड अभी किसी और ने बदल दिया है। ताज़ा जानकारी देखकर फिर बदलें।'
        );
      }
      throw error;
    }
    if (!updated) throw new AppError(404, 'STAFF_NOT_FOUND', 'स्टाफ रिकॉर्ड नहीं मिला।');

    await audit(session.subdomain, 'staff.updated', 'staff', staffId, {
      fields: Object.keys(input).filter((key) => key !== 'expectedVersion'),
    });
    return c.json({ staff: updated });
  });

  // ─── Exams & assignments ───

  app.post('/api/admin/exams', async (c) => {
    const session = c.get('session');
    const school = await requireSessionSchool(repository, session.sub, session.subdomain);
    const input = createExamSchema.parse(await readJson(c));
    if (input.className && !school.classes.includes(input.className)) {
      throw new AppError(400, 'INVALID_CLASS', 'कृपया मान्य कक्षा चुनें।');
    }

    const nowIso = new Date().toISOString();
    const exam = await repository.createExam({
      id: crypto.randomUUID(),
      schoolSubdomain: session.subdomain,
      title: input.title,
      examType: input.examType,
      className: input.className ?? null,
      term: input.term,
      examDate: input.examDate ?? null,
      maxMarks: input.maxMarks,
      notes: input.notes,
      version: 0,
      createdAt: nowIso,
      updatedAt: nowIso,
    });

    await audit(session.subdomain, 'exam.created', 'exam', exam.id, {
      title: exam.title,
      examType: exam.examType,
      className: exam.className,
    });
    return c.json({ exam }, 201);
  });

  app.get('/api/admin/exams', async (c) => {
    const session = c.get('session');
    await requireSessionSchool(repository, session.sub, session.subdomain);
    const query = parseExamQuery(c);
    const limit = clampPageSize(c.req.query('limit'));
    const offset = clampOffset(c.req.query('offset'));
    const pageResult = await repository.listExamsPage(session.subdomain, {
      examType: query.examType,
      className: query.className,
      searchQuery: query.searchQuery,
      limit,
      offset,
    });

    return c.json({
      exams: pageResult.exams,
      totalCount: pageResult.totalCount,
      limit,
      offset,
      hasMore: offset + pageResult.exams.length < pageResult.totalCount,
    });
  });

  app.get('/api/admin/exams/:id', async (c) => {
    const session = c.get('session');
    await requireSessionSchool(repository, session.sub, session.subdomain);
    const examId = c.req.param('id');
    if (!examId) throw new AppError(400, 'INVALID_EXAM_ID', 'परीक्षा आईडी आवश्यक है।');
    const exam = await repository.findExamById(session.subdomain, examId);
    if (!exam) throw new AppError(404, 'EXAM_NOT_FOUND', 'परीक्षा नहीं मिली।');
    return c.json({ exam });
  });

  app.patch('/api/admin/exams/:id', async (c) => {
    const session = c.get('session');
    const school = await requireSessionSchool(repository, session.sub, session.subdomain);
    const input = updateExamSchema.parse(await readJson(c));
    const examId = c.req.param('id');
    if (!examId) throw new AppError(400, 'INVALID_EXAM_ID', 'परीक्षा आईडी आवश्यक है।');
    if (input.className && !school.classes.includes(input.className)) {
      throw new AppError(400, 'INVALID_CLASS', 'कृपया मान्य कक्षा चुनें।');
    }

    let updated;
    try {
      updated = await repository.updateExam(session.subdomain, examId, {
        title: input.title,
        examType: input.examType,
        className: input.className,
        term: input.term,
        examDate: input.examDate,
        maxMarks: input.maxMarks,
        notes: input.notes,
        updatedAt: new Date().toISOString(),
        expectedVersion: input.expectedVersion,
      });
    } catch (error) {
      if (error instanceof ExamConflictError) {
        throw new AppError(
          409,
          'EXAM_CONFLICT',
          'यह परीक्षा अभी किसी और ने बदल दी है। ताज़ा जानकारी देखकर फिर बदलें।'
        );
      }
      throw error;
    }
    if (!updated) throw new AppError(404, 'EXAM_NOT_FOUND', 'परीक्षा नहीं मिली।');

    await audit(session.subdomain, 'exam.updated', 'exam', examId, {
      fields: Object.keys(input).filter((key) => key !== 'expectedVersion'),
    });
    return c.json({ exam: updated });
  });

  app.delete('/api/admin/exams/:id', async (c) => {
    const session = c.get('session');
    await requireSessionSchool(repository, session.sub, session.subdomain);
    const examId = c.req.param('id');
    if (!examId) throw new AppError(400, 'INVALID_EXAM_ID', 'परीक्षा आईडी आवश्यक है।');

    const deleted = await repository.deleteExam(session.subdomain, examId);
    if (!deleted) throw new AppError(404, 'EXAM_NOT_FOUND', 'परीक्षा नहीं मिली।');

    await audit(session.subdomain, 'exam.deleted', 'exam', examId, {});
    return c.json({ ok: true });
  });

  // ─── Fees (shulk sir + bhugtan ledger + dues) ───

  app.post('/api/admin/fee-structures', async (c) => {
    const session = c.get('session');
    const school = await requireSessionSchool(repository, session.sub, session.subdomain);
    const input = createFeeStructureSchema.parse(await readJson(c));
    if (!school.classes.includes(input.className)) {
      throw new AppError(400, 'INVALID_CLASS', 'कृपया मान्य कक्षा चुनें।');
    }

    const nowIso = new Date().toISOString();
    let structure;
    try {
      structure = await repository.createFeeStructure({
        id: crypto.randomUUID(),
        schoolSubdomain: session.subdomain,
        title: input.title,
        className: input.className,
        amountPaise: input.amountPaise,
        frequency: input.frequency,
        academicYear: input.academicYear,
        dueDate: input.dueDate ?? null,
        active: input.active,
        notes: input.notes,
        version: 0,
        createdAt: nowIso,
        updatedAt: nowIso,
      });
    } catch (error) {
      if (error instanceof DuplicateFeeStructureError) {
        throw new AppError(
          409,
          'DUPLICATE_FEE_STRUCTURE',
          'इस कक्षा और शैक्षणिक वर्ष में इसी नाम का शुल्क पहले से है।'
        );
      }
      throw error;
    }

    await audit(session.subdomain, 'fee_structure.created', 'fee_structure', structure.id, {
      title: structure.title,
      className: structure.className,
      amountPaise: structure.amountPaise,
      frequency: structure.frequency,
      academicYear: structure.academicYear,
    });
    return c.json({ structure }, 201);
  });

  app.get('/api/admin/fee-structures', async (c) => {
    const session = c.get('session');
    await requireSessionSchool(repository, session.sub, session.subdomain);
    const query = parseFeeStructureQuery(c);
    const limit = clampPageSize(c.req.query('limit'));
    const offset = clampOffset(c.req.query('offset'));
    const pageResult = await repository.listFeeStructuresPage(session.subdomain, {
      className: query.className,
      academicYear: query.academicYear,
      active: query.active === 'true' ? true : query.active === 'false' ? false : 'ALL',
      searchQuery: query.searchQuery,
      limit,
      offset,
    });

    return c.json({
      structures: pageResult.structures,
      totalCount: pageResult.totalCount,
      limit,
      offset,
      hasMore: offset + pageResult.structures.length < pageResult.totalCount,
    });
  });

  app.get('/api/admin/fee-structures/:id', async (c) => {
    const session = c.get('session');
    await requireSessionSchool(repository, session.sub, session.subdomain);
    const structureId = c.req.param('id');
    if (!structureId) throw new AppError(400, 'INVALID_FEE_STRUCTURE_ID', 'शुल्क आईडी आवश्यक है।');
    const structure = await repository.findFeeStructureById(session.subdomain, structureId);
    if (!structure) throw new AppError(404, 'FEE_STRUCTURE_NOT_FOUND', 'शुल्क विवरण नहीं मिला।');
    return c.json({ structure });
  });

  app.patch('/api/admin/fee-structures/:id', async (c) => {
    const session = c.get('session');
    const school = await requireSessionSchool(repository, session.sub, session.subdomain);
    const input = updateFeeStructureSchema.parse(await readJson(c));
    const structureId = c.req.param('id');
    if (!structureId) throw new AppError(400, 'INVALID_FEE_STRUCTURE_ID', 'शुल्क आईडी आवश्यक है।');
    if (input.className && !school.classes.includes(input.className)) {
      throw new AppError(400, 'INVALID_CLASS', 'कृपया मान्य कक्षा चुनें।');
    }

    let updated;
    try {
      updated = await repository.updateFeeStructure(session.subdomain, structureId, {
        title: input.title,
        className: input.className,
        amountPaise: input.amountPaise,
        frequency: input.frequency,
        academicYear: input.academicYear,
        dueDate: input.dueDate,
        active: input.active,
        notes: input.notes,
        updatedAt: new Date().toISOString(),
        expectedVersion: input.expectedVersion,
      });
    } catch (error) {
      if (error instanceof FeeStructureConflictError) {
        throw new AppError(
          409,
          'FEE_STRUCTURE_CONFLICT',
          'यह शुल्क विवरण अभी किसी और ने बदल दिया है। ताज़ा जानकारी देखकर फिर बदलें।'
        );
      }
      if (error instanceof DuplicateFeeStructureError) {
        throw new AppError(
          409,
          'DUPLICATE_FEE_STRUCTURE',
          'इस कक्षा और शैक्षणिक वर्ष में इसी नाम का शुल्क पहले से है।'
        );
      }
      throw error;
    }
    if (!updated) throw new AppError(404, 'FEE_STRUCTURE_NOT_FOUND', 'शुल्क विवरण नहीं मिला।');

    await audit(session.subdomain, 'fee_structure.updated', 'fee_structure', structureId, {
      fields: Object.keys(input).filter((key) => key !== 'expectedVersion'),
    });
    return c.json({ structure: updated });
  });

  app.post('/api/admin/students/:studentId/fee-payments', async (c) => {
    const session = c.get('session');
    await requireSessionSchool(repository, session.sub, session.subdomain);
    const studentId = c.req.param('studentId');
    if (!studentId) throw new AppError(400, 'INVALID_STUDENT_ID', 'छात्र आईडी आवश्यक है।');
    const student = await repository.findStudentById(session.subdomain, studentId);
    if (!student) throw new AppError(404, 'STUDENT_NOT_FOUND', 'छात्र रिकॉर्ड नहीं मिला।');

    const input = createFeePaymentSchema.parse(await readJson(c));
    if (input.structureId) {
      const structure = await repository.findFeeStructureById(session.subdomain, input.structureId);
      if (!structure) throw new AppError(404, 'FEE_STRUCTURE_NOT_FOUND', 'शुल्क विवरण नहीं मिला।');
    }

    let payment;
    try {
      payment = await repository.createFeePayment({
        id: crypto.randomUUID(),
        schoolSubdomain: session.subdomain,
        studentId,
        structureId: input.structureId ?? null,
        amountPaise: input.amountPaise,
        kind: input.kind,
        mode: input.mode,
        paidAt: input.paidAt,
        notes: input.notes,
        recordedBy: `admin:${session.subdomain}`,
        createdAt: new Date().toISOString(),
      });
    } catch (error) {
      if (error instanceof DuplicateReceiptError) {
        throw new AppError(
          409,
          'RECEIPT_CONFLICT',
          'रसीद नंबर बनाते समय टकराव हुआ। कृपया फिर प्रयास करें।'
        );
      }
      throw error;
    }

    await audit(session.subdomain, 'fee_payment.created', 'fee_payment', payment.id, {
      studentId,
      receiptNo: payment.receiptNo,
      amountPaise: payment.amountPaise,
      kind: payment.kind,
      mode: payment.mode,
    });
    return c.json({ payment }, 201);
  });

  app.get('/api/admin/students/:studentId/fee-payments', async (c) => {
    const session = c.get('session');
    await requireSessionSchool(repository, session.sub, session.subdomain);
    const studentId = c.req.param('studentId');
    if (!studentId) throw new AppError(400, 'INVALID_STUDENT_ID', 'छात्र आईडी आवश्यक है।');
    const student = await repository.findStudentById(session.subdomain, studentId);
    if (!student) throw new AppError(404, 'STUDENT_NOT_FOUND', 'छात्र रिकॉर्ड नहीं मिला।');

    const payments = await repository.listFeePaymentsByStudent(session.subdomain, studentId);
    const totalCollectedPaise = payments.reduce((sum, payment) => sum + payment.amountPaise, 0);
    return c.json({ payments, totalCollectedPaise });
  });

  app.get('/api/admin/fees/dues', async (c) => {
    const session = c.get('session');
    await requireSessionSchool(repository, session.sub, session.subdomain);
    const query = parseFeeDuesQuery(c);
    const academicYear = query.academicYear ?? currentAcademicYear(new Date());
    const asOf = query.asOf ?? toDateKey(new Date());
    const rows = await repository.listFeeDues(session.subdomain, {
      className: query.className,
      academicYear,
      asOf,
    });

    const totals = rows.reduce(
      (acc, row) => ({
        expectedPaise: acc.expectedPaise + row.expectedPaise,
        collectedPaise: acc.collectedPaise + row.collectedPaise,
        balancePaise: acc.balancePaise + row.balancePaise,
      }),
      { expectedPaise: 0, collectedPaise: 0, balancePaise: 0 }
    );
    return c.json({
      academicYear,
      asOf,
      rows,
      totals: { ...totals, studentCount: rows.length },
    });
  });

  // ─── Timetable (lessons) ───

  app.post('/api/admin/lessons', async (c) => {
    const session = c.get('session');
    const school = await requireSessionSchool(repository, session.sub, session.subdomain);
    const input = createLessonSchema.parse(await readJson(c));
    if (!school.classes.includes(input.className)) {
      throw new AppError(400, 'INVALID_CLASS', 'कृपया मान्य कक्षा चुनें।');
    }
    if (input.teacherId) {
      const teacher = await repository.findStaffById(session.subdomain, input.teacherId);
      if (!teacher) throw new AppError(404, 'STAFF_NOT_FOUND', 'शिक्षक रिकॉर्ड नहीं मिला।');
    }

    const nowIso = new Date().toISOString();
    const lesson = await repository.createLesson({
      id: crypto.randomUUID(),
      schoolSubdomain: session.subdomain,
      className: input.className,
      subject: input.subject,
      teacherId: input.teacherId ?? null,
      day: input.day,
      startTime: input.startTime,
      endTime: input.endTime,
      period: input.period ?? null,
      room: input.room,
      notes: input.notes,
      version: 0,
      createdAt: nowIso,
      updatedAt: nowIso,
    });

    await audit(session.subdomain, 'lesson.created', 'lesson', lesson.id, {
      className: lesson.className,
      day: lesson.day,
      subject: lesson.subject,
    });
    return c.json({ lesson }, 201);
  });

  app.get('/api/admin/lessons', async (c) => {
    const session = c.get('session');
    await requireSessionSchool(repository, session.sub, session.subdomain);
    const query = parseLessonQuery(c);
    const limit = clampPageSize(c.req.query('limit'));
    const offset = clampOffset(c.req.query('offset'));
    const pageResult = await repository.listLessonsPage(session.subdomain, {
      className: query.className,
      day: query.day,
      searchQuery: query.searchQuery,
      limit,
      offset,
    });

    return c.json({
      lessons: pageResult.lessons,
      totalCount: pageResult.totalCount,
      limit,
      offset,
      hasMore: offset + pageResult.lessons.length < pageResult.totalCount,
    });
  });

  app.get('/api/admin/lessons/:id', async (c) => {
    const session = c.get('session');
    await requireSessionSchool(repository, session.sub, session.subdomain);
    const lessonId = c.req.param('id');
    if (!lessonId) throw new AppError(400, 'INVALID_LESSON_ID', 'लेसन आईडी आवश्यक है।');
    const lesson = await repository.findLessonById(session.subdomain, lessonId);
    if (!lesson) throw new AppError(404, 'LESSON_NOT_FOUND', 'लेसन नहीं मिला।');
    return c.json({ lesson });
  });

  app.patch('/api/admin/lessons/:id', async (c) => {
    const session = c.get('session');
    const school = await requireSessionSchool(repository, session.sub, session.subdomain);
    const input = updateLessonSchema.parse(await readJson(c));
    const lessonId = c.req.param('id');
    if (!lessonId) throw new AppError(400, 'INVALID_LESSON_ID', 'लेसन आईडी आवश्यक है।');
    if (input.className !== undefined && !school.classes.includes(input.className)) {
      throw new AppError(400, 'INVALID_CLASS', 'कृपया मान्य कक्षा चुनें।');
    }
    if (input.teacherId) {
      const teacher = await repository.findStaffById(session.subdomain, input.teacherId);
      if (!teacher) throw new AppError(404, 'STAFF_NOT_FOUND', 'शिक्षक रिकॉर्ड नहीं मिला।');
    }

    const current = await repository.findLessonById(session.subdomain, lessonId);
    if (!current) throw new AppError(404, 'LESSON_NOT_FOUND', 'लेसन नहीं मिला।');
    const mergedStart = input.startTime ?? current.startTime;
    const mergedEnd = input.endTime ?? current.endTime;
    if (mergedEnd <= mergedStart) {
      throw new AppError(400, 'INVALID_TIME', 'समाप्ति समय शुरुआत के बाद होना चाहिए।');
    }

    let updated;
    try {
      updated = await repository.updateLesson(session.subdomain, lessonId, {
        className: input.className,
        subject: input.subject,
        teacherId: input.teacherId,
        day: input.day,
        startTime: input.startTime,
        endTime: input.endTime,
        period: input.period,
        room: input.room,
        notes: input.notes,
        updatedAt: new Date().toISOString(),
        expectedVersion: input.expectedVersion,
      });
    } catch (error) {
      if (error instanceof LessonConflictError) {
        throw new AppError(
          409,
          'LESSON_CONFLICT',
          'यह लेसन अभी किसी और ने बदल दिया है। ताज़ा जानकारी देखकर फिर बदलें।'
        );
      }
      throw error;
    }
    if (!updated) throw new AppError(404, 'LESSON_NOT_FOUND', 'लेसन नहीं मिला।');

    await audit(session.subdomain, 'lesson.updated', 'lesson', lessonId, {
      fields: Object.keys(input).filter((key) => key !== 'expectedVersion'),
    });
    return c.json({ lesson: updated });
  });

  app.delete('/api/admin/lessons/:id', async (c) => {
    const session = c.get('session');
    await requireSessionSchool(repository, session.sub, session.subdomain);
    const lessonId = c.req.param('id');
    if (!lessonId) throw new AppError(400, 'INVALID_LESSON_ID', 'लेसन आईडी आवश्यक है।');

    const deleted = await repository.deleteLesson(session.subdomain, lessonId);
    if (!deleted) throw new AppError(404, 'LESSON_NOT_FOUND', 'लेसन नहीं मिला।');

    await audit(session.subdomain, 'lesson.deleted', 'lesson', lessonId, {});
    return c.json({ ok: true });
  });

  // ─── Parents (guardians) ───

  app.post('/api/admin/parents', async (c) => {
    const session = c.get('session');
    await requireSessionSchool(repository, session.sub, session.subdomain);
    const input = createParentSchema.parse(await readJson(c));

    const nowIso = new Date().toISOString();
    let parent;
    try {
      parent = await repository.createParent({
        id: crypto.randomUUID(),
        schoolSubdomain: session.subdomain,
        fullName: input.fullName,
        relation: input.relation,
        phone: input.phone,
        email: input.email ?? null,
        address: input.address,
        notes: input.notes,
        version: 0,
        createdAt: nowIso,
        updatedAt: nowIso,
      });
    } catch (error) {
      if (error instanceof DuplicatePhoneError) {
        throw new AppError(
          409,
          'PARENT_PHONE_EXISTS',
          'यह फ़ोन नंबर इस स्कूल में पहले से किसी अभिभावक के पास है।'
        );
      }
      throw error;
    }

    await audit(session.subdomain, 'parent.created', 'parent', parent.id, {
      phone: parent.phone,
    });
    return c.json({ parent }, 201);
  });

  app.get('/api/admin/parents', async (c) => {
    const session = c.get('session');
    await requireSessionSchool(repository, session.sub, session.subdomain);
    const query = parseParentQuery(c);
    const limit = clampPageSize(c.req.query('limit'));
    const offset = clampOffset(c.req.query('offset'));
    const pageResult = await repository.listParentsPage(session.subdomain, {
      searchQuery: query.searchQuery,
      limit,
      offset,
    });

    return c.json({
      parents: pageResult.parents,
      totalCount: pageResult.totalCount,
      limit,
      offset,
      hasMore: offset + pageResult.parents.length < pageResult.totalCount,
    });
  });

  app.get('/api/admin/parents/:id', async (c) => {
    const session = c.get('session');
    await requireSessionSchool(repository, session.sub, session.subdomain);
    const parentId = c.req.param('id');
    if (!parentId) throw new AppError(400, 'INVALID_PARENT_ID', 'अभिभावक आईडी आवश्यक है।');
    const parent = await repository.findParentById(session.subdomain, parentId);
    if (!parent) throw new AppError(404, 'PARENT_NOT_FOUND', 'अभिभावक रिकॉर्ड नहीं मिला।');
    return c.json({ parent });
  });

  app.patch('/api/admin/parents/:id', async (c) => {
    const session = c.get('session');
    await requireSessionSchool(repository, session.sub, session.subdomain);
    const input = updateParentSchema.parse(await readJson(c));
    const parentId = c.req.param('id');
    if (!parentId) throw new AppError(400, 'INVALID_PARENT_ID', 'अभिभावक आईडी आवश्यक है।');

    let updated;
    try {
      updated = await repository.updateParent(session.subdomain, parentId, {
        fullName: input.fullName,
        relation: input.relation,
        phone: input.phone,
        email: input.email,
        address: input.address,
        notes: input.notes,
        updatedAt: new Date().toISOString(),
        expectedVersion: input.expectedVersion,
      });
    } catch (error) {
      if (error instanceof ParentConflictError) {
        throw new AppError(
          409,
          'PARENT_CONFLICT',
          'यह अभिभावक रिकॉर्ड अभी किसी और ने बदल दिया है। ताज़ा जानकारी देखकर फिर बदलें।'
        );
      }
      if (error instanceof DuplicatePhoneError) {
        throw new AppError(
          409,
          'PARENT_PHONE_EXISTS',
          'यह फ़ोन नंबर इस स्कूल में पहले से किसी अभिभावक के पास है।'
        );
      }
      throw error;
    }
    if (!updated) throw new AppError(404, 'PARENT_NOT_FOUND', 'अभिभावक रिकॉर्ड नहीं मिला।');

    await audit(session.subdomain, 'parent.updated', 'parent', parentId, {
      fields: Object.keys(input).filter((key) => key !== 'expectedVersion'),
    });
    return c.json({ parent: updated });
  });

  app.delete('/api/admin/parents/:id', async (c) => {
    const session = c.get('session');
    await requireSessionSchool(repository, session.sub, session.subdomain);
    const parentId = c.req.param('id');
    if (!parentId) throw new AppError(400, 'INVALID_PARENT_ID', 'अभिभावक आईडी आवश्यक है।');

    const deleted = await repository.deleteParent(session.subdomain, parentId);
    if (!deleted) throw new AppError(404, 'PARENT_NOT_FOUND', 'अभिभावक रिकॉर्ड नहीं मिला।');

    await audit(session.subdomain, 'parent.deleted', 'parent', parentId, {});
    return c.json({ ok: true });
  });

  app.post('/api/admin/students/:id/parents', async (c) => {
    const session = c.get('session');
    await requireSessionSchool(repository, session.sub, session.subdomain);
    const studentId = c.req.param('id');
    if (!studentId) throw new AppError(400, 'INVALID_STUDENT_ID', 'छात्र आईडी आवश्यक है।');
    const input = linkParentSchema.parse(await readJson(c));

    const student = await repository.findStudentById(session.subdomain, studentId);
    if (!student) throw new AppError(404, 'STUDENT_NOT_FOUND', 'छात्र रिकॉर्ड नहीं मिला।');
    const parent = await repository.findParentById(session.subdomain, input.parentId);
    if (!parent) throw new AppError(404, 'PARENT_NOT_FOUND', 'अभिभावक रिकॉर्ड नहीं मिला।');

    const linked = await repository.linkStudentParent(
      session.subdomain,
      student.id,
      parent.id
    );
    if (!linked) {
      throw new AppError(
        409,
        'PARENT_ALREADY_LINKED',
        'यह अभिभावक इस छात्र से पहले से जुड़ा हुआ है।'
      );
    }

    await audit(session.subdomain, 'student_parent.linked', 'student', student.id, {
      parentId: parent.id,
    });
    return c.json({ parent }, 201);
  });

  app.get('/api/admin/students/:id/parents', async (c) => {
    const session = c.get('session');
    await requireSessionSchool(repository, session.sub, session.subdomain);
    const studentId = c.req.param('id');
    if (!studentId) throw new AppError(400, 'INVALID_STUDENT_ID', 'छात्र आईडी आवश्यक है।');
    const student = await repository.findStudentById(session.subdomain, studentId);
    if (!student) throw new AppError(404, 'STUDENT_NOT_FOUND', 'छात्र रिकॉर्ड नहीं मिला।');
    const parents = await repository.listParentsByStudent(session.subdomain, student.id);
    return c.json({ parents });
  });

  app.delete('/api/admin/students/:id/parents/:parentId', async (c) => {
    const session = c.get('session');
    await requireSessionSchool(repository, session.sub, session.subdomain);
    const studentId = c.req.param('id');
    const parentId = c.req.param('parentId');
    if (!studentId) throw new AppError(400, 'INVALID_STUDENT_ID', 'छात्र आईडी आवश्यक है।');
    if (!parentId) throw new AppError(400, 'INVALID_PARENT_ID', 'अभिभावक आईडी आवश्यक है।');

    const student = await repository.findStudentById(session.subdomain, studentId);
    if (!student) throw new AppError(404, 'STUDENT_NOT_FOUND', 'छात्र रिकॉर्ड नहीं मिला।');

    const unlinked = await repository.unlinkStudentParent(
      session.subdomain,
      student.id,
      parentId
    );
    if (!unlinked) {
      throw new AppError(404, 'PARENT_NOT_FOUND', 'यह अभिभावक इस छात्र से जुड़ा नहीं है।');
    }

    await audit(session.subdomain, 'student_parent.unlinked', 'student', student.id, {
      parentId,
    });
    return c.json({ ok: true });
  });

  app.get('/api/admin/parents/:id/students', async (c) => {
    const session = c.get('session');
    await requireSessionSchool(repository, session.sub, session.subdomain);
    const parentId = c.req.param('id');
    if (!parentId) throw new AppError(400, 'INVALID_PARENT_ID', 'अभिभावक आईडी आवश्यक है।');
    const parent = await repository.findParentById(session.subdomain, parentId);
    if (!parent) throw new AppError(404, 'PARENT_NOT_FOUND', 'अभिभावक रिकॉर्ड नहीं मिला।');
    const students = await repository.listStudentsByParent(session.subdomain, parent.id);
    return c.json({ students });
  });

  /** DPDP data portability: school apna poora data ek JSON file me le sakta hai. */
  app.get('/api/admin/export.json', async (c) => {
    const session = c.get('session');
    await requireSessionSchool(repository, session.sub, session.subdomain);

    const school = await repository.getSchool(session.subdomain);
    if (!school) throw new AppError(404, 'SCHOOL_NOT_FOUND', 'यह स्कूल नहीं मिला।');

    const leads = await repository.listLeads(session.subdomain);
    const audit = await repository.listAudit(session.subdomain, 200);

    await auditLogExport(session.subdomain);

    const payload = {
      exportedAt: new Date().toISOString(),
      school: toPublicSchool(toSchoolConfig(school)),
      leads,
      audit,
    };

    return c.body(JSON.stringify(payload, null, 2), 200, {
      'Content-Type': 'application/json; charset=utf-8',
      'Content-Disposition': `attachment; filename="${session.subdomain}-data-${toDateKey(new Date())}.json"`,
    });
  });

  app.get('/api/admin/leads/export.csv', async (c) => {
    const session = c.get('session');
    await requireSessionSchool(repository, session.sub, session.subdomain);
    const query = parseLeadQuery(c);
    const leads = await repository.listLeads(session.subdomain);
    const filtered = filterSchoolLeads(leads, {
      className: query.className,
      status: query.status,
      dateRange: query.dateRange,
      searchQuery: query.searchQuery,
    });
    const lang = c.req.query('lang') === 'en' ? 'en' : 'hi';
    const csv = exportLeadsToCsv(filtered, lang);
    const filename = `${session.subdomain}-admission-leads-${toDateKey(new Date())}.csv`;

    return c.body(csv, 200, {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': `attachment; filename="${filename}"`,
    });
  });

  return app;
}

function safeExecutionCtx(c: Context<AppEnv>): { waitUntil(p: Promise<unknown>): void } | undefined {
  try {
    return c.executionCtx;
  } catch {
    return undefined;
  }
}

async function requireSessionSchool(
  repository: Repository,
  sessionSchoolId: string,
  sessionSubdomain: string
): Promise<SchoolRecord> {
  const school = await repository.getSchool(sessionSubdomain);
  if (!school || school.id !== sessionSchoolId) {
    throw new AppError(403, 'TENANT_ISOLATION_VIOLATION', 'सेशन और स्कूल मेल नहीं खाते।');
  }
  return school;
}

function parseLeadQuery(c: Context<AppEnv>) {
  const raw = Object.fromEntries(new URL(c.req.url).searchParams.entries());
  const cleaned = Object.fromEntries(
    Object.entries(raw).filter(([, value]) => value !== '')
  );
  return leadQuerySchema.parse(cleaned);
}

function parseStudentQuery(c: Context<AppEnv>) {
  const raw = Object.fromEntries(new URL(c.req.url).searchParams.entries());
  const cleaned = Object.fromEntries(
    Object.entries(raw).filter(([, value]) => value !== '')
  );
  return studentQuerySchema.parse(cleaned);
}

function parseAttendanceQuery(c: Context<AppEnv>) {
  const raw = Object.fromEntries(new URL(c.req.url).searchParams.entries());
  const cleaned = Object.fromEntries(
    Object.entries(raw).filter(([, value]) => value !== '')
  );
  return attendanceQuerySchema.parse(cleaned);
}

function parseAnnouncementQuery(c: Context<AppEnv>) {
  const raw = Object.fromEntries(new URL(c.req.url).searchParams.entries());
  const cleaned = Object.fromEntries(
    Object.entries(raw).filter(([, value]) => value !== '')
  );
  return announcementQuerySchema.parse(cleaned);
}

/** Server-generated admission number, e.g. ADM-TEST-A1B2C3D4. Collision par caller retry karta hai. */
function generateAdmissionNo(subdomain: string): string {
  const prefix = normalizeSubdomain(subdomain).slice(0, 4).toUpperCase().padEnd(3, 'X');
  return `ADM-${prefix}-${crypto.randomUUID().slice(0, 8).toUpperCase()}`;
}

/** Server-generated staff code, e.g. STF-TEST-A1B2C3D4. */
function generateStaffCode(subdomain: string): string {
  const prefix = normalizeSubdomain(subdomain).slice(0, 4).toUpperCase().padEnd(3, 'X');
  return `STF-${prefix}-${crypto.randomUUID().slice(0, 8).toUpperCase()}`;
}

function parseStaffQuery(c: Context<AppEnv>) {
  const raw = Object.fromEntries(new URL(c.req.url).searchParams.entries());
  const cleaned = Object.fromEntries(
    Object.entries(raw).filter(([, value]) => value !== '')
  );
  return staffQuerySchema.parse(cleaned);
}

function parseExamQuery(c: Context<AppEnv>) {
  const raw = Object.fromEntries(new URL(c.req.url).searchParams.entries());
  const cleaned = Object.fromEntries(
    Object.entries(raw).filter(([, value]) => value !== '')
  );
  return examQuerySchema.parse(cleaned);
}

function parseFeeStructureQuery(c: Context<AppEnv>) {
  const raw = Object.fromEntries(new URL(c.req.url).searchParams.entries());
  const cleaned = Object.fromEntries(
    Object.entries(raw).filter(([, value]) => value !== '')
  );
  return feeStructureQuerySchema.parse(cleaned);
}

function parseFeeDuesQuery(c: Context<AppEnv>) {
  const raw = Object.fromEntries(new URL(c.req.url).searchParams.entries());
  const cleaned = Object.fromEntries(
    Object.entries(raw).filter(([, value]) => value !== '')
  );
  return feeDuesQuerySchema.parse(cleaned);
}

/** Aaj ke academic year ka naam (April–Mar): April ke baad naya saal. */
function currentAcademicYear(now: Date): string {
  const startYear = now.getMonth() >= 3 ? now.getFullYear() : now.getFullYear() - 1;
  return `${startYear}-${String((startYear + 1) % 100).padStart(2, '0')}`;
}

function parseLessonQuery(c: Context<AppEnv>) {
  const raw = Object.fromEntries(new URL(c.req.url).searchParams.entries());
  const cleaned = Object.fromEntries(
    Object.entries(raw).filter(([, value]) => value !== '')
  );
  return lessonQuerySchema.parse(cleaned);
}

function parseParentQuery(c: Context<AppEnv>) {
  const raw = Object.fromEntries(new URL(c.req.url).searchParams.entries());
  const cleaned = Object.fromEntries(
    Object.entries(raw).filter(([, value]) => value !== '')
  );
  return parentQuerySchema.parse(cleaned);
}

const MAX_BODY_BYTES = 256 * 1024;

async function readJson(c: Context): Promise<unknown> {
  const contentLength = Number(c.req.header('content-length'));
  if (Number.isFinite(contentLength) && contentLength > MAX_BODY_BYTES) {
    throw new AppError(413, 'PAYLOAD_TOO_LARGE', 'अनुरोध का डेटा बहुत बड़ा है।');
  }
  try {
    const text = await c.req.text();
    // Bytes me ginna (UTF-16 chars nahi) — Devanagari payload ~3x bada hota hai.
    if (new TextEncoder().encode(text).length > MAX_BODY_BYTES) {
      throw new AppError(413, 'PAYLOAD_TOO_LARGE', 'अनुरोध का डेटा बहुत बड़ा है।');
    }
    return text ? JSON.parse(text) : null;
  } catch (error) {
    if (error instanceof AppError) throw error;
    throw new AppError(400, 'INVALID_JSON', 'अनुरोध का डेटा अमान्य JSON है।');
  }
}

async function requirePlatformToken(c: Context<AppEnv>, env: Env): Promise<void> {
  const provided = c.req.header('x-platform-admin-token') ?? '';
  const expected = env.PLATFORM_SETUP_TOKEN;
  if (!expected || !(await safeStringEqual(provided, expected))) {
    throw new AppError(
      403,
      'PLATFORM_TOKEN_REQUIRED',
      'नया स्कूल बनाने के लिए मान्य प्लेटफ़ॉर्म एडमिन टोकन आवश्यक है।'
    );
  }
}

function enforceRateLimit(
  limiter: ReturnType<typeof createRateLimiter>,
  c: Context<AppEnv>,
  scope: string,
  binding?: RateLimitBinding
): Promise<void> {
  const key = `${scope}:${clientKey(c)}`;

  if (binding) {
    return binding
      .limit({ key })
      .then(({ success }) => {
        if (!success) {
          c.header('Retry-After', '60');
          throw new AppError(
            429,
            'RATE_LIMITED',
            'बहुत अधिक अनुरोध। कृपया कुछ देर बाद पुनः प्रयास करें।'
          );
        }
      })
      .catch((error: unknown) => {
        if (error instanceof AppError) throw error;
        // Binding fail ho jaye to bhi request block na ho: in-memory fallback chalega.
        console.warn('Edge rate limit binding failed; in-memory limiter par fallback', error);
        enforceInMemoryRateLimit(limiter, c, key);
      });
  }

  enforceInMemoryRateLimit(limiter, c, key);
  return Promise.resolve();
}

function enforceInMemoryRateLimit(
  limiter: ReturnType<typeof createRateLimiter>,
  c: Context<AppEnv>,
  key: string
): void {
  const result = limiter.check(key);
  if (!result.allowed) {
    c.header('Retry-After', String(result.retryAfterSeconds));
    throw new AppError(
      429,
      'RATE_LIMITED',
      `बहुत अधिक अनुरोध। कृपया ${result.retryAfterSeconds} सेकंड बाद पुनः प्रयास करें।`
    );
  }
}

/**
 * Digest-compare: dono strings pehle SHA-256 hash karo (hashResetToken),
 * phir fixed-length digests constant-time compare karo. Isse platform token
 * ki LENGTH par timing leak nahi hota (pehle length mismatch par
 * early-return tha).
 */
async function safeStringEqual(a: string, b: string): Promise<boolean> {
  const [digestA, digestB] = await Promise.all([hashResetToken(a), hashResetToken(b)]);
  if (digestA.length !== digestB.length) return false;
  let diff = 0;
  for (let i = 0; i < digestA.length; i += 1) diff |= digestA.charCodeAt(i) ^ digestB.charCodeAt(i);
  return diff === 0;
}

function lastTenDigits(phone: string): string {
  return phone.replace(/\D/g, '').slice(-10);
}

function randomSeed(): number {
  const values = crypto.getRandomValues(new Uint32Array(1));
  return 1000 + (values[0] % 9000);
}


const DEFAULT_PAGE_SIZE = 200;
const MAX_PAGE_SIZE = 500;

/** Leads list ek page me — default 200, max 500. */
function clampPageSize(raw: string | undefined): number {
  const value = Number(raw);
  if (!Number.isFinite(value) || value <= 0) return DEFAULT_PAGE_SIZE;
  return Math.min(Math.floor(value), MAX_PAGE_SIZE);
}

function clampOffset(raw: string | undefined): number {
  const value = Number(raw);
  return Number.isFinite(value) && value > 0 ? Math.floor(value) : 0;
}

function numericEnv(raw: string | undefined, fallback: number): number {
  const value = Number(raw);
  return Number.isFinite(value) && value > 0 ? value : fallback;
}
