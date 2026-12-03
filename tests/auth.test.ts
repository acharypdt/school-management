import test from 'node:test';
import assert from 'node:assert/strict';
import { hashPassword, verifyPassword, timingSafeEqual } from '../lib/auth/password';
import {
  buildSessionCookie,
  createSessionToken,
  verifySessionToken,
  SESSION_COOKIE,
} from '../lib/auth/session';

process.env.AUTH_SECRET ??= 'test-secret-that-is-long-enough-for-hmac';

test('a password verifies against its own hash', async () => {
  const hash = await hashPassword('correct horse battery staple');
  assert.match(hash, /^pbkdf2\$210000\$[\w-]+\$[\w-]+$/);
  assert.equal(await verifyPassword('correct horse battery staple', hash), true);
});

test('a wrong password does not verify', async () => {
  const hash = await hashPassword('correct horse battery staple');
  assert.equal(await verifyPassword('correct horse battery stapl', hash), false);
  assert.equal(await verifyPassword('', hash), false);
});

test('the same password produces a different hash every time (unique salt)', async () => {
  const a = await hashPassword('same-password-123');
  const b = await hashPassword('same-password-123');
  assert.notEqual(a, b);
  assert.equal(await verifyPassword('same-password-123', a), true);
  assert.equal(await verifyPassword('same-password-123', b), true);
});

test('short passwords are rejected outright', async () => {
  await assert.rejects(() => hashPassword('short'), /at least 8 characters/);
});

test('a malformed stored hash fails closed instead of throwing', async () => {
  assert.equal(await verifyPassword('anything', 'not-a-hash'), false);
  assert.equal(await verifyPassword('anything', 'pbkdf2$0$$'), false);
  assert.equal(await verifyPassword('anything', ''), false);
});

test('timingSafeEqual compares without short-circuiting on content', () => {
  assert.equal(timingSafeEqual(new Uint8Array([1, 2, 3]), new Uint8Array([1, 2, 3])), true);
  assert.equal(timingSafeEqual(new Uint8Array([1, 2, 3]), new Uint8Array([1, 2, 4])), false);
  assert.equal(timingSafeEqual(new Uint8Array([1, 2]), new Uint8Array([1, 2, 3])), false);
});

test('a session token round-trips', async () => {
  const token = await createSessionToken({ sub: 'user-1', tid: 'tenant-1', role: 'OWNER' });
  const payload = await verifySessionToken(token);
  assert.ok(payload);
  assert.equal(payload.sub, 'user-1');
  assert.equal(payload.tid, 'tenant-1');
  assert.equal(payload.role, 'OWNER');
});

test('tampering with the payload invalidates the token', async () => {
  const token = await createSessionToken({ sub: 'user-1', tid: 'tenant-1', role: 'OWNER' });
  const [body, signature] = token.split('.');

  // swap the tenant id inside the payload, keep the old signature
  const decoded = JSON.parse(atob(body.replace(/-/g, '+').replace(/_/g, '/')));
  decoded.tid = 'tenant-2';
  const forgedBody = btoa(JSON.stringify(decoded))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');

  assert.equal(await verifySessionToken(`${forgedBody}.${signature}`), null);
});

test('an expired token is rejected', async () => {
  const token = await createSessionToken(
    { sub: 'user-1', tid: 'tenant-1', role: 'OWNER' },
    -60
  );
  assert.equal(await verifySessionToken(token), null);
});

test('a missing or malformed token is rejected', async () => {
  assert.equal(await verifySessionToken(undefined), null);
  assert.equal(await verifySessionToken(''), null);
  assert.equal(await verifySessionToken('nodot'), null);
  assert.equal(await verifySessionToken('a.b.c'), null);
});

test('the session cookie is HttpOnly and SameSite=Lax', () => {
  const cookie = buildSessionCookie('token-value');
  assert.ok(cookie.startsWith(`${SESSION_COOKIE}=token-value`));
  assert.ok(cookie.includes('HttpOnly'));
  assert.ok(cookie.includes('SameSite=Lax'));
  assert.ok(cookie.includes('Path=/'));
});
