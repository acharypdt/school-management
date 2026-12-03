import type { MiddlewareHandler } from 'hono';

/**
 * Reflect only explicitly allowed browser origins. Wildcards such as
 * https://*.pragyamitra.in are supported for tenant subdomains.
 */
export function corsMiddleware(allowedOrigins: string): MiddlewareHandler {
  const patterns = allowedOrigins
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean)
    .map(originToRegExp);

  return async (c, next) => {
    const origin = c.req.header('origin');
    const isAllowed =
      !origin || patterns.length === 0 || patterns.some((pattern) => pattern.test(origin));

    if (origin && isAllowed) {
      c.header('Access-Control-Allow-Origin', origin);
      c.header('Vary', 'Origin');
      c.header('Access-Control-Allow-Credentials', 'true');
      c.header(
        'Access-Control-Allow-Headers',
        'Content-Type, Authorization, X-Platform-Admin-Token'
      );
      c.header('Access-Control-Allow-Methods', 'GET, POST, PATCH, OPTIONS');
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
