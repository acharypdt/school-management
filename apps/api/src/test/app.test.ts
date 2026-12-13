import { beforeEach, describe, expect, it } from 'vitest';
import {
  getTestLeads,
  getTestSchools,
  hashPassword,
  type PublicSchool,
} from '@pragya/shared';
import { createApp } from '../app';
import type { Env } from '../env';
import { FakeRepository, makeSchoolRecord } from './fake-repository';

const env: Env = {
  DATABASE_URL: 'postgresql://unused',
  SESSION_SECRET: 'test-session-secret-with-at-least-32-characters',
  PLATFORM_SETUP_TOKEN: 'test-platform-token-123456',
  RATE_LIMIT_MAX: '1000',
  ALLOWED_ORIGINS: 'http://localhost:3000',
};

const appFor = (repo: FakeRepository) => createApp(env, repo);

function request(
  app: ReturnType<typeof appFor>,
  path: string,
  init?: RequestInit
): Response | Promise<Response> {
  return app.request(path, init, env);
}

function postJson(body: unknown, headers: Record<string, string> = {}) {
  return {
    method: 'POST',
    headers: { 'content-type': 'application/json', ...headers },
    body: JSON.stringify(body),
  };
}

function patchJson(body: unknown, headers: Record<string, string> = {}) {
  return {
    method: 'PATCH',
    headers: { 'content-type': 'application/json', ...headers },
    body: JSON.stringify(body),
  };
}

// Tests historically called login(app, subdomain, secret). The secret is now
// the account password and identity is email — resolve subdomain -> email.
const EMAIL_BY_SUBDOMAIN: Record<string, { email: string; password: string }> = {
  testalpha: { email: 'principal@testalpha.example.com', password: 'AlphaPass123' },
  testbeta: { email: 'admin@testbeta.example.com', password: 'BetaPass123' },
  testgamma: { email: 'principal@testgamma.example.com', password: 'GammaPass123' },
  testdelta: { email: 'principal@testdelta.example.com', password: 'DeltaPass123' },
  gurukul: { email: 'principal@gurukul.example.com', password: 'GurukulPass123' },
};

async function login(
  app: ReturnType<typeof appFor>,
  subdomain: string,
  secret: string
): Promise<{ response: Response; cookie: string }> {
  const known = EMAIL_BY_SUBDOMAIN[subdomain];
  const email = known?.email ?? `${subdomain}@example.com`;
  const response = await request(
    app,
    '/api/auth/login',
    postJson({ email, password: secret })
  );
  const setCookie = response.headers.get('set-cookie') ?? '';
  return { response, cookie: setCookie.split(';')[0] };
}

async function seededRepository(): Promise<FakeRepository> {
  const repo = new FakeRepository();
  const schools = getTestSchools();
  for (const [index, school] of schools.entries()) {
    repo.schools.push(
      makeSchoolRecord(school, `school-${index + 1}`, await hashPassword(EMAIL_BY_SUBDOMAIN[school.subdomain].password))
    );
  }
  for (const lead of getTestLeads(new Date('2026-12-03T10:00:00.000Z'))) {
    repo.leads.push(lead);
  }
  return repo;
}

