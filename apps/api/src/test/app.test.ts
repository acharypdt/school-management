import { beforeEach, describe, expect, it } from 'vitest';
import {
  getInitialLeads,
  getInitialSchools,
  hashPin,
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

async function login(
  app: ReturnType<typeof appFor>,
  subdomain: string,
  pin: string
): Promise<{ response: Response; cookie: string }> {
  const response = await request(app, 
    '/api/auth/login',
    postJson({ subdomain, pin })
  );
  const setCookie = response.headers.get('set-cookie') ?? '';
  return { response, cookie: setCookie.split(';')[0] };
}

async function seededRepository(): Promise<FakeRepository> {
  const repo = new FakeRepository();
  const schools = getInitialSchools();
  for (const [index, school] of schools.entries()) {
    repo.schools.push(
      makeSchoolRecord(school, `school-${index + 1}`, await hashPin(school.adminPin))
    );
  }
  for (const lead of getInitialLeads(new Date('2026-12-03T10:00:00.000Z'))) {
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
        schoolSubdomain: 'vidyamandir',
        studentName: 'आरव शर्मा',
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
    expect(created.lead.referenceNumber).toMatch(/^PM-VIDY-\d{6}-\d{4}$/);
    expect(created.lead.schoolSubdomain).toBe('vidyamandir');
    expect(created.lead.status).toBe('NEW');

    const lookup = await request(app, 
      '/api/reference-lookup',
      postJson({
        schoolSubdomain: 'vidyamandir',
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
        schoolSubdomain: 'vidyamandir',
        referenceNumber: created.lead.referenceNumber,
        phone: '9999999999',
      })
    );
    expect(wrongPhone.status).toBe(404);
  });

  it('does not allow reference lookup to cross tenants', async () => {
    const sunriseLead = repo.leads.find((lead) => lead.schoolSubdomain === 'sunrise')!;
    const response = await request(app, 
      '/api/reference-lookup',
      postJson({
        schoolSubdomain: 'vidyamandir',
        referenceNumber: sunriseLead.referenceNumber,
        phone: sunriseLead.phone,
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
    const wrong = await login(app, 'vidyamandir', '0000');
    expect(wrong.response.status).toBe(401);

    const valid = await login(app, 'vidyamandir', '1234');
    expect(valid.response.status).toBe(200);
    expect(valid.cookie).toContain('pm_session=');
    const body = (await valid.response.json()) as { school: PublicSchool };
    expect(body.school.subdomain).toBe('vidyamandir');
    expect(body.school).not.toHaveProperty('adminPin');
  });

  it('locks the school account after repeated wrong PINs', async () => {
    for (let attempt = 0; attempt < 5; attempt += 1) {
      const wrong = await login(app, 'vidyamandir', '0000');
      expect([401, 429]).toContain(wrong.response.status);
    }

    const locked = await login(app, 'vidyamandir', '1234');
    expect(locked.response.status).toBe(429);
    expect(locked.response.headers.get('retry-after')).toBeTruthy();
    const body = (await locked.response.json()) as { error: { code: string } };
    expect(body.error.code).toBe('LOGIN_LOCKED');
  });

  it('resets the failure counter after a successful login', async () => {
    await login(app, 'vidyamandir', '0000');
    await login(app, 'vidyamandir', '0000');

    const ok = await login(app, 'vidyamandir', '1234');
    expect(ok.response.status).toBe(200);

    const record = await repo.getSchool('vidyamandir');
    expect(record?.failedLoginAttempts).toBe(0);
    expect(record?.lockedUntil).toBeNull();
  });

  it('returns only the logged-in school leads', async () => {
    const { cookie } = await login(app, 'vidyamandir', '1234');
    const response = await request(app, '/api/admin/leads', {
      headers: { cookie },
    });
    expect(response.status).toBe(200);
    const payload = (await response.json()) as {
      leads: Array<{ schoolSubdomain: string }>;
      totalCount: number;
    };
    expect(payload.leads.length).toBeGreaterThan(0);
    expect(payload.leads.every((lead) => lead.schoolSubdomain === 'vidyamandir')).toBe(true);
    expect(payload.totalCount).toBe(5);
  });

  it('blocks cross-tenant lead updates', async () => {
    const { cookie } = await login(app, 'vidyamandir', '1234');
    const sunriseLead = repo.leads.find((lead) => lead.schoolSubdomain === 'sunrise')!;

    const response = await request(app, 
      `/api/admin/leads/${sunriseLead.id}`,
      patchJson({ status: 'CONTACTED', notes: 'unauthorized' }, { cookie })
    );
    expect(response.status).toBe(404);
    expect(repo.leads.find((lead) => lead.id === sunriseLead.id)?.status).toBe(
      sunriseLead.status
    );
  });

  it('updates a lead status and note', async () => {
    const { cookie } = await login(app, 'vidyamandir', '1234');
    const lead = repo.leads.find((item) => item.schoolSubdomain === 'vidyamandir')!;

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

  it('exports tenant-scoped CSV', async () => {
    const { cookie } = await login(app, 'vidyamandir', '1234');
    const response = await request(app, '/api/admin/leads/export.csv?lang=hi', {
      headers: { cookie },
    });
    expect(response.status).toBe(200);
    expect(response.headers.get('content-type')).toContain('text/csv');
    const bytes = new Uint8Array(await response.arrayBuffer());
    expect([...bytes.slice(0, 3)]).toEqual([0xef, 0xbb, 0xbf]);
    const csv = new TextDecoder().decode(bytes);
    expect(csv).toContain('रेफरेंस नंबर');
    expect(csv).toContain('vidyamandir');
  });

  it('updates settings only for the session school', async () => {
    const { cookie } = await login(app, 'vidyamandir', '1234');
    const payload = {
      displayNameHi: 'विद्या मंदिर सीनियर सेकेंडरी स्कूल',
      displayNameEn: 'Vidya Mandir Senior Secondary School',
      cityHi: 'जयपुर, राजस्थान',
      whatsappNumber: '919829011223',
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

    const own = await request(app, '/api/schools/vidyamandir', patchJson(payload, { cookie }));
    expect(own.status).toBe(200);

    const cross = await request(app, '/api/schools/sunrise', patchJson(payload, { cookie }));
    expect(cross.status).toBe(403);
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
    subdomain: 'nalanda',
    displayNameHi: 'नालंदा पब्लिक स्कूल',
    displayNameEn: 'Nalanda Public School',
    cityHi: 'पटना, बिहार',
    cityEn: 'Patna, Bihar',
    whatsappNumber: '919123456789',
    adminPin: '432100',
    adminEmail: '',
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
    expect(body.school.subdomain).toBe('nalanda');
    expect(body.school).not.toHaveProperty('adminPin');

    const auth = await login(app, 'nalanda', '432100');
    expect(auth.response.status).toBe(200);
  });

  it('rejects duplicate subdomains', async () => {
    const response = await request(app, 
      '/api/schools',
      postJson(
        { ...newSchool, subdomain: 'vidyamandir' },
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

  it('rate limits repeated login attempts', async () => {
    const limitedEnv: Env = { ...env, RATE_LIMIT_MAX: '2' };
    const app = createApp(limitedEnv, repo);
    const attempt = () =>
      app.request(
        '/api/auth/login',
        postJson({ subdomain: 'vidyamandir', pin: '0000' }),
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
      postJson({ subdomain: 'vidyamandir', pin: '1234' }),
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
      postJson({ subdomain: 'vidyamandir', pin: '1234' }),
      bindingEnv
    );
    expect(login.status).toBe(200);
  });
});
