#!/usr/bin/env node
/**
 * Post-deploy smoke tests: deployed API ke against read-only checks.
 * Ye script deploy ke baad chalta hai taaki koi bhi toota hua release pakda jaye.
 *
 * Usage:
 *   SMOKE_BASE_URL=https://api.school.nasven.com \
 *   SMOKE_ORIGIN=https://school.nasven.com \
 *   node scripts/smoke-test.mjs
 */

const baseUrl = (process.env.SMOKE_BASE_URL || 'https://api.school.nasven.com').replace(/\/+$/, '');
const origin = process.env.SMOKE_ORIGIN || 'https://school.nasven.com';

const results = [];
let failures = 0;

async function check(name, run) {
  try {
    const detail = await run();
    results.push({ ok: true, name, detail: detail || '' });
  } catch (error) {
    failures += 1;
    results.push({ ok: false, name, detail: error instanceof Error ? error.message : String(error) });
  }
}

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

async function json(path, init) {
  const response = await fetch(`${baseUrl}${path}`, init);
  const text = await response.text();
  let body = null;
  try {
    body = text ? JSON.parse(text) : null;
  } catch {
    body = { raw: text.slice(0, 200) };
  }
  return { response, body };
}

async function main() {
  console.log(`Smoke testing ${baseUrl} (origin: ${origin})\n`);

  await check('GET /health returns ok', async () => {
    const { response, body } = await json('/health');
    assert(response.status === 200, `expected 200, got ${response.status}`);
    assert(body?.ok === true, 'ok flag missing');
    return 'liveness ok';
  });

  await check('GET /api/health reports database up', async () => {
    const { response, body } = await json('/api/health');
    assert(response.status === 200, `expected 200, got ${response.status}`);
    assert(body?.database === 'up', `database state: ${body?.database}`);
    return 'readiness ok';
  });

  let firstSubdomain = null;

  await check('GET /api/schools returns tenants without secrets', async () => {
    const { response, body } = await json('/api/schools');
    assert(response.status === 200, `expected 200, got ${response.status}`);
    const schools = body?.schools;
    assert(Array.isArray(schools), 'schools array missing');
    // Production may legitimately have zero schools right after demo cleanup
    // before the first real school signs up — an empty list is not a failure.
    for (const school of schools) {
      assert(!('adminPin' in school), 'adminPin leaked in response');
      assert(!('adminPinHash' in school), 'adminPinHash leaked in response');
    }
    firstSubdomain = schools[0]?.subdomain ?? null;
    return `${schools.length} school(s)`;
  });

  await check('GET /api/schools/:subdomain returns a tenant', async () => {
    if (!firstSubdomain) return 'skipped: zero schools registered yet';
    const { response, body } = await json(`/api/schools/${firstSubdomain}`);
    assert(response.status === 200, `expected 200, got ${response.status}`);
    assert(body?.school?.subdomain === firstSubdomain, 'subdomain mismatch');
    return firstSubdomain;
  });

  await check('GET unknown subdomain returns 404', async () => {
    const { response, body } = await json('/api/schools/smoke-test-does-not-exist');
    assert(response.status === 404, `expected 404, got ${response.status}`);
    assert(body?.error?.code === 'SCHOOL_NOT_FOUND', `error code: ${body?.error?.code}`);
    return 'tenant isolation intact';
  });

  await check('OPTIONS preflight from allowed origin returns 204 with CORS headers', async () => {
    const response = await fetch(`${baseUrl}/api/inquiries`, {
      method: 'OPTIONS',
      headers: {
        Origin: origin,
        'Access-Control-Request-Method': 'POST',
        'Access-Control-Request-Headers': 'content-type',
      },
    });
    assert(response.status === 204, `expected 204, got ${response.status}`);
    assert(
      response.headers.get('access-control-allow-origin') === origin,
      'allow-origin header mismatch'
    );
    assert(
      response.headers.get('access-control-allow-credentials') === 'true',
      'allow-credentials missing'
    );
    return origin;
  });

  await check('OPTIONS preflight from unknown origin is rejected', async () => {
    const response = await fetch(`${baseUrl}/api/inquiries`, {
      method: 'OPTIONS',
      headers: { Origin: 'https://evil.example', 'Access-Control-Request-Method': 'POST' },
    });
    assert(response.status === 403, `expected 403, got ${response.status}`);
    return 'CORS allowlist works';
  });

  await check('POST /api/inquiries validates input', async () => {
    const { response, body } = await json('/api/inquiries', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ schoolSubdomain: 'x' }),
    });
    assert(response.status === 400, `expected 400, got ${response.status}`);
    assert(body?.error?.code === 'VALIDATION_ERROR', `error code: ${body?.error?.code}`);
    return 'validation works';
  });

  await check('POST /api/auth/login rejects unknown email without locking anyone', async () => {
    const { response, body } = await json('/api/auth/login', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ email: 'smoke-test-does-not-exist@example.com', password: 'WrongPass123' }),
    });
    assert(response.status === 401, `expected 401, got ${response.status}`);
    assert(body?.error?.code === 'INVALID_CREDENTIALS', `error code: ${body?.error?.code}`);
    return 'auth rejects unknown account';
  });

  await check('GET /api/admin/leads without session returns 401', async () => {
    const { response } = await json('/api/admin/leads');
    assert(response.status === 401, `expected 401, got ${response.status}`);
    return 'session guard works';
  });

  await check('POST /api/schools/signup validates input', async () => {
    const { response, body } = await json('/api/schools/signup', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ subdomain: 'x' }),
    });
    assert(response.status === 400, `expected 400, got ${response.status}`);
    assert(body?.error?.code === 'VALIDATION_ERROR', `error code: ${body?.error?.code}`);
    return 'self-service signup route live';
  });

  await check('POST /api/auth/change-password requires a session', async () => {
    const { response } = await json('/api/auth/change-password', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ currentPassword: 'WrongPass123', newPassword: 'NewPass12345' }),
    });
    assert(response.status === 401, `expected 401, got ${response.status}`);
    return 'password change guarded';
  });

  await check('POST /api/auth/forgot-password returns generic success for unknown email', async () => {
    const { response, body } = await json('/api/auth/forgot-password', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ email: 'smoke-test-does-not-exist@example.com' }),
    });
    assert(response.status === 200, `expected 200, got ${response.status}`);
    assert(body?.ok === true, 'ok flag missing');
    return 'forgot-password enumeration-safe';
  });

  await check('GET /api/admin/audit requires a session', async () => {
    const { response } = await json('/api/admin/audit');
    assert(response.status === 401, `expected 401, got ${response.status}`);
    return 'audit trail guarded';
  });

  await check('GET /api/unknown returns structured 404', async () => {
    const { response, body } = await json('/api/unknown-route');
    assert(response.status === 404, `expected 404, got ${response.status}`);
    assert(body?.error?.code === 'NOT_FOUND', `error code: ${body?.error?.code}`);
    return 'notFound handler works';
  });

  for (const result of results) {
    console.log(`${result.ok ? 'PASS' : 'FAIL'}  ${result.name}${result.detail ? ` — ${result.detail}` : ''}`);
  }

  console.log(`\n${results.length - failures}/${results.length} checks passed`);
  if (failures > 0) {
    console.error(`\n${failures} smoke test(s) failed`);
    process.exit(1);
  }
}

main().catch((error) => {
  console.error('Smoke test crashed:', error);
  process.exit(1);
});
