import { describe, expect, it } from 'vitest';
import {
  constantTimeEqual,
  createSessionToken,
  hashPin,
  verifyPassword,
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

  it('rejects absurd iteration counts without deriving (DoS cap)', async () => {
    // Fake stored hash jisme 10_000_000 iterations likha hai — cap ke bina
    // verifyPassword deriveBits chalata aur seconds hang karta.
    const fake =
      'pbkdf2_sha256$10000000$AAAAAAAAAAAAAAAAAAAAAA$AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA';
    const started = Date.now();
    expect(await verifyPassword('any-pin-123', fake)).toBe(false);
    expect(await verifyPin('any-pin-123', fake)).toBe(false);
    expect(Date.now() - started).toBeLessThan(1000);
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
    expect(session?.jti).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i);
  });

  it('keeps a caller-supplied jti so logout can revoke exactly that session', async () => {
    const token = await createSessionToken(
      { sub: 'school_1', subdomain: 'testalpha', role: 'school_admin', jti: 'session-abc-123' },
      secret,
      3600
    );
    expect((await verifySessionToken(token, secret))?.jti).toBe('session-abc-123');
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

  it('rejects a correctly-signed token with a wrong alg/typ header', async () => {
    // Sirf header badalna signature mismatch se hi null hota — meaningful
    // test ke liye galat header ke saath sahi secret se manually sign karo.
    // Phir bhi verifySessionToken ko alg/typ enforce karke null dena chahiye.
    const b64 = (bytes: Uint8Array) => {
      let bin = '';
      for (const b of bytes) bin += String.fromCharCode(b);
      return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
    };
    const encoder = new TextEncoder();
    const signManually = async (
      headerObj: Record<string, string>,
      payloadOverride: Record<string, unknown> = {}
    ) => {
      const header = b64(encoder.encode(JSON.stringify(headerObj)));
      const now = Math.floor(Date.now() / 1000);
      const body = b64(
        encoder.encode(
          JSON.stringify({
            sub: 'school_1',
            subdomain: 'testalpha',
            role: 'school_admin',
            jti: 'manual-session-1',
            iat: now,
            exp: now + 3600,
            ...payloadOverride,
          })
        )
      );
      const key = await crypto.subtle.importKey(
        'raw',
        encoder.encode(secret),
        { name: 'HMAC', hash: 'SHA-256' },
        false,
        ['sign']
      );
      const signature = await crypto.subtle.sign(
        'HMAC',
        key,
        encoder.encode(`${header}.${body}`)
      );
      return `${header}.${body}.${b64(new Uint8Array(signature))}`;
    };

    expect(
      await verifySessionToken(
        await signManually({ alg: 'none', typ: 'JWT' }),
        secret
      )
    ).toBeNull();
    expect(
      await verifySessionToken(
        await signManually({ alg: 'HS256', typ: 'not-jwt' }),
        secret
      )
    ).toBeNull();
    // Control: sahi header + sahi secret wala manually-signed token verify hota hai.
    expect(
      await verifySessionToken(
        await signManually({ alg: 'HS256', typ: 'JWT' }),
        secret
      )
    ).toMatchObject({ sub: 'school_1', subdomain: 'testalpha' });

    // jti ke bina token accept nahi hota — warna server-side revocation bypass
    // ho jati (purane deploy se bachi cookies ko dobara login karna padega).
    expect(
      await verifySessionToken(
        await signManually({ alg: 'HS256', typ: 'JWT' }, { jti: undefined }),
        secret
      )
    ).toBeNull();
  });

  it('compares signatures in constant time', () => {
    expect(constantTimeEqual(new Uint8Array([1, 2, 3]), new Uint8Array([1, 2, 3]))).toBe(true);
    expect(constantTimeEqual(new Uint8Array([1, 2, 3]), new Uint8Array([1, 2, 4]))).toBe(false);
    expect(constantTimeEqual(new Uint8Array([1]), new Uint8Array([1, 2]))).toBe(false);
  });
});
