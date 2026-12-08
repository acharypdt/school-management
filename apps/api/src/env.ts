import type { RateLimitBinding } from './lib/rate-limit';

export interface Env {
  DATABASE_URL: string;
  SESSION_SECRET: string;
  PLATFORM_SETUP_TOKEN: string;
  SESSION_COOKIE_DOMAIN?: string;
  RATE_LIMIT_WINDOW_MS?: string;
  RATE_LIMIT_MAX?: string;
  MAX_LOGIN_ATTEMPTS?: string;
  LOGIN_LOCK_MINUTES?: string;
  /** "false" karne par public self-service signup band ho jayega. */
  ALLOW_PUBLIC_SIGNUP?: string;
  /** Set hone par signup ke liye yahi invite code dena padega. */
  SIGNUP_INVITE_CODE?: string;
  ALLOWED_ORIGINS?: string;
  /** Cloudflare Rate Limiting binding (optional); na ho to in-memory limiter chalta hai. */
  RATE_LIMITER?: RateLimitBinding;
}

export function validateEnv(env: Env): string[] {
  const problems: string[] = [];
  if (!env.DATABASE_URL) problems.push('DATABASE_URL is missing');
  if (!env.SESSION_SECRET || env.SESSION_SECRET.length < 32) {
    problems.push('SESSION_SECRET must be at least 32 characters');
  }
  if (!env.PLATFORM_SETUP_TOKEN || env.PLATFORM_SETUP_TOKEN.length < 16) {
    problems.push('PLATFORM_SETUP_TOKEN must be at least 16 characters');
  }
  return problems;
}
