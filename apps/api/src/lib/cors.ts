import type { MiddlewareHandler } from 'hono';
import { AppError } from './errors';

let warnedAboutBareWildcard = false;

/**
 * Shared pattern compiler (corsMiddleware + originGuard dono ke liye).
 *
 * Bare `*` origin FILTER OUT karte hain: `Access-Control-Allow-Credentials:
 * true` ke saath wildcard unsafe hai (koi bhi site credentialed request bhej
 * sakti hai). `https://*.example.com` jaisi subdomain wildcards rehne do —
 * sirf bare `*` (trimmed) reject hota hai, ek baar console.warn ke saath.
 */
function compileOriginPatterns(allowedOrigins: string): RegExp[] {
  const origins = allowedOrigins
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);

  if (origins.includes('*') && !warnedAboutBareWildcard) {
    warnedAboutBareWildcard = true;
    console.warn(
      '[cors] Bare wildcard "*" in ALLOWED_ORIGINS ignored: wildcard origin with credentials is unsafe.'
    );
  }

  return origins.filter((origin) => origin !== '*').map(originToRegExp);
}

/**
 * Reflect only explicitly allowed browser origins. Wildcards such as
 * https://*.school.example.com are supported for tenant subdomains.
 */
export function corsMiddleware(allowedOrigins: string): MiddlewareHandler {
  const patterns = compileOriginPatterns(allowedOrigins);

  return async (c, next) => {
    const origin = c.req.header('origin');
    // Fail-closed: when ALLOWED_ORIGINS is unset/empty, browser origins are
    // NOT reflected. Non-browser clients (no Origin header) still work.
    const isAllowed = !origin || patterns.some((pattern) => pattern.test(origin));

    if (origin && isAllowed) {
      c.header('Access-Control-Allow-Origin', origin);
      c.header('Vary', 'Origin');
      c.header('Access-Control-Allow-Credentials', 'true');
      c.header(
        'Access-Control-Allow-Headers',
        'Content-Type, Authorization, X-Platform-Admin-Token'
      );
      c.header('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, DELETE, OPTIONS');
      c.header('Access-Control-Max-Age', '86400');
    }

    if (c.req.method === 'OPTIONS') {
      return c.body(null, isAllowed ? 204 : 403);
    }

    await next();
  };
}

function originToRegExp(origin: string): RegExp {
  const escaped = origin
    .replace(/[.+?^${}()|[\]\\]/g, '\\$&')
    .replace(/\*/g, '.*');
  return new RegExp(`^${escaped}$`, 'i');
}

const STATE_CHANGING_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

/**
 * CSRF guard: cookie-based session `SameSite=None` ke saath chalti hai, isliye
 * state badalne wale har request par Origin verify karte hain. Browser ke bahar
 * se aane wali requests (curl, CI smoke tests) me Origin header nahi hota, unhe
 * allow karte hain — kyunki unke paas victim ka cookie bhi nahi hota.
 */
export function originGuard(allowedOrigins: string): MiddlewareHandler {
  const patterns = compileOriginPatterns(allowedOrigins);

  return async (c, next) => {
    const origin = c.req.header('origin');
    const method = c.req.method.toUpperCase();

    if (
      origin &&
      STATE_CHANGING_METHODS.has(method) &&
      !patterns.some((pattern) => pattern.test(origin))
    ) {
      throw new AppError(
        403,
        'ORIGIN_NOT_ALLOWED',
        'यह ओरिजिन इस API के लिए अनुमत नहीं है।'
      );
    }

    await next();
  };
}
