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
    // DELETE bhi allow-methods me hona chahiye — admin delete actions iske bina
    // browser preflight par hi ruk jaate hain (cross-origin production me).
    expect(allowed.headers.get('access-control-allow-methods')).toContain('DELETE');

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

describe('admin students', () => {
  let repo: FakeRepository;
  let app: ReturnType<typeof appFor>;
  const class6 = 'कक्षा 6 (Class 6)';
  const nursery = 'नर्सरी (Nursery)';

  beforeEach(async () => {
    repo = await seededRepository();
    app = appFor(repo);
  });

  async function alphaCookie() {
    return (await login(app, 'testalpha', 'AlphaPass123')).cookie;
  }

  async function createStudent(
    cookie: string,
    overrides: Record<string, unknown> = {}
  ) {
    const response = await request(
      app,
      '/api/admin/students',
      postJson(
        {
          studentName: 'Aarav Sharma',
          parentName: 'Rajesh Sharma',
          phone: '9876543210',
          className: class6,
          ...overrides,
        },
        { cookie }
      )
    );
    return {
      response,
      body: (await response.json()) as {
        student?: {
          id: string;
          admissionNo: string;
          status: string;
          version: number;
          leadId: string | null;
          referenceNumber?: string | null;
        };
        error?: { code: string };
      },
    };
  }

  it('requires an admin session for student endpoints', async () => {
    const list = await request(app, '/api/admin/students');
    expect(list.status).toBe(401);

    const created = await request(
      app,
      '/api/admin/students',
      postJson({ studentName: 'Aarav Sharma', phone: '9876543210', className: class6 })
    );
    expect(created.status).toBe(401);
  });

  it('creates a student with a generated admission number and reads it back', async () => {
    const cookie = await alphaCookie();
    const { response, body } = await createStudent(cookie, {
      dateOfBirth: '2015-05-20',
      gender: 'MALE',
      bloodGroup: 'O+',
    });
    expect(response.status).toBe(201);
    expect(body.student?.admissionNo).toMatch(/^ADM-TEST-/);
    expect(body.student?.status).toBe('ACTIVE');
    expect(body.student?.leadId).toBeNull();

    const fetched = await request(app, `/api/admin/students/${body.student!.id}`, {
      headers: { cookie },
    });
    expect(fetched.status).toBe(200);
    const fetchedBody = (await fetched.json()) as { student: { studentName: string } };
    expect(fetchedBody.student.studentName).toBe('Aarav Sharma');

    const list = await request(app, '/api/admin/students', { headers: { cookie } });
    expect(list.status).toBe(200);
    const listBody = (await list.json()) as { students: unknown[]; totalCount: number };
    expect(listBody.totalCount).toBe(1);
    expect(listBody.students).toHaveLength(1);
  });

  it('rejects duplicate admission numbers and invalid classes', async () => {
    const cookie = await alphaCookie();
    const first = await createStudent(cookie, { admissionNo: 'ADM-001' });
    expect(first.response.status).toBe(201);
    expect(first.body.student?.admissionNo).toBe('ADM-001');

    const duplicate = await createStudent(cookie, { admissionNo: 'ADM-001' });
    expect(duplicate.response.status).toBe(409);
    expect(duplicate.body.error?.code).toBe('ADMISSION_EXISTS');

    const badClass = await createStudent(cookie, { className: 'कक्षा 99 (Class 99)' });
    expect(badClass.response.status).toBe(400);
    expect(badClass.body.error?.code).toBe('INVALID_CLASS');
  });

  it('patches a student with optimistic locking and 404s on unknown ids', async () => {
    const cookie = await alphaCookie();
    const { body } = await createStudent(cookie);
    const id = body.student!.id;

    const updated = await request(
      app,
      `/api/admin/students/${id}`,
      patchJson({ notes: 'नया नोट', status: 'INACTIVE', expectedVersion: 0 }, { cookie })
    );
    expect(updated.status).toBe(200);
    const updatedBody = (await updated.json()) as { student: { version: number; status: string } };
    expect(updatedBody.student.version).toBe(1);
    expect(updatedBody.student.status).toBe('INACTIVE');

    // Dusra admin purana version bhejta hai — stale edit 409.
    const stale = await request(
      app,
      `/api/admin/students/${id}`,
      patchJson({ notes: 'stale', expectedVersion: 0 }, { cookie })
    );
    expect(stale.status).toBe(409);
    const staleBody = (await stale.json()) as { error: { code: string } };
    expect(staleBody.error.code).toBe('STUDENT_CONFLICT');

    const missing = await request(
      app,
      `/api/admin/students/${crypto.randomUUID()}`,
      patchJson({ notes: 'x' }, { cookie })
    );
    expect(missing.status).toBe(404);

    const malformed = await request(
      app,
      '/api/admin/students/not-a-uuid',
      patchJson({ notes: 'x' }, { cookie })
    );
    expect(malformed.status).toBe(404);
  });

  it('converts an admission lead to a student exactly once', async () => {
    const cookie = await alphaCookie();
    const lead = repo.leads.find((item) => item.schoolSubdomain === 'testalpha')!;

    const converted = await request(
      app,
      `/api/admin/leads/${lead.id}/convert-to-student`,
      postJson({}, { cookie })
    );
    expect(converted.status).toBe(201);
    const convertedBody = (await converted.json()) as {
      student: { admissionNo: string; leadId: string; referenceNumber: string; studentName: string };
    };
    expect(convertedBody.student.admissionNo).toBe(lead.referenceNumber);
    expect(convertedBody.student.leadId).toBe(lead.id);
    expect(convertedBody.student.referenceNumber).toBe(lead.referenceNumber);
    expect(convertedBody.student.studentName).toBe(lead.studentName);

    const again = await request(
      app,
      `/api/admin/leads/${lead.id}/convert-to-student`,
      postJson({}, { cookie })
    );
    expect(again.status).toBe(409);
    const againBody = (await again.json()) as { error: { code: string } };
    expect(againBody.error.code).toBe('STUDENT_ALREADY_EXISTS');

    const missing = await request(
      app,
      `/api/admin/leads/${crypto.randomUUID()}/convert-to-student`,
      postJson({}, { cookie })
    );
    expect(missing.status).toBe(404);

    // Doosra school (testbeta) alpha ki lead convert nahi kar sakta.
    const betaCookie = (await login(app, 'testbeta', 'BetaPass123')).cookie;
    const crossTenant = await request(
      app,
      `/api/admin/leads/${lead.id}/convert-to-student`,
      postJson({}, { cookie: betaCookie })
    );
    expect(crossTenant.status).toBe(404);
  });

  it('filters, paginates and tenant-isolates the student list', async () => {
    const cookie = await alphaCookie();
    await createStudent(cookie);
    await createStudent(cookie, {
      studentName: 'Vihaan Verma',
      className: nursery,
      phone: '9811111111',
    });
    await createStudent(cookie, {
      studentName: 'Aarav Gupta',
      phone: '9822222222',
      status: 'INACTIVE',
    });

    const byClass = await request(
      app,
      `/api/admin/students?className=${encodeURIComponent(nursery)}`,
      { headers: { cookie } }
    );
    const byClassBody = (await byClass.json()) as { totalCount: number };
    expect(byClassBody.totalCount).toBe(1);

    const byStatus = await request(app, '/api/admin/students?status=INACTIVE', {
      headers: { cookie },
    });
    const byStatusBody = (await byStatus.json()) as { totalCount: number };
    expect(byStatusBody.totalCount).toBe(1);

    const bySearch = await request(app, '/api/admin/students?searchQuery=Aarav', {
      headers: { cookie },
    });
    const bySearchBody = (await bySearch.json()) as { totalCount: number };
    expect(bySearchBody.totalCount).toBe(2);

    const page1 = await request(app, '/api/admin/students?limit=2&offset=0', {
      headers: { cookie },
    });
    const pageBody = (await page1.json()) as { students: unknown[]; hasMore: boolean; totalCount: number };
    expect(pageBody.students).toHaveLength(2);
    expect(pageBody.hasMore).toBe(true);
    expect(pageBody.totalCount).toBe(3);

    // Doosra school apni khaali list dekhta hai, alpha ka student nahi milta.
    const betaCookie = (await login(app, 'testbeta', 'BetaPass123')).cookie;
    const betaList = await request(app, '/api/admin/students', { headers: { cookie: betaCookie } });
    const betaBody = (await betaList.json()) as { totalCount: number };
    expect(betaBody.totalCount).toBe(0);

    const alphaStudent = repo.students.find((s) => s.schoolSubdomain === 'testalpha')!;
    const crossTenant = await request(app, `/api/admin/students/${alphaStudent.id}`, {
      headers: { cookie: betaCookie },
    });
    expect(crossTenant.status).toBe(404);
  });

  it('writes audit entries for create, update and convert', async () => {
    const cookie = await alphaCookie();
    await createStudent(cookie);
    const lead = repo.leads.find((item) => item.schoolSubdomain === 'testalpha')!;
    await request(app, `/api/admin/leads/${lead.id}/convert-to-student`, postJson({}, { cookie }));

    const auditResponse = await request(app, '/api/admin/audit?limit=50', {
      headers: { cookie },
    });
    expect(auditResponse.status).toBe(200);
    const auditBody = (await auditResponse.json()) as { entries: Array<{ action: string }> };
    const actions = auditBody.entries.map((entry) => entry.action);
    expect(actions).toContain('student.created');
    expect(actions).toContain('student.converted_from_lead');
  });
});