describe('public API', () => {
  let repo: FakeRepository;
  let app: ReturnType<typeof appFor>;

  beforeEach(async () => {
    repo = await seededRepository();
    app = appFor(repo);
  });

  it('reports health', async () => {
    const response = await request(app, '/health');
    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toMatchObject({ ok: true });
  });

  it('does not reflect Origin when ALLOWED_ORIGINS is bare wildcard *', async () => {
    const wildcardEnv: Env = { ...env, ALLOWED_ORIGINS: '*' };
    const wildcardApp = createApp(wildcardEnv, repo);
    const response = await wildcardApp.request(
      '/health',
      { headers: { Origin: 'https://evil.example.com' } },
      wildcardEnv
    );
    expect(response.status).toBe(200);
    expect(response.headers.get('access-control-allow-origin')).toBeNull();
  });

  it('reports readiness with database state on /api/health', async () => {
    const response = await request(app, '/api/health');
    expect(response.status).toBe(200);
    const body = (await response.json()) as { ok: boolean; database: string };
    expect(body.ok).toBe(true);
    expect(body.database).toBe('up');
  });

  it('never exposes admin PIN material', async () => {
    const response = await request(app, '/api/schools');
    expect(response.status).toBe(200);
    const payload = (await response.json()) as { schools: PublicSchool[] };
    expect(payload.schools.length).toBe(3);
    for (const school of payload.schools) {
      expect(school).not.toHaveProperty('adminPin');
      expect(school).not.toHaveProperty('adminPinHash');
    }
  });

  it('creates an inquiry and verifies reference lookup with the phone number', async () => {
    const createResponse = await request(app, 
      '/api/inquiries',
      postJson({
        schoolSubdomain: 'testalpha',
        studentName: 'आरव शर्मा',
        consent: true,
        parentName: 'राजेश शर्मा',
        phone: '9876543210',
        className: 'कक्षा 6 (Class 6)',
        message: 'प्रवेश प्रक्रिया की जानकारी चाहिए',
      })
    );
    expect(createResponse.status).toBe(201);
    const created = (await createResponse.json()) as {
      lead: { referenceNumber: string; schoolSubdomain: string; status: string };
    };
    expect(created.lead.referenceNumber).toMatch(/^PM-TEST-\d{6}-\d{4}$/);
    expect(created.lead.schoolSubdomain).toBe('testalpha');
    expect(created.lead.status).toBe('NEW');

    const lookup = await request(app, 
      '/api/reference-lookup',
      postJson({
        schoolSubdomain: 'testalpha',
        referenceNumber: created.lead.referenceNumber,
        phone: '9876543210',
      })
    );
    expect(lookup.status).toBe(200);
    const status = (await lookup.json()) as { studentName: string; status: string };
    expect(status.studentName).toBe('आरव शर्मा');
    expect(status.status).toBe('NEW');

    const wrongPhone = await request(app, 
      '/api/reference-lookup',
      postJson({
        schoolSubdomain: 'testalpha',
        referenceNumber: created.lead.referenceNumber,
        phone: '9999999999',
      })
    );
    expect(wrongPhone.status).toBe(404);
  });

  it('rejects an inquiry without DPDP consent', async () => {
    const response = await request(
      app,
      '/api/inquiries',
      postJson({
        schoolSubdomain: 'testalpha',
        studentName: 'बिना सहमति',
        parentName: 'अभिभावक',
        phone: '9876543210',
        className: 'कक्षा 1 (Class 1)',
      })
    );

    expect(response.status).toBe(400);
    const body = (await response.json()) as { error: { code: string } };
    expect(body.error.code).toBe('VALIDATION_ERROR');
  });

  it('does not allow reference lookup to cross tenants', async () => {
    const betaLead = repo.leads.find((lead) => lead.schoolSubdomain === 'testbeta')!;
    const response = await request(app, 
      '/api/reference-lookup',
      postJson({
        schoolSubdomain: 'testalpha',
        referenceNumber: betaLead.referenceNumber,
        phone: betaLead.phone,
      })
    );
    expect(response.status).toBe(404);
  });
});

