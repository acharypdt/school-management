import { Hono } from 'hono';
import { secureHeaders } from 'hono/secure-headers';
import type { Context } from 'hono';
import {
  createAdmissionLead,
  createSessionToken,
  exportLeadsToCsv,
  filterSchoolLeads,
  hashPin,
  normalizeSubdomain,
  registerSchoolByConfig,
  toPublicSchool,
  toDateKey,
  verifyPin,
  type AdmissionLead,
  type CreateLeadInput,
  type NewSchoolConfigInput,
  type RegisterSchoolApiInput,
  type SchoolConfig,
} from '@pragya/shared';
import {
  changePinSchema,
  createLeadSchema,
  leadQuerySchema,
  loginSchema,
  referenceLookupSchema,
  registerSchoolSchema,
  signupSchema,
  updateLeadSchema,
  updateSchoolSchema,
} from '@pragya/shared';
import { createDb } from './db/client';
import {
  DrizzleRepository,
  DuplicateReferenceError,
  isUniqueViolation,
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
import type { RateLimitBinding } from './lib/rate-limit';
import {
  deleteSessionCookie,
  requireSession,
  setSessionCookie,
  type AppEnv,
} from './middleware/session';

const MAX_REFERENCE_ATTEMPTS = 6;

// Valid-format PBKDF2 hash that never matches any PIN. Used only to burn the
// same CPU time on unknown-subdomain logins (timing side-channel defense).
const DUMMY_PIN_HASH =
  'pbkdf2_sha256$150000$AAECAwQFBgcICQoLDA0ODw$AAECAwQFBgcICQoLDA0ODxAREhMUFRYXGBkaGxwdHh8';

export interface AppOptions {
  /** Tests ya custom transport ke liye override; null = WhatsApp band. */
  whatsapp?: WhatsAppClient | null;
}

export function createApp(env: Env, injectedRepository?: Repository, options?: AppOptions) {
  const warnings = validateEnv(env);
  if (warnings.length > 0) console.warn('API configuration warnings:', warnings);

  const repository =
    injectedRepository ??
    new DrizzleRepository(
      createDb(env.DATABASE_URL || 'postgresql://invalid:invalid@localhost:5432/invalid')
    );

  const rateLimiter = createRateLimiter({
    windowMs: numericEnv(env.RATE_LIMIT_WINDOW_MS, 60_000),
    max: numericEnv(env.RATE_LIMIT_MAX, 30),
  });

  // Per-account brute-force protection (IP rate limit ke upar).
  const maxLoginAttempts = numericEnv(env.MAX_LOGIN_ATTEMPTS, 5);
  const loginLockMs = numericEnv(env.LOGIN_LOCK_MINUTES, 15) * 60_000;

  const whatsapp = options?.whatsapp === undefined ? createWhatsAppClient(env) : options.whatsapp;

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

  // TEMP DIAGNOSTIC (remove after signup-500 root cause found): reports which
  // signup step throws in production, without leaking secrets.
  app.post('/api/_diag/signup', async (c) => {
    const steps: Array<{ step: string; ok?: boolean; error?: string }> = [];
    const run = async (name: string, fn: () => Promise<unknown>) => {
      try {
        const value = await fn();
        steps.push({ step: name, ok: true });
        return value;
      } catch (e) {
        steps.push({
          step: name,
          ok: false,
          error: e instanceof Error ? `${e.name}: ${e.message}` : String(e),
        });
        throw e;
      }
    };
    try {
      const body = (await run('readJson', () => readJson(c))) as Record<string, unknown>;
      const input = (await run('parseSignup', async () =>
        signupSchema.parse(body)
      )) as ReturnType<typeof signupSchema.parse>;
      const existing = (await run('listSchools', () => repository.listSchools())) as SchoolRecord[];
      const created = await run('createTenant', () => createTenant(input));
      await run('audit', () =>
        repository.recordAudit({
          schoolSubdomain: created.subdomain,
          actor: `admin:${created.subdomain}`,
          action: 'school.created',
          entityType: 'school',
          entityId: created.id,
          details: { via: 'diag' },
        })
      );
      await run('sessionToken', () =>
        createSessionToken(
          { sub: created.id, subdomain: created.subdomain, role: 'school_admin' },
          env.SESSION_SECRET
        )
      );
      return c.json({ steps, envChecks: {
        hasDb: Boolean(env.DATABASE_URL),
        secretLen: env.SESSION_SECRET?.length ?? 0,
        hasPlatform: Boolean(env.PLATFORM_SETUP_TOKEN),
        existingCount: existing.length,
      } });
    } catch {
      return c.json({ steps, envChecks: {
        hasDb: Boolean(env.DATABASE_URL),
        secretLen: env.SESSION_SECRET?.length ?? 0,
        hasPlatform: Boolean(env.PLATFORM_SETUP_TOKEN),
      } }, 500);
    }
  });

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
    requirePlatformToken(c, env);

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
    const token = await createSessionToken(
      { sub: created.id, subdomain: created.subdomain, role: 'school_admin' },
      env.SESSION_SECRET
    );
    setSessionCookie(c, token, env);

    return c.json({ school: toPublicSchool(toSchoolConfig(created)) }, 201);
  });

  async function createTenant(input: RegisterSchoolApiInput): Promise<SchoolRecord> {
    const existing = await repository.listSchools();
    if (existing.some((record) => record.subdomain === normalizeSubdomain(input.subdomain))) {
      throw new AppError(409, 'DUPLICATE_SUBDOMAIN', `सबडोमेन '${input.subdomain}' पहले से पंजीकृत है।`);
    }

    const configInput: NewSchoolConfigInput = {
      subdomain: input.subdomain,
      displayNameHi: input.displayNameHi,
      displayNameEn: input.displayNameEn || input.displayNameHi,
      cityHi: input.cityHi || 'भारत',
      cityEn: input.cityEn || input.cityHi || 'India',
      whatsappNumber: input.whatsappNumber,
      adminPin: 'placeholder',
      adminEmail: input.adminEmail || `principal@${normalizeSubdomain(input.subdomain)}.edu.in`,
      classes: input.classes,
      visibleFields: input.visibleFields,
      features: input.features,
    };

    const nextSchools = registerSchoolByConfig(
      existing.map((record) => toSchoolConfig(record)),
      configInput
    );
    const createdConfig = nextSchools[nextSchools.length - 1];
    const adminPinHash = await hashPin(input.adminPin);

    let created: SchoolRecord;
    try {
      created = await repository.createSchool({
        subdomain: createdConfig.subdomain,
        displayNameHi: createdConfig.displayNameHi,
        displayNameEn: createdConfig.displayNameEn,
        cityHi: createdConfig.cityHi,
        cityEn: createdConfig.cityEn,
        whatsappNumber: createdConfig.whatsappNumber,
        adminPinHash,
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
    const record = await repository.getSchool(input.subdomain);
    if (!record) {
      // Timing equalization: unknown subdomain par bhi ek PBKDF2 verify
      // chalao taaki response time se school ki maujudgi na pata chale.
      await verifyPin(input.pin, DUMMY_PIN_HASH).catch(() => false);
      throw new AppError(401, 'INVALID_CREDENTIALS', 'सबडोमेन या पिन गलत है।');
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

    const valid = await verifyPin(input.pin, record.adminPinHash);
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
        `सबडोमेन या पिन गलत है। ${remaining} प्रयास शेष हैं।`
      );
    }

    await repository.resetLoginFailures(record.subdomain);
    await audit(record.subdomain, 'auth.login', 'school', record.id);

    const token = await createSessionToken(
      { sub: record.id, subdomain: record.subdomain, role: 'school_admin' },
      env.SESSION_SECRET
    );
    setSessionCookie(c, token, env);

    return c.json({ school: toPublicSchool(toSchoolConfig(record)) });
  });

  app.post('/api/auth/logout', (c) => {
    deleteSessionCookie(c, env);
    return c.json({ ok: true });
  });

  /** School apna admin PIN khud badal sakta hai (current PIN verify karke). */
  app.post('/api/auth/change-pin', requireSession, async (c) => {
    const session = c.get('session');
    const input = changePinSchema.parse(await readJson(c));

    const record = await repository.getSchool(session.subdomain);
    if (!record || record.id !== session.sub) {
      throw new AppError(401, 'INVALID_SESSION', 'सेशन अमान्य है। कृपया पुनः लॉगिन करें।');
    }

    const valid = await verifyPin(input.currentPin, record.adminPinHash);
    if (!valid) {
      throw new AppError(401, 'INVALID_CURRENT_PIN', 'वर्तमान पिन गलत है।');
    }

    await repository.updateAdminPin(record.subdomain, await hashPin(input.newPin));
    await repository.resetLoginFailures(record.subdomain);
    await audit(record.subdomain, 'auth.pin_changed', 'school', record.id);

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

    const updated = await repository.updateLead(session.subdomain, leadId, {
      status: input.status,
      notes: input.notes,
      updatedAt: new Date().toISOString(),
    });
    if (!updated) throw new AppError(404, 'LEAD_NOT_FOUND', 'लीड नहीं मिली।');

    await audit(session.subdomain, 'lead.updated', 'lead', leadId, {
      status: input.status ?? null,
      notesChanged: input.notes !== undefined,
    });

    return c.json({ lead: updated });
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

const MAX_BODY_BYTES = 256 * 1024;

async function readJson(c: Context): Promise<unknown> {
  const contentLength = Number(c.req.header('content-length'));
  if (Number.isFinite(contentLength) && contentLength > MAX_BODY_BYTES) {
    throw new AppError(413, 'PAYLOAD_TOO_LARGE', 'अनुरोध का डेटा बहुत बड़ा है।');
  }
  try {
    const text = await c.req.text();
    if (text.length > MAX_BODY_BYTES) {
      throw new AppError(413, 'PAYLOAD_TOO_LARGE', 'अनुरोध का डेटा बहुत बड़ा है।');
    }
    return text ? JSON.parse(text) : null;
  } catch (error) {
    if (error instanceof AppError) throw error;
    throw new AppError(400, 'INVALID_JSON', 'अनुरोध का डेटा अमान्य JSON है।');
  }
}

function requirePlatformToken(c: Context<AppEnv>, env: Env): void {
  const provided = c.req.header('x-platform-admin-token') ?? '';
  if (!env.PLATFORM_SETUP_TOKEN || !safeStringEqual(provided, env.PLATFORM_SETUP_TOKEN)) {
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

function safeStringEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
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
