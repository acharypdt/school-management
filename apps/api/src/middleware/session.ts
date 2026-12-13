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

export const requireSession: MiddlewareHandler<AppEnv> = async (c, next) => {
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

  c.set('session', session);
  await next();
};

export function setSessionCookie(
  c: Parameters<typeof setCookie>[0],
  token: string,
  env: Env
): void {
  const isHttps = new URL(c.req.url).protocol === 'https:';
  const domain = env.SESSION_COOKIE_DOMAIN?.trim();
  setCookie(c, SESSION_COOKIE, token, {
    httpOnly: true,
    // SESSION_COOKIE_DOMAIN set hai to cookie cross-site (SameSite=None) jati
    // hai — browsers use plain HTTP par reject karte hain, isliye hamesha
    // Secure rakho, chahe request URL abhi http: dikhe (dev proxy wagera).
    secure: isHttps || Boolean(domain),
    sameSite: domain ? 'None' : 'Lax',
    domain: domain || undefined,
    path: '/',
    maxAge: SESSION_TTL_SECONDS,
  });
}

export function deleteSessionCookie(c: Parameters<typeof deleteCookie>[0], env?: Env): void {
  const domain = env?.SESSION_COOKIE_DOMAIN?.trim();
  deleteCookie(c, SESSION_COOKIE, {
    path: '/',
    domain: domain || undefined,
  });
}