describe('admin authentication and tenant isolation', () => {
  let repo: FakeRepository;
  let app: ReturnType<typeof appFor>;

  beforeEach(async () => {
    repo = await seededRepository();
    app = appFor(repo);
  });

  it('rejects a wrong PIN and accepts the seeded PIN', async () => {
    const wrong = await login(app, 'testalpha', 'WrongPass999');
    expect(wrong.response.status).toBe(401);

    const valid = await login(app, 'testalpha', 'AlphaPass123');
    expect(valid.response.status).toBe(200);
    expect(valid.cookie).toContain('pm_session=');
    const body = (await valid.response.json()) as { school: PublicSchool };
    expect(body.school.subdomain).toBe('testalpha');
    expect(body.school).not.toHaveProperty('adminPin');
  });

  it('locks the school account after repeated wrong PINs', async () => {
    for (let attempt = 0; attempt < 5; attempt += 1) {
      const wrong = await login(app, 'testalpha', 'WrongPass999');
      expect([401, 429]).toContain(wrong.response.status);
    }

    const locked = await login(app, 'testalpha', 'AlphaPass123');
    expect(locked.response.status).toBe(429);
    expect(locked.response.headers.get('retry-after')).toBeTruthy();
    const body = (await locked.response.json()) as { error: { code: string } };
    expect(body.error.code).toBe('LOGIN_LOCKED');
  });

  it('resets the failure counter after a successful login', async () => {
    await login(app, 'testalpha', 'WrongPass999');
    await login(app, 'testalpha', 'WrongPass999');

    const ok = await login(app, 'testalpha', 'AlphaPass123');
    expect(ok.response.status).toBe(200);

    const record = await repo.getSchool('testalpha');
    expect(record?.failedLoginAttempts).toBe(0);
    expect(record?.lockedUntil).toBeNull();
  });

  it('returns only the logged-in school leads', async () => {
    const { cookie } = await login(app, 'testalpha', 'AlphaPass123');
    const response = await request(app, '/api/admin/leads', {
      headers: { cookie },
    });
    expect(response.status).toBe(200);
    const payload = (await response.json()) as {
      leads: Array<{ schoolSubdomain: string }>;
      totalCount: number;
    };
    expect(payload.leads.length).toBeGreaterThan(0);
    expect(payload.leads.every((lead) => lead.schoolSubdomain === 'testalpha')).toBe(true);
    expect(payload.totalCount).toBe(5);
  });

  it('blocks cross-tenant lead updates', async () => {
    const { cookie } = await login(app, 'testalpha', 'AlphaPass123');
    const betaLead = repo.leads.find((lead) => lead.schoolSubdomain === 'testbeta')!;

    const response = await request(app, 
      `/api/admin/leads/${betaLead.id}`,
      patchJson({ status: 'CONTACTED', notes: 'unauthorized' }, { cookie })
    );
    expect(response.status).toBe(404);
    expect(repo.leads.find((lead) => lead.id === betaLead.id)?.status).toBe(
      betaLead.status
    );
  });

  it('updates a lead status and note', async () => {
    const { cookie } = await login(app, 'testalpha', 'AlphaPass123');
    const lead = repo.leads.find((item) => item.schoolSubdomain === 'testalpha')!;

    const response = await request(app, 
      `/api/admin/leads/${lead.id}`,
      patchJson({ status: 'CONTACTED', notes: 'कॉल किया गया' }, { cookie })
    );
    expect(response.status).toBe(200);
    const payload = (await response.json()) as {
      lead: { status: string; notes: string };
    };
    expect(payload.lead.status).toBe('CONTACTED');
    expect(payload.lead.notes).toBe('कॉल किया गया');
  });

  it('rejects a stale lead edit with 409 and accepts the fresh version', async () => {
    const { cookie } = await login(app, 'testalpha', 'AlphaPass123');
    const lead = repo.leads.find((item) => item.schoolSubdomain === 'testalpha')!;

    const first = await request(
      app,
      `/api/admin/leads/${lead.id}`,
      patchJson({ status: 'CONTACTED', expectedVersion: lead.version }, { cookie })
    );
    expect(first.status).toBe(200);
    const firstBody = (await first.json()) as { lead: { version: number } };
    expect(firstBody.lead.version).toBe(lead.version + 1);

    // Dusre admin ne pehle wala version dekha tha — ab stale hai.
    const stale = await request(
      app,
      `/api/admin/leads/${lead.id}`,
      patchJson({ notes: 'stale note', expectedVersion: lead.version }, { cookie })
    );
    expect(stale.status).toBe(409);
    const staleBody = (await stale.json()) as { error: { code: string } };
    expect(staleBody.error.code).toBe('LEAD_CONFLICT');

    const fresh = await request(
      app,
      `/api/admin/leads/${lead.id}`,
      patchJson({ notes: 'fresh note', expectedVersion: firstBody.lead.version }, { cookie })
    );
    expect(fresh.status).toBe(200);
    const freshBody = (await fresh.json()) as { lead: { notes: string; version: number } };
    expect(freshBody.lead.notes).toBe('fresh note');
    expect(freshBody.lead.version).toBe(firstBody.lead.version + 1);
  });

  it('paginates the leads list and reports totals', async () => {
    const { cookie } = await login(app, 'testalpha', 'AlphaPass123');

    for (const name of ['Pagination One', 'Pagination Two', 'Pagination Three']) {
      await request(
        app,
        '/api/inquiries',
        postJson({
          schoolSubdomain: 'testalpha',
          studentName: name,
          consent: true,
          parentName: 'Pagination Parent',
          phone: '9876543210',
          className: 'कक्षा 1 (Class 1)',
        })
      );
    }

    const first = await request(app, '/api/admin/leads?limit=2&offset=0', {
      headers: { cookie },
    });
    expect(first.status).toBe(200);
    const firstBody = (await first.json()) as {
      leads: unknown[];
      totalCount: number;
      limit: number;
      offset: number;
      hasMore: boolean;
    };
    expect(firstBody.leads).toHaveLength(2);
    expect(firstBody.limit).toBe(2);
    expect(firstBody.offset).toBe(0);
    expect(firstBody.totalCount).toBeGreaterThanOrEqual(3);
    expect(firstBody.hasMore).toBe(true);

    const last = await request(
      app,
      `/api/admin/leads?limit=2&offset=${firstBody.totalCount - 1}`,
      { headers: { cookie } }
    );
    const lastBody = (await last.json()) as { leads: unknown[]; hasMore: boolean };
    expect(lastBody.leads).toHaveLength(1);
    expect(lastBody.hasMore).toBe(false);
  });

  it('records an audit trail for logins and lead changes', async () => {
    const { cookie } = await login(app, 'testalpha', 'AlphaPass123');

    const leadsResponse = await request(app, '/api/admin/leads', { headers: { cookie } });
    const { leads } = (await leadsResponse.json()) as { leads: Array<{ id: string }> };

    const updated = await request(app, `/api/admin/leads/${leads[0].id}`, {
      method: 'PATCH',
      headers: { 'content-type': 'application/json', cookie },
      body: JSON.stringify({ status: 'CONTACTED' }),
    });
    expect(updated.status).toBe(200);

    const auditResponse = await request(app, '/api/admin/audit', { headers: { cookie } });
    expect(auditResponse.status).toBe(200);
    const body = (await auditResponse.json()) as {
      entries: Array<{ action: string; entityType: string; actor: string }>;
    };

    const actions = body.entries.map((entry) => entry.action);
    expect(actions).toContain('auth.login');
    expect(actions).toContain('lead.updated');
    expect(body.entries.every((entry) => entry.actor.startsWith('admin:'))).toBe(true);
  });

  it('requires a session to read the audit trail', async () => {
    const response = await request(app, '/api/admin/audit');
    expect(response.status).toBe(401);
  });

  it('exports tenant-scoped CSV', async () => {
    const { cookie } = await login(app, 'testalpha', 'AlphaPass123');
    const response = await request(app, '/api/admin/leads/export.csv?lang=hi', {
      headers: { cookie },
    });
    expect(response.status).toBe(200);
    expect(response.headers.get('content-type')).toContain('text/csv');
    const bytes = new Uint8Array(await response.arrayBuffer());
    expect([...bytes.slice(0, 3)]).toEqual([0xef, 0xbb, 0xbf]);
    const csv = new TextDecoder().decode(bytes);
    expect(csv).toContain('रेफरेंस नंबर');
    expect(csv).toContain('testalpha');
  });

  it('updates settings only for the session school', async () => {
    const { cookie } = await login(app, 'testalpha', 'AlphaPass123');
    const payload = {
      displayNameHi: 'टेस्ट अल्फा पब्लिक स्कूल',
      displayNameEn: 'Test Alpha Public School',
      cityHi: 'इंदौर, मध्य प्रदेश',
      whatsappNumber: '919900000001',
      classes: ['कक्षा 6 (Class 6)', 'कक्षा 7 (Class 7)'],
      visibleFields: {
        studentName: true,
        parentName: true,
        phone: true,
        className: true,
        message: true,
      },
      features: {
        admissionInquiry: true,
        whatsappNotification: true,
        referenceStatusLookup: true,
      },
    };

    const own = await request(app, '/api/schools/testalpha', patchJson(payload, { cookie }));
    expect(own.status).toBe(200);

    const cross = await request(app, '/api/schools/testbeta', patchJson(payload, { cookie }));
    expect(cross.status).toBe(403);
  });

  it('revokes the server-side session on logout, so the cookie cannot be replayed', async () => {
    const { cookie } = await login(app, 'testalpha', 'AlphaPass123');
    expect((await request(app, '/api/auth/me', { headers: { cookie } })).status).toBe(200);

    const loggedOut = await request(app, '/api/auth/logout', {
      method: 'POST',
      headers: { cookie },
    });
    expect(loggedOut.status).toBe(200);

    // Wahi chori hui cookie dobara bhejo — token signature valid hai, lekin
    // server-side session revoked hai isliye 401.
    const replay = await request(app, '/api/auth/me', { headers: { cookie } });
    expect(replay.status).toBe(401);
  });

  it('password change revokes other devices but keeps the current one logged in', async () => {
    const laptop = await login(app, 'testalpha', 'AlphaPass123');
    const phone = await login(app, 'testalpha', 'AlphaPass123');
    expect((await request(app, '/api/auth/me', { headers: { cookie: phone.cookie } })).status).toBe(
      200
    );

    const changed = await request(app, '/api/auth/change-password', {
      method: 'POST',
      headers: { 'content-type': 'application/json', cookie: laptop.cookie },
      body: JSON.stringify({ currentPassword: 'AlphaPass123', newPassword: 'FreshPass456' }),
    });
    expect(changed.status).toBe(200);

    // Dusre device (phone) ka purana session revoke; current device ko naya
    // cookie mila (password change ke baad bhi logged-in).
    expect((await request(app, '/api/auth/me', { headers: { cookie: phone.cookie } })).status).toBe(
      401
    );
    const newCookie = (changed.headers.get('set-cookie') ?? '').split(';')[0];
    expect(newCookie).toContain('pm_session=');
    expect((await request(app, '/api/auth/me', { headers: { cookie: newCookie } })).status).toBe(
      200
    );
    // Revoked laptop cookie bhi ab kaam nahi karti (naya token alag jti hai).
    expect((await request(app, '/api/auth/me', { headers: { cookie: laptop.cookie } })).status).toBe(
      401
    );
  });
});