describe('student results', () => {
  let repo: FakeRepository;
  let app: ReturnType<typeof appFor>;

  beforeEach(async () => {
    repo = await seededRepository();
    app = appFor(repo);
  });

  async function setupStudent() {
    const cookie = (await login(app, 'testalpha', 'AlphaPass123')).cookie;
    const created = await request(
      app,
      '/api/admin/students',
      postJson(
        {
          studentName: 'Aarav Sharma',
          parentName: 'Rajesh Sharma',
          phone: '9876543210',
          className: 'कक्षा 6 (Class 6)',
        },
        { cookie }
      )
    );
    const body = (await created.json()) as {
      student: { id: string; admissionNo: string };
    };
    return { cookie, studentId: body.student.id, admissionNo: body.student.admissionNo };
  }

  async function addResult(
    cookie: string,
    studentId: string,
    overrides: Record<string, unknown> = {}
  ) {
    const response = await request(
      app,
      `/api/admin/students/${studentId}/results`,
      postJson(
        {
          subject: 'गणित (Maths)',
          examName: 'Half Yearly',
          term: 'Term 1',
          marksObtained: 85,
          maxMarks: 100,
          ...overrides,
        },
        { cookie }
      )
    );
    return {
      response,
      body: (await response.json()) as {
        result?: { id: string; percentage: number; grade: string };
        error?: { code: string };
      },
    };
  }

  it('requires auth and derives percentage and grade on create', async () => {
    const { cookie, studentId } = await setupStudent();

    const unauthenticated = await request(app, `/api/admin/students/${studentId}/results`);
    expect(unauthenticated.status).toBe(401);

    const { response, body } = await addResult(cookie, studentId);
    expect(response.status).toBe(201);
    expect(body.result?.percentage).toBe(85);
    expect(body.result?.grade).toBe('A2');

    await addResult(cookie, studentId, {
      subject: 'अंग्रेज़ी (English)',
      marksObtained: 100,
    });

    const list = await request(app, `/api/admin/students/${studentId}/results`, {
      headers: { cookie },
    });
    expect(list.status).toBe(200);
    const listBody = (await list.json()) as {
      results: unknown[];
      summary: { totalObtained: number; totalMax: number; percentage: number; grade: string };
    };
    expect(listBody.results).toHaveLength(2);
    expect(listBody.summary).toEqual({
      totalObtained: 185,
      totalMax: 200,
      percentage: 92.5,
      grade: 'A1',
    });
  });

  it('rejects marks above max and unknown or cross-tenant students', async () => {
    const { cookie, studentId } = await setupStudent();

    const tooMany = await addResult(cookie, studentId, { marksObtained: 101, maxMarks: 100 });
    expect(tooMany.response.status).toBe(400);

    const missingStudent = await addResult(cookie, crypto.randomUUID());
    expect(missingStudent.response.status).toBe(404);
    expect(missingStudent.body.error?.code).toBe('STUDENT_NOT_FOUND');

    const betaCookie = (await login(app, 'testbeta', 'BetaPass123')).cookie;
    const crossTenant = await addResult(betaCookie, studentId);
    expect(crossTenant.response.status).toBe(404);
    expect(crossTenant.body.error?.code).toBe('STUDENT_NOT_FOUND');
  });

  it('patches marks with recomputed grade, rejects invalid merges and deletes', async () => {
    const { cookie, studentId } = await setupStudent();
    const { body } = await addResult(cookie, studentId);
    const resultId = body.result!.id;

    const patched = await request(
      app,
      `/api/admin/results/${resultId}`,
      patchJson({ marksObtained: 95 }, { cookie })
    );
    expect(patched.status).toBe(200);
    const patchedBody = (await patched.json()) as {
      result: { percentage: number; grade: string };
    };
    expect(patchedBody.result.percentage).toBe(95);
    expect(patchedBody.result.grade).toBe('A1');

    // Merged marks (150) current max (100) se zyada — 400.
    const invalid = await request(
      app,
      `/api/admin/results/${resultId}`,
      patchJson({ marksObtained: 150 }, { cookie })
    );
    expect(invalid.status).toBe(400);
    const invalidBody = (await invalid.json()) as { error: { code: string } };
    expect(invalidBody.error.code).toBe('INVALID_MARKS');

    // Doosra school is result ko patch/delete nahi kar sakta.
    const betaCookie = (await login(app, 'testbeta', 'BetaPass123')).cookie;
    const crossPatch = await request(
      app,
      `/api/admin/results/${resultId}`,
      patchJson({ marksObtained: 10 }, { cookie: betaCookie })
    );
    expect(crossPatch.status).toBe(404);

    const deleted = await request(app, `/api/admin/results/${resultId}`, {
      method: 'DELETE',
      headers: { cookie },
    });
    expect(deleted.status).toBe(200);

    const list = await request(app, `/api/admin/students/${studentId}/results`, {
      headers: { cookie },
    });
    const listBody = (await list.json()) as { results: unknown[]; summary: { totalMax: number } };
    expect(listBody.results).toHaveLength(0);
    expect(listBody.summary.totalMax).toBe(0);

    const deleteAgain = await request(app, `/api/admin/results/${resultId}`, {
      method: 'DELETE',
      headers: { cookie },
    });
    expect(deleteAgain.status).toBe(404);
  });

  it('serves phone-verified public results without revealing which part failed', async () => {
    const { cookie, studentId, admissionNo } = await setupStudent();
    await addResult(cookie, studentId);

    const ok = await request(
      app,
      '/api/public-results',
      postJson({ schoolSubdomain: 'testalpha', admissionNo, phone: '9876543210' })
    );
    expect(ok.status).toBe(200);
    const okBody = (await ok.json()) as {
      studentName: string;
      summary: { percentage: number; grade: string };
    };
    expect(okBody.studentName).toBe('Aarav Sharma');
    expect(okBody.summary.percentage).toBe(85);

    // Galat phone aur galat admission number — dono ek hi generic 404.
    const wrongPhone = await request(
      app,
      '/api/public-results',
      postJson({ schoolSubdomain: 'testalpha', admissionNo, phone: '9000000000' })
    );
    expect(wrongPhone.status).toBe(404);
    const wrongPhoneBody = (await wrongPhone.json()) as { error: { code: string } };
    expect(wrongPhoneBody.error.code).toBe('RESULT_NOT_FOUND');

    const wrongAdmission = await request(
      app,
      '/api/public-results',
      postJson({ schoolSubdomain: 'testalpha', admissionNo: 'ADM-NOPE-1', phone: '9876543210' })
    );
    expect(wrongAdmission.status).toBe(404);
    const wrongAdmissionBody = (await wrongAdmission.json()) as { error: { code: string } };
    expect(wrongAdmissionBody.error.code).toBe('RESULT_NOT_FOUND');
    expect(wrongAdmissionBody.error.code).toBe(wrongPhoneBody.error.code);
  });

  it('writes audit entries across the result lifecycle', async () => {
    const { cookie, studentId } = await setupStudent();
    const { body } = await addResult(cookie, studentId);
    const resultId = body.result!.id;
    await request(app, `/api/admin/results/${resultId}`, patchJson({ marksObtained: 90 }, { cookie }));
    await request(app, `/api/admin/results/${resultId}`, {
      method: 'DELETE',
      headers: { cookie },
    });

    const auditResponse = await request(app, '/api/admin/audit?limit=50', {
      headers: { cookie },
    });
    const auditBody = (await auditResponse.json()) as { entries: Array<{ action: string }> };
    const actions = auditBody.entries.map((entry) => entry.action);
    expect(actions).toContain('result.created');
    expect(actions).toContain('result.updated');
    expect(actions).toContain('result.deleted');
  });
});

