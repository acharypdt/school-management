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
  /** WhatsApp Cloud API (optional). Dono set hon tab hi message jaate hain. */
  WHATSAPP_TOKEN?: string;
  WHATSAPP_PHONE_NUMBER_ID?: string;
  WHATSAPP_GRAPH_VERSION?: string;
  /** Approved template ka naam; 24-hour window ke bahar zaroori. */
  WHATSAPP_TEMPLATE_NAME?: string;
  WHATSAPP_TEMPLATE_LANG?: string;
  ALLOWED_ORIGINS?: string;
  /** Cloudflare Rate Limiting binding (optional); na ho to in-memory limiter chalta hai. */
  RATE_LIMITER?: RateLimitBinding;
  /** Zoho CPaaS (optional): API key + from set hon tab hi forgot-password email jayega. */
  ZOHO_CPAAS_API_KEY?: string;
  ZOHO_FROM?: string;
  ZOHO_CPAAS_BASE?: string;
  /** Public web origin for reset links; defaults to school.nasven.com. */
  APP_ORIGIN?: string;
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

/**
 * Production me invalid config par fail-fast: Worker boot hi ruk jayega taaki
 * misconfigured deploy silently "database down" jaisi degraded state na de.
 * Dev/tests me `createApp` isse nahi bulata, sirf warn karta hai.
 */
export function assertEnv(env: Env): void {
  const problems = validateEnv(env);
  if (problems.length > 0) {
    throw new Error(`Invalid API environment: ${problems.join('; ')}`);
  }
}