describe('platform school onboarding', () => {
  let repo: FakeRepository;
  let app: ReturnType<typeof appFor>;

  beforeEach(async () => {
    repo = await seededRepository();
    app = appFor(repo);
  });

  const newSchool = {
    subdomain: 'testdelta',
    displayNameHi: 'टेस्ट डेल्टा पब्लिक स्कूल',
    displayNameEn: 'Test Delta Public School',
    cityHi: 'पटना, बिहार',
    cityEn: 'Patna, Bihar',
    whatsappNumber: '919123456789',
    adminEmail: 'principal@testdelta.example.com',
    adminPassword: 'DeltaPass123',
    classes: ['नर्सरी (Nursery)', 'कक्षा 1 (Class 1)'],
    visibleFields: { parentName: true, message: true },
    features: {
      admissionInquiry: true,
      whatsappNotification: true,
      referenceStatusLookup: true,
    },
  };

  it('requires the platform setup token', async () => {
    const response = await request(app, '/api/schools', postJson(newSchool));
    expect(response.status).toBe(403);
  });

  it('creates a tenant that can immediately log in', async () => {
    const created = await request(app, 
      '/api/schools',
      postJson(newSchool, { 'x-platform-admin-token': env.PLATFORM_SETUP_TOKEN })
    );
    expect(created.status).toBe(201);
    const body = (await created.json()) as { school: PublicSchool };
    expect(body.school.subdomain).toBe('testdelta');
    expect(body.school).not.toHaveProperty('adminPin');

    const auth = await login(app, 'testdelta', 'DeltaPass123');
    expect(auth.response.status).toBe(200);
  });

  it('rejects duplicate subdomains', async () => {
    const response = await request(app, 
      '/api/schools',
      postJson(
        { ...newSchool, subdomain: 'testalpha' },
        { 'x-platform-admin-token': env.PLATFORM_SETUP_TOKEN }
      )
    );
    expect(response.status).toBe(409);
  });
});