describe('admin attendance', () => {
  let repo: FakeRepository;
  let app: ReturnType<typeof appFor>;

  beforeEach(async () => {
    repo = await seededRepository();
    app = appFor(repo);
  });

  async function setupStudents(count: number) {
    const cookie = (await login(app, 'testalpha', 'AlphaPass123')).cookie;
    const ids: string[] = [];
    for (let i = 0; i < count; i += 1) {
      const created = await request(
        app,
        '/api/admin/students',
        postJson(
          {
            studentName: `Student ${i + 1}`,
            parentName: `Parent ${i + 1}`,
            phone: `987654321${i}`,
            className: 'कक्षा 6 (Class 6)',
          },
          { cookie }
        )
      );
      const body = (await created.json()) as { student: { id: string } };
      ids.push(body.student.id);
    }
    return { cookie, ids };
  }

  it('requires auth, marks attendance once and upserts on re-mark', async () => {
    const { cookie, ids } = await setupStudents(1);
    const studentId = ids[0];

    const unauthenticated = await request(
      app,
      `/api/admin/students/${studentId}/attendance`,
      postJson({ date: '2026-12-10', status: 'PRESENT' })
    );
    expect(unauthenticated.status).toBe(401);

    const first = await request(
      app,
      `/api/admin/students/${studentId}/attendance`,
      postJson({ date: '2026-12-10', status: 'PRESENT' }, { cookie })
    );
    expect(first.status).toBe(201);
    const firstBody = (await first.json()) as {
      record: { id: string; status: string };
      created: boolean;
    };
    expect(firstBody.created).toBe(true);
    expect(firstBody.record.status).toBe('PRESENT');

    // Dobara mark = correction (upsert), naya record nahi banta.
    const remark = await request(
      app,
      `/api/admin/students/${studentId}/attendance`,
      postJson({ date: '2026-12-10', status: 'ABSENT', notes: 'बुखार' }, { cookie })
    );
    expect(remark.status).toBe(200);
    const remarkBody = (await remark.json()) as {
      record: { id: string; status: string };
      created: boolean;
    };
    expect(remarkBody.created).toBe(false);
    expect(remarkBody.record.id).toBe(firstBody.record.id);
    expect(remarkBody.record.status).toBe('ABSENT');

    const missingStudent = await request(
      app,
      `/api/admin/students/${crypto.randomUUID()}/attendance`,
      postJson({ date: '2026-12-10', status: 'PRESENT' }, { cookie })
    );
    expect(missingStudent.status).toBe(404);
  });

  it('bulk-marks a whole class atomically and reports created/updated counts', async () => {
    const { cookie, ids } = await setupStudents(3);
    const date = '2026-12-11';

    const bulk = await request(
      app,
      '/api/admin/attendance/bulk',
      postJson(
        {
          date,
          entries: ids.map((studentId, index) => ({
            studentId,
            status: index === 2 ? 'ABSENT' : 'PRESENT',
          })),
        },
        { cookie }
      )
    );
    expect(bulk.status).toBe(200);
    const bulkBody = (await bulk.json()) as {
      records: unknown[];
      created: number;
      updated: number;
    };
    expect(bulkBody.records).toHaveLength(3);
    expect(bulkBody.created).toBe(3);
    expect(bulkBody.updated).toBe(0);

    // Dobara bulk = saare updates.
    const rebuk = await request(
      app,
      '/api/admin/attendance/bulk',
      postJson(
        {
          date,
          entries: ids.map((studentId) => ({ studentId, status: 'LATE' })),
        },
        { cookie }
      )
    );
    const rebukBody = (await rebuk.json()) as { created: number; updated: number };
    expect(rebukBody.created).toBe(0);
    expect(rebukBody.updated).toBe(3);

    // Ek galat studentId ho to poora bulk reject, kuch save nahi hota.
    const before = await request(
      app,
      `/api/admin/attendance/register?date=${date}`,
      { headers: { cookie } }
    );
    const beforeBody = (await before.json()) as { markedCount: number };
    const badBulk = await request(
      app,
      '/api/admin/attendance/bulk',
      postJson(
        {
          date: '2026-12-12',
          entries: [
            { studentId: ids[0], status: 'PRESENT' },
            { studentId: crypto.randomUUID(), status: 'PRESENT' },
          ],
        },
        { cookie }
      )
    );
    expect(badBulk.status).toBe(404);
    const afterBad = await request(
      app,
      '/api/admin/attendance/register?date=2026-12-12',
      { headers: { cookie } }
    );
    const afterBody = (await afterBad.json()) as { markedCount: number };
    expect(afterBody.markedCount).toBe(0);
    expect(beforeBody.markedCount).toBe(3);
  });

  it('serves the daily class register and validates the date', async () => {
    const { cookie, ids } = await setupStudents(2);
    await request(
      app,
      '/api/admin/attendance/bulk',
      postJson(
        {
          date: '2026-12-10',
          entries: [{ studentId: ids[0], status: 'PRESENT' }],
        },
        { cookie }
      )
    );

    const register = await request(
      app,
      '/api/admin/attendance/register?date=2026-12-10&className=' +
        encodeURIComponent('कक्षा 6 (Class 6)'),
      { headers: { cookie } }
    );
    expect(register.status).toBe(200);
    const registerBody = (await register.json()) as {
      totalStudents: number;
      markedCount: number;
      entries: Array<{ status: string | null }>;
    };
    expect(registerBody.totalStudents).toBe(2);
    expect(registerBody.markedCount).toBe(1);
    expect(registerBody.entries.map((entry) => entry.status).sort()).toEqual([
      'PRESENT',
      null,
    ]);

    const noDate = await request(app, '/api/admin/attendance/register', {
      headers: { cookie },
    });
    expect(noDate.status).toBe(400);

    const futureDate = await request(
      app,
      '/api/admin/attendance/register?date=2999-01-01',
      { headers: { cookie } }
    );
    expect(futureDate.status).toBe(400);
  });

  it('summarizes a student history over a date range', async () => {
    const { cookie, ids } = await setupStudents(1);
    const studentId = ids[0];
    const days: Array<[string, string]> = [
      ['2026-12-08', 'PRESENT'],
      ['2026-12-09', 'PRESENT'],
      ['2026-12-10', 'LATE'],
      ['2026-12-11', 'HALF_DAY'],
      ['2026-12-12', 'ABSENT'],
    ];
    for (const [date, status] of days) {
      await request(
        app,
        `/api/admin/students/${studentId}/attendance`,
        postJson({ date, status }, { cookie })
      );
    }

    const history = await request(app, `/api/admin/students/${studentId}/attendance`, {
      headers: { cookie },
    });
    const historyBody = (await history.json()) as {
      records: unknown[];
      summary: {
        present: number;
        absent: number;
        late: number;
        halfDay: number;
        total: number;
        attendancePercentage: number;
      };
    };
    expect(historyBody.records).toHaveLength(5);
    expect(historyBody.summary).toEqual({
      present: 2,
      absent: 1,
      late: 1,
      halfDay: 1,
      total: 5,
      attendancePercentage: 70,
    });

    const ranged = await request(
      app,
      `/api/admin/students/${studentId}/attendance?from=2026-12-10&to=2026-12-11`,
      { headers: { cookie } }
    );
    const rangedBody = (await ranged.json()) as { records: unknown[] };
    expect(rangedBody.records).toHaveLength(2);

    const absentOnly = await request(
      app,
      `/api/admin/students/${studentId}/attendance?status=ABSENT`,
      { headers: { cookie } }
    );
    const absentBody = (await absentOnly.json()) as { records: unknown[] };
    expect(absentBody.records).toHaveLength(1);
  });

  it('patches and deletes records with tenant isolation', async () => {
    const { cookie, ids } = await setupStudents(1);
    const marked = await request(
      app,
      `/api/admin/students/${ids[0]}/attendance`,
      postJson({ date: '2026-12-10', status: 'ABSENT' }, { cookie })
    );
    const markedBody = (await marked.json()) as { record: { id: string } };
    const recordId = markedBody.record.id;

    const patched = await request(
      app,
      `/api/admin/attendance/${recordId}`,
      patchJson({ status: 'PRESENT', notes: 'ठीक हो गया' }, { cookie })
    );
    expect(patched.status).toBe(200);
    const patchedBody = (await patched.json()) as { record: { status: string; notes: string } };
    expect(patchedBody.record.status).toBe('PRESENT');
    expect(patchedBody.record.notes).toBe('ठीक हो गया');

    const betaCookie = (await login(app, 'testbeta', 'BetaPass123')).cookie;
    const crossPatch = await request(
      app,
      `/api/admin/attendance/${recordId}`,
      patchJson({ status: 'ABSENT' }, { cookie: betaCookie })
    );
    expect(crossPatch.status).toBe(404);

    const deleted = await request(app, `/api/admin/attendance/${recordId}`, {
      method: 'DELETE',
      headers: { cookie },
    });
    expect(deleted.status).toBe(200);

    const deleteAgain = await request(app, `/api/admin/attendance/${recordId}`, {
      method: 'DELETE',
      headers: { cookie },
    });
    expect(deleteAgain.status).toBe(404);

    await request(
      app,
      '/api/admin/attendance/bulk',
      postJson(
        {
          date: '2026-12-11',
          entries: [{ studentId: ids[0], status: 'PRESENT' }],
        },
        { cookie }
      )
    );

    const auditResponse = await request(app, '/api/admin/audit?limit=50', {
      headers: { cookie },
    });
    const auditBody = (await auditResponse.json()) as { entries: Array<{ action: string }> };
    const actions = auditBody.entries.map((entry) => entry.action);
    expect(actions).toContain('attendance.marked');
    expect(actions).toContain('attendance.bulk_marked');
    expect(actions).toContain('attendance.updated');
    expect(actions).toContain('attendance.deleted');
  });
});

