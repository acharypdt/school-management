import type { MiddlewareHandler } from 'hono';
import { getCookie, setCookie, deleteCookie } from 'hono/cookie';
import { verifySessionToken, type SessionPayload } from '@pragya/shared';
import type { Env } from '../env';
import { AppError } from '../lib/errors';

export const SESSION_COOKIE = 'pm_session';
export const SESSION_TTL_SECONDS = 8 * 60 * 60;

export type AppEnv = {
  Bindings: Env;
  Variables: {
    session: SessionPayload;
  };
};

/**
 * Middleware ko sirf itna chahiye — repository ka poora interface nahi, taaki
 * session layer DB implementation se decoupled rahe (aur tests me easy fake).
 */
export interface SessionStore {
  findSession(id: string): Promise<{
    schoolSubdomain: string;
    expiresAt: string;
    revokedAt: string | null;
  } | null>;
}

/**
 * Signed token ke saath server-side session row bhi validate karo. Token
 * akela kaafi nahi hai: logout/password-change row revoke karte hain, isliye
 * chori hui cookie revoke ke baad 401 hi degi.
 */
export function createRequireSession(store: SessionStore): MiddlewareHandler<AppEnv> {
  return async (c, next) => {
    const token = getCookie(c, SESSION_COOKIE);
    if (!token) {
      throw new AppError(401, 'UNAUTHENTICATED', 'कृपया पहले एडमिन लॉगिन करें।');
    }

    const session = await verifySessionToken(token, c.env.SESSION_SECRET);
    if (!session) {
      deleteSessionCookie(c, c.env);
      throw new AppError(
        401,
        'SESSION_EXPIRED',
        'आपका सेशन समाप्त हो गया है। कृपया पुनः लॉगिन करें।'
      );
    }

    const record = await store.findSession(session.jti);
    if (
      !record ||
      record.revokedAt !== null ||
      record.schoolSubdomain !== session.subdomain ||
      new Date(record.expiresAt).getTime() <= Date.now()
    ) {
      deleteSessionCookie(c, c.env);
      throw new AppError(
        401,
        'SESSION_REVOKED',
        'आपका सेशन समाप्त हो गया है। कृपया पुनः लॉगिन करें।'
      );
    }

    c.set('session', session);
    await next();
  };
}

export function setSessionCookie(
  c: Parameters<typeof setCookie>[0],
  token: string,
  env: Env
): void {
  const forwardedProto = c.req.header('x-forwarded-proto')?.split(',')[0]?.trim().toLowerCase();
  const isHttps = forwardedProto === 'https' || new URL(c.req.url).protocol === 'https:';
  const domain = env.SESSION_COOKIE_DOMAIN?.trim();
  setCookie(c, SESSION_COOKIE, token, {
    httpOnly: true,
    // SESSION_COOKIE_DOMAIN ya HTTPS proxy (iframe) par cookie cross-site
    // (SameSite=None; Secure) chahiye; plain HTTP localhost par Lax chalta hai.
    secure: isHttps || Boolean(domain),
    sameSite: isHttps || Boolean(domain) ? 'None' : 'Lax',
    domain: domain || undefined,
    path: '/',
    maxAge: SESSION_TTL_SECONDS,
  });
}

export function deleteSessionCookie(c: Parameters<typeof deleteCookie>[0], env?: Env): void {
  const domain = env?.SESSION_COOKIE_DOMAIN?.trim();
  // Set-cookie ke Secure/SameSite attributes mirror karo, warna kuch browsers
  // SameSite=None; Secure cookie ko is delete directive se clear nahi karte.
  const forwardedProto = c.req.header('x-forwarded-proto')?.split(',')[0]?.trim().toLowerCase();
  const isHttps = forwardedProto === 'https' || new URL(c.req.url).protocol === 'https:';
  deleteCookie(c, SESSION_COOKIE, {
    path: '/',
    domain: domain || undefined,
    secure: isHttps || Boolean(domain),
    sameSite: isHttps || Boolean(domain) ? 'None' : 'Lax',
  });
}