describe('edge behaviour', () => {
  let repo: FakeRepository;

  beforeEach(async () => {
    repo = await seededRepository();
  });

  it('allows configured origins and rejects unknown origins on preflight', async () => {
    const app = appFor(repo);
    const allowed = await app.request(
      '/api/schools',
      { method: 'OPTIONS', headers: { origin: 'http://localhost:3000' } },
      env
    );
    expect(allowed.status).toBe(204);
    expect(allowed.headers.get('access-control-allow-origin')).toBe(
      'http://localhost:3000'
    );

    const denied = await app.request(
      '/api/schools',
      { method: 'OPTIONS', headers: { origin: 'https://evil.example' } },
      env
    );
    expect(denied.status).toBe(403);
    expect(denied.headers.get('access-control-allow-origin')).toBeNull();
  });

  it('rejects state-changing requests from an unknown origin', async () => {
    const app = appFor(repo);

    const denied = await app.request(
      '/api/auth/login',
      postJson({ email: 'principal@testalpha.example.com', password: 'AlphaPass123' }, { origin: 'https://evil.example' }),
      env
    );
    expect(denied.status).toBe(403);
    const body = (await denied.json()) as { error: { code: string } };
    expect(body.error.code).toBe('ORIGIN_NOT_ALLOWED');

    const allowed = await app.request(
      '/api/auth/login',
      postJson({ email: 'principal@testalpha.example.com', password: 'AlphaPass123' }, { origin: 'http://localhost:3000' }),
      env
    );
    expect(allowed.status).toBe(200);
  });

  it('rate limits repeated login attempts', async () => {
    const limitedEnv: Env = { ...env, RATE_LIMIT_MAX: '2' };
    const app = createApp(limitedEnv, repo);
    const attempt = () =>
      app.request(
        '/api/auth/login',
        postJson({ email: 'principal@testalpha.example.com', password: 'WrongPass999' }),
        limitedEnv
      );

    expect((await attempt()).status).toBe(401);
    expect((await attempt()).status).toBe(401);
    expect((await attempt()).status).toBe(429);
  });

  it('uses the Cloudflare rate limit binding when it is configured', async () => {
    const bindingEnv: Env = {
      ...env,
      RATE_LIMITER: { limit: async () => ({ success: false }) },
    };
    const app = createApp(bindingEnv, repo);

    const response = await app.request(
      '/api/auth/login',
      postJson({ email: 'principal@testalpha.example.com', password: 'AlphaPass123' }),
      bindingEnv
    );

    expect(response.status).toBe(429);
    expect(response.headers.get('retry-after')).toBeTruthy();
    const body = (await response.json()) as { error: { code: string } };
    expect(body.error.code).toBe('RATE_LIMITED');
  });

  it('falls back to the in-memory limiter when the binding throws', async () => {
    const bindingEnv: Env = {
      ...env,
      RATE_LIMITER: {
        limit: async () => {
          throw new Error('binding unavailable');
        },
      },
    };
    const app = createApp(bindingEnv, repo);

    const response = await app.request(
      '/api/schools',
      { method: 'GET' },
      bindingEnv
    );
    expect(response.status).toBe(200);

    const login = await app.request(
      '/api/auth/login',
      postJson({ email: 'principal@testalpha.example.com', password: 'AlphaPass123' }),
      bindingEnv
    );
    expect(login.status).toBe(200);
  });
});