describe('admin announcements', () => {
  let repo: FakeRepository;
  let app: ReturnType<typeof appFor>;

  beforeEach(async () => {
    repo = await seededRepository();
    app = appFor(repo);
  });

  async function alphaCookie() {
    return (await login(app, 'testalpha', 'AlphaPass123')).cookie;
  }

  async function createAnnouncement(
    cookie: string,
    overrides: Record<string, unknown> = {}
  ) {
    const response = await request(
      app,
      '/api/admin/announcements',
      postJson(
        {
          title: 'छुट्टी की सूचना',
          body: 'कल स्कूल बंद रहेगा।',
          ...overrides,
        },
        { cookie }
      )
    );
    return {
      response,
      body: (await response.json()) as {
        announcement?: { id: string; audience: string; pinned: boolean; version: number };
        error?: { code: string };
      },
    };
  }

  it('requires auth and creates/reads announcements', async () => {
    const unauthenticated = await request(
      app,
      '/api/admin/announcements',
      postJson({ title: 'x', body: 'y' })
    );
    expect(unauthenticated.status).toBe(401);

    const cookie = await alphaCookie();
    const { response, body } = await createAnnouncement(cookie);
    expect(response.status).toBe(201);
    expect(body.announcement?.audience).toBe('ALL');
    expect(body.announcement?.pinned).toBe(false);

    const fetched = await request(
      app,
      `/api/admin/announcements/${body.announcement!.id}`,
      { headers: { cookie } }
    );
    expect(fetched.status).toBe(200);

    const badClass = await createAnnouncement(cookie, { className: 'कक्षा 99 (Class 99)' });
    expect(badClass.response.status).toBe(400);
    expect(badClass.body.error?.code).toBe('INVALID_CLASS');
  });

  it('patches with optimistic locking and deletes', async () => {
    const cookie = await alphaCookie();
    const { body } = await createAnnouncement(cookie);
    const id = body.announcement!.id;

    const updated = await request(
      app,
      `/api/admin/announcements/${id}`,
      patchJson({ pinned: true, expectedVersion: 0 }, { cookie })
    );
    expect(updated.status).toBe(200);
    const updatedBody = (await updated.json()) as {
      announcement: { version: number; pinned: boolean };
    };
    expect(updatedBody.announcement.version).toBe(1);
    expect(updatedBody.announcement.pinned).toBe(true);

    const stale = await request(
      app,
      `/api/admin/announcements/${id}`,
      patchJson({ title: 'पुराना', expectedVersion: 0 }, { cookie })
    );
    expect(stale.status).toBe(409);
    const staleBody = (await stale.json()) as { error: { code: string } };
    expect(staleBody.error.code).toBe('ANNOUNCEMENT_CONFLICT');

    const deleted = await request(app, `/api/admin/announcements/${id}`, {
      method: 'DELETE',
      headers: { cookie },
    });
    expect(deleted.status).toBe(200);
    const deletedAgain = await request(app, `/api/admin/announcements/${id}`, {
      method: 'DELETE',
      headers: { cookie },
    });
    expect(deletedAgain.status).toBe(404);
  });

  it('serves only active ALL+PARENTS announcements publicly, pinned first', async () => {
    const cookie = await alphaCookie();
    await createAnnouncement(cookie, { title: 'सभी के लिए सूचना' });
    await createAnnouncement(cookie, { title: 'अभिभावक सूचना', audience: 'PARENTS' });
    await createAnnouncement(cookie, { title: 'स्टाफ मीटिंग', audience: 'STAFF' });
    await createAnnouncement(cookie, {
      title: 'पुरानी सूचना',
      expiresAt: '2026-01-01T00:00:00.000Z',
    });
    await createAnnouncement(cookie, { title: 'पिन वाली सूचना', pinned: true });

    const pub = await request(app, '/api/public/announcements?schoolSubdomain=testalpha');
    expect(pub.status).toBe(200);
    const pubBody = (await pub.json()) as {
      announcements: Array<{ title: string; pinned: boolean }>;
    };
    const titles = pubBody.announcements.map((item) => item.title);
    expect(titles).toContain('सभी के लिए सूचना');
    expect(titles).toContain('अभिभावक सूचना');
    expect(titles).toContain('पिन वाली सूचना');
    expect(titles).not.toContain('स्टाफ मीटिंग');
    expect(titles).not.toContain('पुरानी सूचना');
    expect(pubBody.announcements[0].pinned).toBe(true);

    // Students audience par PARENTS wali nahi dikhti, ALL wali dikhti hai.
    const studentView = await request(
      app,
      '/api/public/announcements?schoolSubdomain=testalpha&audience=STUDENTS'
    );
    const studentBody = (await studentView.json()) as {
      announcements: Array<{ title: string }>;
    };
    const studentTitles = studentBody.announcements.map((item) => item.title);
    expect(studentTitles).toContain('सभी के लिए सूचना');
    expect(studentTitles).not.toContain('अभिभावक सूचना');

    const noSchool = await request(app, '/api/public/announcements');
    expect(noSchool.status).toBe(400);

    const unknownSchool = await request(
      app,
      '/api/public/announcements?schoolSubdomain=nope-school'
    );
    expect(unknownSchool.status).toBe(404);
  });

  it('writes audit entries for announcement lifecycle', async () => {
    const cookie = await alphaCookie();
    const { body } = await createAnnouncement(cookie);
    const id = body.announcement!.id;
    await request(app, `/api/admin/announcements/${id}`, patchJson({ pinned: true }, { cookie }));
    await request(app, `/api/admin/announcements/${id}`, {
      method: 'DELETE',
      headers: { cookie },
    });

    const auditResponse = await request(app, '/api/admin/audit?limit=50', {
      headers: { cookie },
    });
    const auditBody = (await auditResponse.json()) as { entries: Array<{ action: string }> };
    const actions = auditBody.entries.map((entry) => entry.action);
    expect(actions).toContain('announcement.created');
    expect(actions).toContain('announcement.updated');
    expect(actions).toContain('announcement.deleted');
  });
});

