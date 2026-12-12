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
    // Cloudflare Workers cap PBKDF2 at 100k iterations — new hashes must stay
    // within that limit or hashPin throws NotSupportedError in production.
    expect(hash).toMatch(/^pbkdf2_sha256\$100000\$/);
    expect(await verifyPin('test-pin-1234', hash)).toBe(true);
    expect(await verifyPin('wrong-pin-9', hash)).toBe(false);
  });

  it('uses a random salt for equal PINs', async () => {
    expect(await hashPin('test-pin-1234')).not.toBe(await hashPin('test-pin-1234'));
  });

  it('still verifies legacy 150k hashes created before the Workers cap', async () => {
    // A 150k hash cannot be created on Workers today, but verifyPin reads the
    // iteration count from the stored hash, so rows hashed elsewhere (Node
    // seed/migration) keep working.
    const legacy = await (async () => {
      const salt = new Uint8Array(16);
      crypto.getRandomValues(salt);
      const key = await crypto.subtle.importKey('raw', new TextEncoder().encode('legacy-pin'), 'PBKDF2', false, [
        'deriveBits',
      ]);
      const bits = await crypto.subtle.deriveBits(
        { name: 'PBKDF2', salt, iterations: 150000, hash: 'SHA-256' },
        key,
        256
      );
      const b64 = (bytes: Uint8Array) => {
        let bin = '';
        for (const b of bytes) bin += String.fromCharCode(b);
        return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
      };
      return `pbkdf2_sha256$150000$${b64(salt)}$${b64(new Uint8Array(bits))}`;
    })();
    expect(await verifyPin('legacy-pin', legacy)).toBe(true);
    expect(await verifyPin('wrong-pin', legacy)).toBe(false);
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