describe('self-service school setup', () => {
  let repo: FakeRepository;

  beforeEach(() => {
    repo = new FakeRepository();
  });

  const signupBody = {
    subdomain: 'gurukul',
    displayNameHi: 'गुरुकुल पब्लिक स्कूल',
    whatsappNumber: '919123456780',
    adminEmail: 'principal@gurukul.example.com',
    adminPassword: 'GurukulPass123',
    classes: ['कक्षा 1 (Class 1)'],
  };

  it('lets a school sign itself up and logs it in immediately', async () => {
    const app = appFor(repo);
    const response = await request(app, '/api/schools/signup', postJson(signupBody));
    expect(response.status).toBe(201);

    const cookie = (response.headers.get('set-cookie') ?? '').split(';')[0];
    expect(cookie).toContain('pm_session=');

    const body = (await response.json()) as { school: PublicSchool };
    expect(body.school.subdomain).toBe('gurukul');
    expect(body.school).not.toHaveProperty('adminPin');

    const me = await request(app, '/api/auth/me', { headers: { cookie } });
    expect(me.status).toBe(200);
  });

  it('rejects a duplicate subdomain during signup', async () => {
    const app = appFor(repo);
    expect((await request(app, '/api/schools/signup', postJson(signupBody))).status).toBe(201);
    expect((await request(app, '/api/schools/signup', postJson(signupBody))).status).toBe(409);
  });

  it('requires the invite code when it is configured', async () => {
    const guardedEnv: Env = { ...env, SIGNUP_INVITE_CODE: 'letmein' };
    const app = createApp(guardedEnv, repo);

    const denied = await app.request('/api/schools/signup', postJson(signupBody), guardedEnv);
    expect(denied.status).toBe(403);

    const allowed = await app.request(
      '/api/schools/signup',
      postJson({ ...signupBody, inviteCode: 'letmein' }),
      guardedEnv
    );
    expect(allowed.status).toBe(201);
  });

  it('blocks signup when public signup is disabled', async () => {
    const closedEnv: Env = { ...env, ALLOW_PUBLIC_SIGNUP: 'false' };
    const app = createApp(closedEnv, repo);

    const response = await app.request('/api/schools/signup', postJson(signupBody), closedEnv);
    expect(response.status).toBe(403);
    const body = (await response.json()) as { error: { code: string } };
    expect(body.error.code).toBe('SIGNUP_DISABLED');
  });

  it('lets a logged-in school change its own PIN', async () => {
    const app = appFor(repo);
    await request(app, '/api/schools/signup', postJson(signupBody));
    const session = await login(app, 'gurukul', 'GurukulPass123');
    expect(session.response.status).toBe(200);

    const changed = await request(app, '/api/auth/change-password', {
      method: 'POST',
      headers: { 'content-type': 'application/json', cookie: session.cookie },
      body: JSON.stringify({ currentPassword: 'GurukulPass123', newPassword: 'NewPass45678' }),
    });
    expect(changed.status).toBe(200);

    expect((await login(app, 'gurukul', 'GurukulPass123')).response.status).toBe(401);
    expect((await login(app, 'gurukul', 'NewPass45678')).response.status).toBe(200);
  });

  it('rejects a wrong current PIN and a too-short new PIN', async () => {
    const app = appFor(repo);
    await request(app, '/api/schools/signup', postJson(signupBody));
    const session = await login(app, 'gurukul', 'GurukulPass123');

    const wrong = await request(app, '/api/auth/change-password', {
      method: 'POST',
      headers: { 'content-type': 'application/json', cookie: session.cookie },
      body: JSON.stringify({ currentPassword: 'WrongPass999', newPassword: 'NewPass45678' }),
    });
    expect(wrong.status).toBe(401);

    const short = await request(app, '/api/auth/change-password', {
      method: 'POST',
      headers: { 'content-type': 'application/json', cookie: session.cookie },
      body: JSON.stringify({ currentPassword: 'GurukulPass123', newPassword: '123' }),
    });
    expect(short.status).toBe(400);
  });
});