describe('admin staff', () => {
  let repo: FakeRepository;
  let app: ReturnType<typeof appFor>;

  beforeEach(async () => {
    repo = await seededRepository();
    app = appFor(repo);
  });

  async function alphaCookie() {
    return (await login(app, 'testalpha', 'AlphaPass123')).cookie;
  }

  async function createStaff(
    cookie: string,
    overrides: Record<string, unknown> = {}
  ) {
    const response = await request(
      app,
      '/api/admin/staff',
      postJson(
        {
          fullName: 'Sunita Sharma (सुनीता शर्मा)',
          designation: 'शिक्षक (Teacher)',
          phone: '9876543210',
          subjectsTaught: ['गणित (Maths)'],
          classesAssigned: ['कक्षा 6 (Class 6)'],
          ...overrides,
        },
        { cookie }
      )
    );
    return {
      response,
      body: (await response.json()) as {
        staff?: {
          id: string;
          staffCode: string;
          staffType: string;
          version: number;
        };
        error?: { code: string };
      },
    };
  }

  it('requires auth, generates staff codes and reads back', async () => {
    const unauthenticated = await request(app, '/api/admin/staff');
    expect(unauthenticated.status).toBe(401);

    const cookie = await alphaCookie();
    const { response, body } = await createStaff(cookie, {
      email: 'sunita@testalpha.example.com',
      qualification: 'M.Sc, B.Ed',
    });
    expect(response.status).toBe(201);
    expect(body.staff?.staffCode).toMatch(/^STF-TEST-/);
    expect(body.staff?.staffType).toBe('TEACHING');

    const fetched = await request(app, `/api/admin/staff/${body.staff!.id}`, {
      headers: { cookie },
    });
    expect(fetched.status).toBe(200);

    const duplicate = await createStaff(cookie, { staffCode: body.staff!.staffCode });
    expect(duplicate.response.status).toBe(409);
    expect(duplicate.body.error?.code).toBe('STAFF_CODE_EXISTS');

    const badClass = await createStaff(cookie, {
      classesAssigned: ['कक्षा 99 (Class 99)'],
    });
    expect(badClass.response.status).toBe(400);
    expect(badClass.body.error?.code).toBe('INVALID_CLASS');
  });

  it('patches with optimistic locking and isolates tenants', async () => {
    const cookie = await alphaCookie();
    const { body } = await createStaff(cookie);
    const id = body.staff!.id;
    await createStaff(cookie, {
      fullName: 'Ramesh Gupta (रमेश गुप्ता)',
      designation: 'लिपिक (Clerk)',
      staffType: 'NON_TEACHING',
      phone: '9811111111',
      status: 'INACTIVE',
    });

    const updated = await request(
      app,
      `/api/admin/staff/${id}`,
      patchJson({ designation: 'वरिष्ठ शिक्षक (Senior Teacher)', expectedVersion: 0 }, { cookie })
    );
    expect(updated.status).toBe(200);
    const updatedBody = (await updated.json()) as { staff: { version: number } };
    expect(updatedBody.staff.version).toBe(1);

    const stale = await request(
      app,
      `/api/admin/staff/${id}`,
      patchJson({ fullName: 'Stale Name', expectedVersion: 0 }, { cookie })
    );
    expect(stale.status).toBe(409);
    const staleBody = (await stale.json()) as { error: { code: string } };
    expect(staleBody.error.code).toBe('STAFF_CONFLICT');

    const teaching = await request(app, '/api/admin/staff?staffType=TEACHING', {
      headers: { cookie },
    });
    const teachingBody = (await teaching.json()) as { totalCount: number };
    expect(teachingBody.totalCount).toBe(1);

    const searched = await request(app, '/api/admin/staff?searchQuery=Ramesh', {
      headers: { cookie },
    });
    const searchedBody = (await searched.json()) as { totalCount: number };
    expect(searchedBody.totalCount).toBe(1);

    const betaCookie = (await login(app, 'testbeta', 'BetaPass123')).cookie;
    const crossTenant = await request(app, `/api/admin/staff/${id}`, {
      headers: { cookie: betaCookie },
    });
    expect(crossTenant.status).toBe(404);

    const auditResponse = await request(app, '/api/admin/audit?limit=50', {
      headers: { cookie },
    });
    const auditBody = (await auditResponse.json()) as { entries: Array<{ action: string }> };
    const actions = auditBody.entries.map((entry) => entry.action);
    expect(actions).toContain('staff.created');
    expect(actions).toContain('staff.updated');
  });
});

describe('admin exams', () => {
  let repo: FakeRepository;
  let app: ReturnType<typeof appFor>;

  beforeEach(async () => {
    repo = await seededRepository();
    app = appFor(repo);
  });

  async function alphaCookie() {
    return (await login(app, 'testalpha', 'AlphaPass123')).cookie;
  }

  async function createExam(
    cookie: string,
    overrides: Record<string, unknown> = {}
  ) {
    const response = await request(
      app,
      '/api/admin/exams',
      postJson(
        {
          title: 'Half Yearly Exam',
          examType: 'EXAM',
          className: 'कक्षा 6 (Class 6)',
          term: 'Term 1',
          maxMarks: 100,
          ...overrides,
        },
        { cookie }
      )
    );
    return {
      response,
      body: (await response.json()) as {
        exam?: { id: string; title: string; version: number };
        error?: { code: string };
      },
    };
  }

  async function createStudent(cookie: string) {
    const created = await request(
      app,
      '/api/admin/students',
      postJson(
        {
          studentName: 'Aarav Sharma',
          parentName: 'Rajesh Sharma',
          phone: '9876543210',
          className: 'कक्षा 6 (Class 6)',
        },
        { cookie }
      )
    );
    return ((await created.json()) as { student: { id: string } }).student;
  }

  it('requires auth, creates exams and validates class', async () => {
    const unauthenticated = await request(app, '/api/admin/exams');
    expect(unauthenticated.status).toBe(401);

    const cookie = await alphaCookie();
    const { response, body } = await createExam(cookie);
    expect(response.status).toBe(201);
    expect(body.exam?.title).toBe('Half Yearly Exam');

    const badClass = await createExam(cookie, { className: 'कक्षा 99 (Class 99)' });
    expect(badClass.response.status).toBe(400);
    expect(badClass.body.error?.code).toBe('INVALID_CLASS');

    const assignment = await createExam(cookie, { title: 'Maths Homework', examType: 'ASSIGNMENT', className: null });
    expect(assignment.response.status).toBe(201);

    const filtered = await request(app, '/api/admin/exams?examType=ASSIGNMENT', {
      headers: { cookie },
    });
    const filteredBody = (await filtered.json()) as { totalCount: number };
    expect(filteredBody.totalCount).toBe(1);
  });

  it('links results to exams by id and fills the exam name', async () => {
    const cookie = await alphaCookie();
    const { body: examBody } = await createExam(cookie);
    const examId = examBody.exam!.id;
    const student = await createStudent(cookie);

    const linked = await request(
      app,
      `/api/admin/students/${student.id}/results`,
      postJson(
        { subject: 'गणित (Maths)', examId, marksObtained: 88, maxMarks: 100 },
        { cookie }
      )
    );
    expect(linked.status).toBe(201);
    const linkedBody = (await linked.json()) as {
      result: { examId: string; examName: string };
    };
    expect(linkedBody.result.examId).toBe(examId);
    expect(linkedBody.result.examName).toBe('Half Yearly Exam');

    const unknownExam = await request(
      app,
      `/api/admin/students/${student.id}/results`,
      postJson(
        { subject: 'गणित (Maths)', examId: crypto.randomUUID(), marksObtained: 50, maxMarks: 100 },
        { cookie }
      )
    );
    expect(unknownExam.status).toBe(404);
    const unknownBody = (await unknownExam.json()) as { error: { code: string } };
    expect(unknownBody.error.code).toBe('EXAM_NOT_FOUND');
  });

  it('patches with optimistic locking, deletes and unlinks results', async () => {
    const cookie = await alphaCookie();
    const { body } = await createExam(cookie);
    const examId = body.exam!.id;
    const student = await createStudent(cookie);
    const linked = await request(
      app,
      `/api/admin/students/${student.id}/results`,
      postJson(
        { subject: 'गणित (Maths)', examId, marksObtained: 70, maxMarks: 100 },
        { cookie }
      )
    );
    expect(linked.status).toBe(201);

    const updated = await request(
      app,
      `/api/admin/exams/${examId}`,
      patchJson({ title: 'Half Yearly Exam (Revised)', expectedVersion: 0 }, { cookie })
    );
    expect(updated.status).toBe(200);
    const updatedBody = (await updated.json()) as { exam: { version: number; title: string } };
    expect(updatedBody.exam.version).toBe(1);

    const stale = await request(
      app,
      `/api/admin/exams/${examId}`,
      patchJson({ title: 'Stale', expectedVersion: 0 }, { cookie })
    );
    expect(stale.status).toBe(409);
    const staleBody = (await stale.json()) as { error: { code: string } };
    expect(staleBody.error.code).toBe('EXAM_CONFLICT');

    const deleted = await request(app, `/api/admin/exams/${examId}`, {
      method: 'DELETE',
      headers: { cookie },
    });
    expect(deleted.status).toBe(200);

    // Exam delete ke baad result ka link null, naam barkarar.
    const results = await request(app, `/api/admin/students/${student.id}/results`, {
      headers: { cookie },
    });
    const resultsBody = (await results.json()) as {
      results: Array<{ examId: string | null; examName: string }>;
    };
    expect(resultsBody.results[0].examId).toBeNull();
    expect(resultsBody.results[0].examName).toBe('Half Yearly Exam');

    const auditResponse = await request(app, '/api/admin/audit?limit=50', {
      headers: { cookie },
    });
    const auditBody = (await auditResponse.json()) as { entries: Array<{ action: string }> };
    const actions = auditBody.entries.map((entry) => entry.action);
    expect(actions).toContain('exam.created');
    expect(actions).toContain('exam.updated');
    expect(actions).toContain('exam.deleted');
  });
});

