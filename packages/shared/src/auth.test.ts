import { describe, expect, it } from 'vitest';
import {
  constantTimeEqual,
  createSessionToken,
  hashPin,
  verifyPin,
  verifySessionToken,
} from './auth';

describe('PIN hashing', () => {
  it('hashes and verifies a PIN, rejects a wrong one', async () => {
    const hash = await hashPin('test-pin-1234');
    expect(hash).toMatch(/^pbkdf2_sha256\$150000\$/);
    expect(await verifyPin('test-pin-1234', hash)).toBe(true);
    expect(await verifyPin('wrong-pin-9', hash)).toBe(false);
  });

  it('uses a random salt for equal PINs', async () => {
    expect(await hashPin('test-pin-1234')).not.toBe(await hashPin('test-pin-1234'));
  });
});

describe('session tokens', () => {
  const secret = 'a-very-long-and-random-session-secret-value';

  it('signs and verifies a token', async () => {
    const now = Math.floor(Date.now() / 1000);
    const token = await createSessionToken(
      { sub: 'school_1', subdomain: 'testalpha', role: 'school_admin' },
      secret,
      3600,
      now
    );
    const session = await verifySessionToken(token, secret);
    expect(session).toMatchObject({
      sub: 'school_1',
      subdomain: 'testalpha',
      role: 'school_admin',
      exp: now + 3600,
    });
  });

  it('rejects tampered and expired tokens', async () => {
    const token = await createSessionToken(
      { sub: 'school_1', subdomain: 'testalpha', role: 'school_admin' },
      secret,
      -10
    );
    expect(await verifySessionToken(token, secret)).toBeNull();
    expect(
      await verifySessionToken(`${token.slice(0, -2)}xx`, secret)
    ).toBeNull();
    expect(await verifySessionToken('not-a-jwt', secret)).toBeNull();
  });

  it('compares signatures in constant time', () => {
    expect(constantTimeEqual(new Uint8Array([1, 2, 3]), new Uint8Array([1, 2, 3]))).toBe(true);
    expect(constantTimeEqual(new Uint8Array([1, 2, 3]), new Uint8Array([1, 2, 4]))).toBe(false);
    expect(constantTimeEqual(new Uint8Array([1]), new Uint8Array([1, 2]))).toBe(false);
  });
});