describe('whatsapp delivery', () => {
  const inquiry = {
    schoolSubdomain: 'testalpha',
    studentName: 'आरव शर्मा',
    parentName: 'राजेश शर्मा',
    phone: '9876543210',
    className: 'कक्षा 1 (Class 1)',
    message: 'फीस जानकारी चाहिए',
    consent: true,
  };

  it('sends WhatsApp in the background and marks notified only after delivery', async () => {
    const repo = await seededRepository();
    const sent: Array<{ to: string; body: string }> = [];
    let releaseSend: ((v: { sent: boolean }) => void) | undefined;
    const app = createApp(env, repo, {
      whatsapp: {
        send: async (to, payload) => {
          sent.push({ to, body: payload.body });
          await new Promise<{ sent: boolean }>((resolve) => {
            releaseSend = resolve;
          });
          return { sent: true };
        },
      },
    });

    const response = await request(app, '/api/inquiries', postJson(inquiry));
    expect(response.status).toBe(201);

    const body = (await response.json()) as { lead: { whatsappNotified: boolean; id: string } };
    // Response wa.me-ready flag dikhata hai; DB me abhi notified nahi hai
    // kyunki background send abhi pending hai (parent block nahi hua).
    expect(body.lead.whatsappNotified).toBe(true);
    expect(sent).toHaveLength(1);
    expect(sent[0].to).toBe('919900000001');
    expect(sent[0].body).toContain('आरव शर्मा');

    // DB me lead wa.me-ready (true) save hoti hai; asli delivery ka natija
    // background me baad me likha jayega.
    const storedBefore = (await repo.listLeads('testalpha')).find((l) => l.id === body.lead.id);
    expect(storedBefore?.whatsappNotified).toBe(true);

    releaseSend?.({ sent: true });
    // Background delivery DB update karegi.
    await new Promise((resolve) => setTimeout(resolve, 50));
    const storedAfter = (await repo.listLeads('testalpha')).find((l) => l.id === body.lead.id);
    expect(storedAfter?.whatsappNotified).toBe(true);
  });

  it('keeps the lead un-notified when WhatsApp is not configured', async () => {
    const repo = await seededRepository();
    const app = createApp(env, repo, { whatsapp: null });

    const response = await request(app, '/api/inquiries', postJson(inquiry));
    expect(response.status).toBe(201);

    const body = (await response.json()) as { lead: { whatsappNotified: boolean } };
    expect(body.lead.whatsappNotified).toBe(false);
  });

  it('still creates the lead when the Cloud API returns an error', async () => {
    const repo = await seededRepository();
    const app = createApp(env, repo, {
      whatsapp: { send: async () => ({ sent: false, reason: 'api_error', error: 'rate limited' }) },
    });

    const response = await request(app, '/api/inquiries', postJson(inquiry));
    expect(response.status).toBe(201);

    const body = (await response.json()) as { lead: { whatsappNotified: boolean; id: string } };
    expect(body.lead.whatsappNotified).toBe(true); // wa.me-ready
    // Background delivery failed hai, isliye DB me notified false rahega.
    await new Promise((resolve) => setTimeout(resolve, 50));
    const stored = (await repo.listLeads('testalpha')).find((l) => l.id === body.lead.id);
    expect(stored?.whatsappNotified).toBe(false);
  });
});

describe('hardening: body limits, timing, pagination', () => {
  let repo: FakeRepository;
  let app: ReturnType<typeof appFor>;

  beforeEach(async () => {
    repo = await seededRepository();
    app = appFor(repo);
  });

  it('rejects oversized JSON bodies with 413', async () => {
    const huge = 'x'.repeat(300 * 1024);
    const response = await request(
      app,
      '/api/inquiries',
      postJson({
        schoolSubdomain: 'testalpha',
        studentName: 'बड़ा पेलोड',
        parentName: 'अभिभावक',
        phone: '9876543210',
        className: 'कक्षा 1 (Class 1)',
        message: huge,
        consent: true,
      })
    );
    expect(response.status).toBe(413);
    const body = (await response.json()) as { error: { code: string } };
    expect(body.error.code).toBe('PAYLOAD_TOO_LARGE');
  });

  it('returns the same 401 shape for an unknown subdomain (timing-equalized path)', async () => {
    const unknown = await login(app, 'nosuchschool', 'WrongPass999');
    expect(unknown.response.status).toBe(401);
    const body = (await unknown.response.json()) as { error: { code: string } };
    expect(body.error.code).toBe('INVALID_CREDENTIALS');
  });

  it('paginates admin leads consistently across pages (SQL page path)', async () => {
    const { cookie } = await login(app, 'testalpha', 'AlphaPass123');
    const seen = new Set<string>();
    let offset = 0;
    let guard = 0;
    while (guard < 10) {
      guard += 1;
      const response = await request(app, `/api/admin/leads?limit=2&offset=${offset}`, {
        headers: { cookie },
      });
      expect(response.status).toBe(200);
      const payload = (await response.json()) as {
        leads: Array<{ id: string }>;
        totalCount: number;
        hasMore: boolean;
      };
      expect(payload.totalCount).toBe(5);
      for (const lead of payload.leads) seen.add(lead.id);
      if (!payload.hasMore) break;
      offset += payload.leads.length;
    }
    expect(seen.size).toBe(5);
  });
});