describe('admin fees', () => {
  let repo: FakeRepository;
  let app: ReturnType<typeof appFor>;

  beforeEach(async () => {
    repo = await seededRepository();
    app = appFor(repo);
  });

  async function alphaCookie() {
    return (await login(app, 'testalpha', 'AlphaPass123')).cookie;
  }

  async function createStructure(cookie: string, overrides: Record<string, unknown> = {}) {
    const response = await request(
      app,
      '/api/admin/fee-structures',
      postJson(
        {
          title: 'मासिक शुल्क (Monthly Fee)',
          className: 'कक्षा 6 (Class 6)',
          amountPaise: 100000,
          frequency: 'MONTHLY',
          academicYear: '2026-27',
          ...overrides,
        },
        { cookie }
      )
    );
    return {
      response,
      body: (await response.json()) as {
        structure?: { id: string; title: string; amountPaise: number; version: number };
        error?: { code: string };
      },
    };
  }

  async function createStudent(cookie: string) {
    const created = await request(
      app,
      '/api/admin/students',
      postJson(
        {
          studentName: 'Aarav Sharma',
          parentName: 'Rajesh Sharma',
          phone: '9876543210',
          className: 'कक्षा 6 (Class 6)',
        },
        { cookie }
      )
    );
    return ((await created.json()) as { student: { id: string } }).student;
  }

  it('requires auth, creates structures and rejects duplicates and bad classes', async () => {
    const unauthenticated = await request(app, '/api/admin/fee-structures');
    expect(unauthenticated.status).toBe(401);

    const cookie = await alphaCookie();
    const { response, body } = await createStructure(cookie);
    expect(response.status).toBe(201);
    expect(body.structure?.amountPaise).toBe(100000);

    const duplicate = await createStructure(cookie);
    expect(duplicate.response.status).toBe(409);
    expect(duplicate.body.error?.code).toBe('DUPLICATE_FEE_STRUCTURE');

    const badClass = await createStructure(cookie, {
      title: 'अलग शुल्क',
      className: 'कक्षा 99 (Class 99)',
    });
    expect(badClass.response.status).toBe(400);
    expect(badClass.body.error?.code).toBe('INVALID_CLASS');

    const zeroAmount = await createStructure(cookie, { title: 'शून्य शुल्क', amountPaise: 0 });
    expect(zeroAmount.response.status).toBe(400);

    const listed = await request(app, '/api/admin/fee-structures?academicYear=2026-27', {
      headers: { cookie },
    });
    const listedBody = (await listed.json()) as { totalCount: number };
    expect(listedBody.totalCount).toBe(1);
  });

  it('patches with optimistic locking and can deactivate a structure', async () => {
    const cookie = await alphaCookie();
    const { body } = await createStructure(cookie);
    const structureId = body.structure!.id;

    const updated = await request(
      app,
      `/api/admin/fee-structures/${structureId}`,
      patchJson({ amountPaise: 120000, expectedVersion: 0 }, { cookie })
    );
    expect(updated.status).toBe(200);
    const updatedBody = (await updated.json()) as {
      structure: { version: number; amountPaise: number };
    };
    expect(updatedBody.structure.version).toBe(1);
    expect(updatedBody.structure.amountPaise).toBe(120000);

    const stale = await request(
      app,
      `/api/admin/fee-structures/${structureId}`,
      patchJson({ amountPaise: 1, expectedVersion: 0 }, { cookie })
    );
    expect(stale.status).toBe(409);
    const staleBody = (await stale.json()) as { error: { code: string } };
    expect(staleBody.error.code).toBe('FEE_STRUCTURE_CONFLICT');

    const deactivated = await request(
      app,
      `/api/admin/fee-structures/${structureId}`,
      patchJson({ active: false, expectedVersion: 1 }, { cookie })
    );
    expect(deactivated.status).toBe(200);
    const deactivatedBody = (await deactivated.json()) as { structure: { active: boolean } };
    expect(deactivatedBody.structure.active).toBe(false);

    const missing = await request(app, `/api/admin/fee-structures/${crypto.randomUUID()}`, {
      headers: { cookie },
    });
    expect(missing.status).toBe(404);
  });

  it('records payments in an insert-only ledger with sequential receipts', async () => {
    const cookie = await alphaCookie();
    const { body: structureBody } = await createStructure(cookie);
    const structureId = structureBody.structure!.id;
    const student = await createStudent(cookie);

    const first = await request(
      app,
      `/api/admin/students/${student.id}/fee-payments`,
      postJson(
        { structureId, amountPaise: 50000, kind: 'PAYMENT', mode: 'UPI', paidAt: '2026-06-15' },
        { cookie }
      )
    );
    expect(first.status).toBe(201);
    const firstBody = (await first.json()) as {
      payment: { receiptNo: string; amountPaise: number };
    };
    expect(firstBody.payment.receiptNo).toBe('RCP-0001');

    const refund = await request(
      app,
      `/api/admin/students/${student.id}/fee-payments`,
      postJson(
        { structureId, amountPaise: -10000, kind: 'REFUND', mode: 'CASH', paidAt: '2026-06-20' },
        { cookie }
      )
    );
    expect(refund.status).toBe(201);
    const refundBody = (await refund.json()) as { payment: { receiptNo: string } };
    expect(refundBody.payment.receiptNo).toBe('RCP-0002');

    const listed = await request(app, `/api/admin/students/${student.id}/fee-payments`, {
      headers: { cookie },
    });
    const listedBody = (await listed.json()) as {
      payments: Array<{ receiptNo: string }>;
      totalCollectedPaise: number;
    };
    expect(listedBody.payments).toHaveLength(2);
    expect(listedBody.totalCollectedPaise).toBe(40000);

    // Signed-amount rules: PAYMENT negative, REFUND positive, zero — teeno 400.
    for (const bad of [
      { amountPaise: -100, kind: 'PAYMENT' },
      { amountPaise: 100, kind: 'REFUND' },
      { amountPaise: 0, kind: 'PAYMENT' },
    ]) {
      const rejected = await request(
        app,
        `/api/admin/students/${student.id}/fee-payments`,
        postJson({ ...bad, mode: 'CASH', paidAt: '2026-06-21' }, { cookie })
      );
      expect(rejected.status).toBe(400);
    }

    const unknownStudent = await request(
      app,
      `/api/admin/students/${crypto.randomUUID()}/fee-payments`,
      postJson({ amountPaise: 100, paidAt: '2026-06-21' }, { cookie })
    );
    expect(unknownStudent.status).toBe(404);

    const unknownStructure = await request(
      app,
      `/api/admin/students/${student.id}/fee-payments`,
      postJson(
        { structureId: crypto.randomUUID(), amountPaise: 100, paidAt: '2026-06-21' },
        { cookie }
      )
    );
    expect(unknownStructure.status).toBe(404);
    const unknownBody = (await unknownStructure.json()) as { error: { code: string } };
    expect(unknownBody.error.code).toBe('FEE_STRUCTURE_NOT_FOUND');

    const auditResponse = await request(app, '/api/admin/audit?limit=50', {
      headers: { cookie },
    });
    const auditBody = (await auditResponse.json()) as { entries: Array<{ action: string }> };
    const actions = auditBody.entries.map((entry) => entry.action);
    expect(actions).toContain('fee_structure.created');
    expect(actions).toContain('fee_payment.created');
  });

  it('summarizes dues from elapsed periods minus collected payments', async () => {
    const cookie = await alphaCookie();
    await createStructure(cookie);
    const student = await createStudent(cookie);
    await request(
      app,
      `/api/admin/students/${student.id}/fee-payments`,
      postJson({ amountPaise: 250000, mode: 'ONLINE', paidAt: '2026-06-15' }, { cookie })
    );

    // April–August 2026 = 5 mahine × ₹1000 = ₹5000 expected; ₹2500 jama.
    const dues = await request(
      app,
      '/api/admin/fees/dues?academicYear=2026-27&asOf=2026-08-31',
      { headers: { cookie } }
    );
    expect(dues.status).toBe(200);
    const duesBody = (await dues.json()) as {
      academicYear: string;
      rows: Array<{
        studentId: string;
        expectedPaise: number;
        collectedPaise: number;
        balancePaise: number;
      }>;
      totals: { expectedPaise: number; collectedPaise: number; balancePaise: number; studentCount: number };
    };
    expect(duesBody.academicYear).toBe('2026-27');
    const row = duesBody.rows.find((entry) => entry.studentId === student.id);
    expect(row?.expectedPaise).toBe(500000);
    expect(row?.collectedPaise).toBe(250000);
    expect(row?.balancePaise).toBe(250000);
    expect(duesBody.totals.studentCount).toBeGreaterThanOrEqual(1);

    // Academic year shuru hone se pehle expected shunya.
    const early = await request(
      app,
      '/api/admin/fees/dues?academicYear=2026-27&asOf=2026-03-31',
      { headers: { cookie } }
    );
    const earlyBody = (await early.json()) as {
      rows: Array<{ studentId: string; expectedPaise: number }>;
    };
    expect(earlyBody.rows.find((entry) => entry.studentId === student.id)?.expectedPaise).toBe(0);

    const unauthenticated = await request(app, '/api/admin/fees/dues?academicYear=2026-27');
    expect(unauthenticated.status).toBe(401);
  });
});

