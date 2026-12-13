/**
 * Web Crypto based auth helpers shared by the Hono Worker and seeding scripts.
 * Works unchanged in Cloudflare Workers and modern Node.js runtimes.
 */

// Cloudflare Workers' WebCrypto caps PBKDF2 at 100_000 iterations
// (throws NotSupportedError above that). 100k is the strongest portable
// setting and still far beyond brute-force practicality for a 6+ char PIN.
const PBKDF2_ITERATIONS = 100_000;
// Stored hash me iterations attacker-controlled ho sakta hai (e.g. tampered
// DB row / crafted hash string) — bina upper bound ke verifyPin hang/DoS
// (bahut zyada iterations) kar sakta hai. Cap 150k legacy hashes se upar
// rakha hai taaki purane hashes abhi bhi verify hon, lekin absurd counts
// turant reject ho jayein (deriveBits kabhi run na ho).
const MAX_VERIFY_ITERATIONS = 600_000;
const encoder = new TextEncoder();

export interface SessionPayload {
  sub: string;
  subdomain: string;
  role: 'school_admin';
  /**
   * Session ka unique id (JWT `jti`). Server-side sessions table me yahi
   * primary key hai — logout/password-change par row revoke ho jati hai,
   * isliye chori hui cookie revoke ke baad kaam nahi karti.
   */
  jti: string;
  iat: number;
  exp: number;
}

function toBase64Url(bytes: Uint8Array): string {
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function fromBase64Url(value: string): Uint8Array<ArrayBuffer> {
  const padded = value.replace(/-/g, '+').replace(/_/g, '/');
  const binary = atob(padded + '='.repeat((4 - (padded.length % 4)) % 4));
  const bytes = new Uint8Array(new ArrayBuffer(binary.length));
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

export function constantTimeEqual(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) diff |= a[i] ^ b[i];
  return diff === 0;
}

export async function hashPin(pin: string): Promise<string> {
  const salt = new Uint8Array(new ArrayBuffer(16));
  crypto.getRandomValues(salt);
  const key = await crypto.subtle.importKey(
    'raw',
    encoder.encode(pin),
    'PBKDF2',
    false,
    ['deriveBits']
  );
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', salt, iterations: PBKDF2_ITERATIONS, hash: 'SHA-256' },
    key,
    256
  );
  return `pbkdf2_sha256$${PBKDF2_ITERATIONS}$${toBase64Url(salt)}$${toBase64Url(
    new Uint8Array(bits)
  )}`;
}

/** Password hashing = PIN hashing (same PBKDF2), naam email+password flow ke liye clear hai. */
export const hashPassword = hashPin;
export const verifyPassword = (password: string, storedHash: string): Promise<boolean> =>
  verifyPin(password, storedHash);

/** Forgot-password token: 32 random bytes (base64url). Sirf iska SHA-256 hash DB me jata hai. */
export function generateResetToken(): string {
  const bytes = new Uint8Array(new ArrayBuffer(32));
  crypto.getRandomValues(bytes);
  return toBase64Url(bytes);
}

export async function hashResetToken(token: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', encoder.encode(token));
  return toBase64Url(new Uint8Array(digest));
}

export async function verifyPin(pin: string, storedHash: string): Promise<boolean> {
  const [algorithm, iterationsRaw, saltRaw, hashRaw] = storedHash.split('$');
  if (algorithm !== 'pbkdf2_sha256' || !iterationsRaw || !saltRaw || !hashRaw) {
    return false;
  }
  const iterations = Number(iterationsRaw);
  if (
    !Number.isSafeInteger(iterations) ||
    iterations < 10_000 ||
    iterations > MAX_VERIFY_ITERATIONS
  ) {
    return false;
  }

  try {
    const key = await crypto.subtle.importKey(
      'raw',
      encoder.encode(pin),
      'PBKDF2',
      false,
      ['deriveBits']
    );
    const bits = await crypto.subtle.deriveBits(
      {
        name: 'PBKDF2',
        salt: fromBase64Url(saltRaw),
        iterations,
        hash: 'SHA-256',
      },
      key,
      256
    );
    return constantTimeEqual(new Uint8Array(bits), fromBase64Url(hashRaw));
  } catch {
    return false;
  }
}

async function hmacKey(secret: string): Promise<CryptoKey> {
  return crypto.subtle.importKey(
    'raw',
    encoder.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign', 'verify']
  );
}

export async function createSessionToken(
  payload: Omit<SessionPayload, 'iat' | 'exp' | 'jti'> & { jti?: string },
  secret: string,
  ttlSeconds = 8 * 60 * 60,
  nowSeconds = Math.floor(Date.now() / 1000)
): Promise<string> {
  const header = toBase64Url(encoder.encode(JSON.stringify({ alg: 'HS256', typ: 'JWT' })));
  const fullPayload: SessionPayload = {
    ...payload,
    // Caller apna jti de sakta hai (login usse pehle sessions row insert karta
    // hai); warna yahi generate hota hai.
    jti: payload.jti ?? crypto.randomUUID(),
    iat: nowSeconds,
    exp: nowSeconds + ttlSeconds,
  };
  const body = toBase64Url(encoder.encode(JSON.stringify(fullPayload)));
  const signature = await crypto.subtle.sign(
    'HMAC',
    await hmacKey(secret),
    encoder.encode(`${header}.${body}`)
  );
  return `${header}.${body}.${toBase64Url(new Uint8Array(signature))}`;
}

export async function verifySessionToken(
  token: string,
  secret: string
): Promise<SessionPayload | null> {
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  const [header, body, signature] = parts;

  try {
    // Defense-in-depth: header parse karke alg/typ enforce karo. Hamare
    // tokens hamesha HS256/JWT bhejate hain (createSessionToken) — `none` ya
    // koi aur alg ke saath sahi secret se sign kiya token bhi reject hoga.
    // Header decode/parse fail ho to catch null return karega.
    const parsedHeader = JSON.parse(
      new TextDecoder().decode(fromBase64Url(header))
    ) as unknown;
    if (
      !parsedHeader ||
      typeof parsedHeader !== 'object' ||
      (parsedHeader as Partial<{ alg: unknown; typ: unknown }>).alg !== 'HS256' ||
      (parsedHeader as Partial<{ alg: unknown; typ: unknown }>).typ !== 'JWT'
    ) {
      return null;
    }

    const valid = await crypto.subtle.verify(
      'HMAC',
      await hmacKey(secret),
      fromBase64Url(signature),
      encoder.encode(`${header}.${body}`)
    );
    if (!valid) return null;

    const payload = JSON.parse(new TextDecoder().decode(fromBase64Url(body))) as unknown;
    if (!payload || typeof payload !== 'object') return null;
    const candidate = payload as Partial<SessionPayload>;
    if (
      candidate.role !== 'school_admin' ||
      typeof candidate.sub !== 'string' ||
      typeof candidate.subdomain !== 'string' ||
      typeof candidate.jti !== 'string' ||
      candidate.jti.length === 0 ||
      typeof candidate.exp !== 'number' ||
      candidate.exp <= Math.floor(Date.now() / 1000)
    ) {
      return null;
    }
    return candidate as SessionPayload;
  } catch {
    return null;
  }
}