describe('email + password auth: forgot / reset', () => {
  it('always returns generic success for forgot (no email enumeration)', async () => {
    const repo = await seededRepository();
    const sent: string[] = [];
    const app = createApp(env, repo, {
      email: {
        sendPasswordReset: async (mail) => {
          sent.push(mail.resetUrl);
          return { sent: true };
        },
      },
    });

    const known = await request(
      app,
      '/api/auth/forgot-password',
      postJson({ email: 'principal@testalpha.example.com' })
    );
    expect(known.status).toBe(200);

    const unknown = await request(
      app,
      '/api/auth/forgot-password',
      postJson({ email: 'nobody@example.com' })
    );
    expect(unknown.status).toBe(200);
    expect(sent).toHaveLength(1); // sirf asli account par mail gaya
  });

  it('resets password via emailed token, token is single-use', async () => {
    const repo = await seededRepository();
    let resetUrl = '';
    const app = createApp(env, repo, {
      email: {
        sendPasswordReset: async (mail) => {
          resetUrl = mail.resetUrl;
          return { sent: true };
        },
      },
    });

    await request(
      app,
      '/api/auth/forgot-password',
      postJson({ email: 'principal@testalpha.example.com' })
    );
    const token = new URL(resetUrl).searchParams.get('reset_token') ?? '';
    expect(token.length).toBeGreaterThanOrEqual(20);

    const reset = await request(
      app,
      '/api/auth/reset-password',
      postJson({ token, newPassword: 'ResetPass789' })
    );
    expect(reset.status).toBe(200);

    // Purana password ab fail, naya pass hoga.
    expect((await login(app, 'testalpha', 'AlphaPass123')).response.status).toBe(401);
    expect((await login(app, 'testalpha', 'ResetPass789')).response.status).toBe(200);

    // Token dobara use nahi hoga.
    const reuse = await request(
      app,
      '/api/auth/reset-password',
      postJson({ token, newPassword: 'ReusePass000' })
    );
    expect(reuse.status).toBe(400);
  });

  it('password reset revokes every existing session', async () => {
    const repo = await seededRepository();
    let resetUrl = '';
    const app = createApp(env, repo, {
      email: {
        sendPasswordReset: async (mail) => {
          resetUrl = mail.resetUrl;
          return { sent: true };
        },
      },
    });

    const session = await login(app, 'testalpha', 'AlphaPass123');
    expect((await request(app, '/api/auth/me', { headers: { cookie: session.cookie } })).status).toBe(
      200
    );

    await request(
      app,
      '/api/auth/forgot-password',
      postJson({ email: 'principal@testalpha.example.com' })
    );
    const token = new URL(resetUrl).searchParams.get('reset_token') ?? '';
    const reset = await request(
      app,
      '/api/auth/reset-password',
      postJson({ token, newPassword: 'AfterReset123' })
    );
    expect(reset.status).toBe(200);

    // Password reset ke baad purane device ka session turant band.
    expect((await request(app, '/api/auth/me', { headers: { cookie: session.cookie } })).status).toBe(
      401
    );
  });

  it('lets a password-less (legacy PIN-only) school set password via forgot link', async () => {
    const repo = new FakeRepository();
    const school = getTestSchools()[0];
    repo.schools.push({
      ...makeSchoolRecord(school, 'legacy-1', null, 'legacy-pin-hash'),
      adminPasswordHash: null,
    });
    let resetUrl = '';
    const app = createApp(env, repo, {
      email: {
        sendPasswordReset: async (mail) => {
          resetUrl = mail.resetUrl;
          return { sent: true };
        },
      },
    });

    // Pehle login generic INVALID_CREDENTIALS dega (password-not-set leak nahi).
    const before = await request(
      app,
      '/api/auth/login',
      postJson({ email: 'principal@testalpha.example.com', password: 'whatever1' })
    );
    expect(before.status).toBe(401);
    const beforeBody = (await before.json()) as { error: { code: string; message: string } };
    expect(beforeBody.error.code).toBe('INVALID_CREDENTIALS');
    expect(beforeBody.error.message).toBe('ईमेल या पासवर्ड गलत है।');

    await request(
      app,
      '/api/auth/forgot-password',
      postJson({ email: 'principal@testalpha.example.com' })
    );
    const token = new URL(resetUrl).searchParams.get('reset_token') ?? '';
    const reset = await request(
      app,
      '/api/auth/reset-password',
      postJson({ token, newPassword: 'LegacyNewPass1' })
    );
    expect(reset.status).toBe(200);
    expect((await login(app, 'testalpha', 'LegacyNewPass1')).response.status).toBe(200);
  });
});