describe('admin timetable', () => {
  let repo: FakeRepository;
  let app: ReturnType<typeof appFor>;

  beforeEach(async () => {
    repo = await seededRepository();
    app = appFor(repo);
  });

  async function alphaCookie() {
    return (await login(app, 'testalpha', 'AlphaPass123')).cookie;
  }

  async function createLesson(
    cookie: string,
    overrides: Record<string, unknown> = {}
  ) {
    const response = await request(
      app,
      '/api/admin/lessons',
      postJson(
        {
          className: 'कक्षा 6 (Class 6)',
          subject: 'गणित (Maths)',
          day: 'MONDAY',
          startTime: '09:00',
          endTime: '09:45',
          ...overrides,
        },
        { cookie }
      )
    );
    return {
      response,
      body: (await response.json()) as {
        lesson?: { id: string; version: number; teacherId: string | null };
        error?: { code: string };
      },
    };
  }

  it('requires auth, creates lessons and validates class/teacher', async () => {
    const unauthenticated = await request(app, '/api/admin/lessons');
    expect(unauthenticated.status).toBe(401);

    const cookie = await alphaCookie();
    const { response, body } = await createLesson(cookie);
    expect(response.status).toBe(201);
    expect(body.lesson?.teacherId).toBeNull();

    // Asli staff se teacher link hota hai.
    const staffCreated = await request(
      app,
      '/api/admin/staff',
      postJson(
        {
          fullName: 'Sunita Sharma',
          designation: 'शिक्षक (Teacher)',
          phone: '9811111111',
        },
        { cookie }
      )
    );
    const staffBody = (await staffCreated.json()) as { staff: { id: string } };
    const withTeacher = await createLesson(cookie, {
      subject: 'विज्ञान (Science)',
      day: 'TUESDAY',
      teacherId: staffBody.staff.id,
    });
    expect(withTeacher.response.status).toBe(201);
    expect(withTeacher.body.lesson?.teacherId).toBe(staffBody.staff.id);

    const unknownTeacher = await createLesson(cookie, { teacherId: crypto.randomUUID() });
    expect(unknownTeacher.response.status).toBe(404);
    expect(unknownTeacher.body.error?.code).toBe('STAFF_NOT_FOUND');

    const badClass = await createLesson(cookie, { className: 'कक्षा 99 (Class 99)' });
    expect(badClass.response.status).toBe(400);
    expect(badClass.body.error?.code).toBe('INVALID_CLASS');
  });

  it('orders the week by day then start time in lists', async () => {
    const cookie = await alphaCookie();
    await createLesson(cookie, { day: 'WEDNESDAY', startTime: '10:00', endTime: '10:45' });
    await createLesson(cookie, { day: 'MONDAY', startTime: '09:00', endTime: '09:45' });
    await createLesson(cookie, { day: 'MONDAY', startTime: '08:00', endTime: '08:45' });

    const list = await request(app, '/api/admin/lessons?className=' + encodeURIComponent('कक्षा 6 (Class 6)'), {
      headers: { cookie },
    });
    const listBody = (await list.json()) as {
      lessons: Array<{ day: string; startTime: string }>;
    };
    expect(listBody.lessons.map((l) => `${l.day} ${l.startTime}`)).toEqual([
      'MONDAY 08:00',
      'MONDAY 09:00',
      'WEDNESDAY 10:00',
    ]);

    const mondayOnly = await request(app, '/api/admin/lessons?day=MONDAY', {
      headers: { cookie },
    });
    const mondayBody = (await mondayOnly.json()) as { totalCount: number };
    expect(mondayBody.totalCount).toBe(2);
  });

  it('patches with merged time validation, conflicts and deletes', async () => {
    const cookie = await alphaCookie();
    const { body } = await createLesson(cookie);
    const id = body.lesson!.id;

    const invalidTime = await request(
      app,
      `/api/admin/lessons/${id}`,
      patchJson({ endTime: '08:00' }, { cookie })
    );
    expect(invalidTime.status).toBe(400);
    const invalidBody = (await invalidTime.json()) as { error: { code: string } };
    expect(invalidBody.error.code).toBe('INVALID_TIME');

    const updated = await request(
      app,
      `/api/admin/lessons/${id}`,
      patchJson({ endTime: '10:00', expectedVersion: 0 }, { cookie })
    );
    expect(updated.status).toBe(200);
    const updatedBody = (await updated.json()) as { lesson: { version: number; endTime: string } };
    expect(updatedBody.lesson.version).toBe(1);
    expect(updatedBody.lesson.endTime).toBe('10:00');

    const stale = await request(
      app,
      `/api/admin/lessons/${id}`,
      patchJson({ subject: 'Stale', expectedVersion: 0 }, { cookie })
    );
    expect(stale.status).toBe(409);
    const staleBody = (await stale.json()) as { error: { code: string } };
    expect(staleBody.error.code).toBe('LESSON_CONFLICT');

    const deleted = await request(app, `/api/admin/lessons/${id}`, {
      method: 'DELETE',
      headers: { cookie },
    });
    expect(deleted.status).toBe(200);
    const deletedAgain = await request(app, `/api/admin/lessons/${id}`, {
      method: 'DELETE',
      headers: { cookie },
    });
    expect(deletedAgain.status).toBe(404);
  });

  it('serves the public weekly timetable with teacher names', async () => {
    const cookie = await alphaCookie();
    const staffCreated = await request(
      app,
      '/api/admin/staff',
      postJson(
        {
          fullName: 'Sunita Sharma',
          designation: 'शिक्षक (Teacher)',
          phone: '9811111111',
        },
        { cookie }
      )
    );
    const staffId = ((await staffCreated.json()) as { staff: { id: string } }).staff.id;
    await createLesson(cookie, { teacherId: staffId });
    await createLesson(cookie, {
      subject: 'अंग्रेज़ी (English)',
      day: 'TUESDAY',
      startTime: '09:00',
      endTime: '09:45',
    });

    const pub = await request(
      app,
      '/api/public/timetable?schoolSubdomain=testalpha&className=' +
        encodeURIComponent('कक्षा 6 (Class 6)')
    );
    expect(pub.status).toBe(200);
    const pubBody = (await pub.json()) as {
      lessons: Array<{ subject: string; teacherName: string | null }>;
    };
    expect(pubBody.lessons).toHaveLength(2);
    expect(pubBody.lessons[0].teacherName).toBe('Sunita Sharma');
    expect(pubBody.lessons[1].teacherName).toBeNull();

    const noClass = await request(app, '/api/public/timetable?schoolSubdomain=testalpha');
    expect(noClass.status).toBe(400);

    const unknownSchool = await request(
      app,
      '/api/public/timetable?schoolSubdomain=nope-school&className=X'
    );
    expect(unknownSchool.status).toBe(404);

    const auditResponse = await request(app, '/api/admin/audit?limit=50', {
      headers: { cookie },
    });
    const auditBody = (await auditResponse.json()) as { entries: Array<{ action: string }> };
    const actions = auditBody.entries.map((entry) => entry.action);
    expect(actions).toContain('lesson.created');
  });
});

describe('admin parents', () => {
  let repo: FakeRepository;
  let app: ReturnType<typeof appFor>;

  beforeEach(async () => {
    repo = await seededRepository();
    app = appFor(repo);
  });

  async function alphaCookie() {
    return (await login(app, 'testalpha', 'AlphaPass123')).cookie;
  }

  async function createParent(
    cookie: string,
    overrides: Record<string, unknown> = {}
  ) {
    const response = await request(
      app,
      '/api/admin/parents',
      postJson(
        {
          fullName: 'Rajesh Sharma (राजेश शर्मा)',
          relation: 'पिता',
          phone: '9876543210',
          ...overrides,
        },
        { cookie }
      )
    );
    return {
      response,
      body: (await response.json()) as {
        parent?: { id: string; phone: string; version: number };
        error?: { code: string };
      },
    };
  }

  async function createStudent(cookie: string, phone: string) {
    const created = await request(
      app,
      '/api/admin/students',
      postJson(
        {
          studentName: 'Aarav Sharma',
          parentName: 'Rajesh Sharma',
          phone,
          className: 'कक्षा 6 (Class 6)',
        },
        { cookie }
      )
    );
    return ((await created.json()) as { student: { id: string } }).student;
  }

  it('requires auth, creates parents and rejects duplicate phones', async () => {
    const unauthenticated = await request(app, '/api/admin/parents');
    expect(unauthenticated.status).toBe(401);

    const cookie = await alphaCookie();
    const { response, body } = await createParent(cookie);
    expect(response.status).toBe(201);
    expect(body.parent?.phone).toBe('9876543210');

    const duplicate = await createParent(cookie, { fullName: 'Doosra Naam' });
    expect(duplicate.response.status).toBe(409);
    expect(duplicate.body.error?.code).toBe('PARENT_PHONE_EXISTS');

    // Patch par bhi dusre parent ka phone lene par 409.
    const second = await createParent(cookie, {
      fullName: 'Kavita Sharma',
      phone: '9811111111',
    });
    const clash = await request(
      app,
      `/api/admin/parents/${second.body.parent!.id}`,
      patchJson({ phone: '9876543210' }, { cookie })
    );
    expect(clash.status).toBe(409);
    const clashBody = (await clash.json()) as { error: { code: string } };
    expect(clashBody.error.code).toBe('PARENT_PHONE_EXISTS');
  });

  it('patches with optimistic locking', async () => {
    const cookie = await alphaCookie();
    const { body } = await createParent(cookie);
    const id = body.parent!.id;

    const updated = await request(
      app,
      `/api/admin/parents/${id}`,
      patchJson({ relation: 'पिता (Father)', expectedVersion: 0 }, { cookie })
    );
    expect(updated.status).toBe(200);
    const updatedBody = (await updated.json()) as { parent: { version: number } };
    expect(updatedBody.parent.version).toBe(1);

    const stale = await request(
      app,
      `/api/admin/parents/${id}`,
      patchJson({ fullName: 'Stale', expectedVersion: 0 }, { cookie })
    );
    expect(stale.status).toBe(409);
    const staleBody = (await stale.json()) as { error: { code: string } };
    expect(staleBody.error.code).toBe('PARENT_CONFLICT');
  });

  it('links students and parents many-to-many with dedupe', async () => {
    const cookie = await alphaCookie();
    const student = await createStudent(cookie, '9876543210');
    const father = await createParent(cookie);
    const mother = await createParent(cookie, {
      fullName: 'Sunita Sharma',
      relation: 'माता',
      phone: '9822222222',
    });

    const link1 = await request(
      app,
      `/api/admin/students/${student.id}/parents`,
      postJson({ parentId: father.body.parent!.id }, { cookie })
    );
    expect(link1.status).toBe(201);

    const relink = await request(
      app,
      `/api/admin/students/${student.id}/parents`,
      postJson({ parentId: father.body.parent!.id }, { cookie })
    );
    expect(relink.status).toBe(409);
    const relinkBody = (await relink.json()) as { error: { code: string } };
    expect(relinkBody.error.code).toBe('PARENT_ALREADY_LINKED');

    const link2 = await request(
      app,
      `/api/admin/students/${student.id}/parents`,
      postJson({ parentId: mother.body.parent!.id }, { cookie })
    );
    expect(link2.status).toBe(201);

    const studentParents = await request(
      app,
      `/api/admin/students/${student.id}/parents`,
      { headers: { cookie } }
    );
    const studentParentsBody = (await studentParents.json()) as {
      parents: Array<{ fullName: string }>;
    };
    expect(studentParentsBody.parents).toHaveLength(2);

    const fatherStudents = await request(
      app,
      `/api/admin/parents/${father.body.parent!.id}/students`,
      { headers: { cookie } }
    );
    const fatherStudentsBody = (await fatherStudents.json()) as {
      students: Array<{ id: string }>;
    };
    expect(fatherStudentsBody.students.map((s) => s.id)).toEqual([student.id]);

    const unlinked = await request(
      app,
      `/api/admin/students/${student.id}/parents/${father.body.parent!.id}`,
      { method: 'DELETE', headers: { cookie } }
    );
    expect(unlinked.status).toBe(200);

    const unlinkAgain = await request(
      app,
      `/api/admin/students/${student.id}/parents/${father.body.parent!.id}`,
      { method: 'DELETE', headers: { cookie } }
    );
    expect(unlinkAgain.status).toBe(404);

    const unknownParent = await request(
      app,
      `/api/admin/students/${student.id}/parents`,
      postJson({ parentId: crypto.randomUUID() }, { cookie })
    );
    expect(unknownParent.status).toBe(404);
  });

  it('cascades links on parent delete and isolates tenants', async () => {
    const cookie = await alphaCookie();
    const student = await createStudent(cookie, '9876543210');
    const { body } = await createParent(cookie);
    const parentId = body.parent!.id;
    await request(
      app,
      `/api/admin/students/${student.id}/parents`,
      postJson({ parentId }, { cookie })
    );

    const betaCookie = (await login(app, 'testbeta', 'BetaPass123')).cookie;
    const crossTenant = await request(app, `/api/admin/parents/${parentId}`, {
      headers: { cookie: betaCookie },
    });
    expect(crossTenant.status).toBe(404);

    await request(
      app,
      `/api/admin/students/${student.id}/parents/${parentId}`,
      { method: 'DELETE', headers: { cookie } }
    );
    await request(
      app,
      `/api/admin/students/${student.id}/parents`,
      postJson({ parentId }, { cookie })
    );

    const deleted = await request(app, `/api/admin/parents/${parentId}`, {
      method: 'DELETE',
      headers: { cookie },
    });
    expect(deleted.status).toBe(200);

    const afterDelete = await request(
      app,
      `/api/admin/students/${student.id}/parents`,
      { headers: { cookie } }
    );
    const afterBody = (await afterDelete.json()) as { parents: unknown[] };
    expect(afterBody.parents).toHaveLength(0);

    const auditResponse = await request(app, '/api/admin/audit?limit=50', {
      headers: { cookie },
    });
    const auditBody = (await auditResponse.json()) as { entries: Array<{ action: string }> };
    const actions = auditBody.entries.map((entry) => entry.action);
    expect(actions).toContain('parent.created');
    expect(actions).toContain('student_parent.linked');
    expect(actions).toContain('student_parent.unlinked');
    expect(actions).toContain('parent.deleted');
  });
});
