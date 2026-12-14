import { createApp } from '@pragya/api';
import type { Env } from '@pragya/api/env';
import { FakeRepository, makeSchoolRecord } from '@pragya/api/fake-repository';
import { getTestLeads, getTestSchools, hashPassword } from '@pragya/shared';

type HonoApp = ReturnType<typeof createApp>;

interface EmbeddedApiState {
  app: HonoApp;
  env: Env;
}

const DEFAULT_ALLOWED_ORIGINS = [
  'http://localhost:3000',
  'http://127.0.0.1:3000',
  'http://0.0.0.0:3000',
  'https://*.run.app',
  'https://*.aistudio.google.com',
].join(',');

function buildEnv(): Env {
  const configuredOrigins = process.env.ALLOWED_ORIGINS?.trim();
  const allowedOrigins = configuredOrigins
    ? `${DEFAULT_ALLOWED_ORIGINS},${configuredOrigins}`
    : DEFAULT_ALLOWED_ORIGINS;

  return {
    DATABASE_URL: process.env.DATABASE_URL?.trim() || 'postgresql://mock:mock@localhost:5432/mock',
    SESSION_SECRET:
      process.env.SESSION_SECRET?.trim() ||
      'local-dev-session-secret-change-in-production-32chars',
    PLATFORM_SETUP_TOKEN:
      process.env.PLATFORM_SETUP_TOKEN?.trim() || 'local-platform-setup-token-16chars',
    SESSION_COOKIE_DOMAIN: process.env.SESSION_COOKIE_DOMAIN,
    RATE_LIMIT_WINDOW_MS: process.env.RATE_LIMIT_WINDOW_MS || '60000',
    RATE_LIMIT_MAX: process.env.RATE_LIMIT_MAX || '300',
    MAX_LOGIN_ATTEMPTS: process.env.MAX_LOGIN_ATTEMPTS || '10',
    LOGIN_LOCK_MINUTES: process.env.LOGIN_LOCK_MINUTES || '15',
    ALLOW_PUBLIC_SIGNUP: process.env.ALLOW_PUBLIC_SIGNUP || 'true',
    SIGNUP_INVITE_CODE: process.env.SIGNUP_INVITE_CODE,
    WHATSAPP_TOKEN: process.env.WHATSAPP_TOKEN,
    WHATSAPP_PHONE_NUMBER_ID: process.env.WHATSAPP_PHONE_NUMBER_ID,
    WHATSAPP_GRAPH_VERSION: process.env.WHATSAPP_GRAPH_VERSION,
    WHATSAPP_TEMPLATE_NAME: process.env.WHATSAPP_TEMPLATE_NAME,
    WHATSAPP_TEMPLATE_LANG: process.env.WHATSAPP_TEMPLATE_LANG,
    ALLOWED_ORIGINS: allowedOrigins,
    ZOHO_CPAAS_API_KEY: process.env.ZOHO_CPAAS_API_KEY,
    ZOHO_FROM: process.env.ZOHO_FROM,
    APP_ORIGIN: process.env.APP_ORIGIN || process.env.NEXT_PUBLIC_APP_ORIGIN || 'http://localhost:3000',
  };
}

async function createSeededRepository(): Promise<FakeRepository> {
  const repo = new FakeRepository();
  const schools = getTestSchools();

  for (const [index, school] of schools.entries()) {
    const passwordHash = await hashPassword(school.adminPin);
    repo.schools.push(makeSchoolRecord(school, `school-${index + 1}`, passwordHash));
  }

  for (const lead of getTestLeads(new Date())) {
    repo.leads.push(lead);
  }

  return repo;
}

const globalForApi = globalThis as typeof globalThis & {
  __pragyaEmbeddedApiPromise?: Promise<EmbeddedApiState>;
};

async function initEmbeddedApi(): Promise<EmbeddedApiState> {
  const env = buildEnv();
  const realDbUrl = process.env.DATABASE_URL?.trim();

  if (realDbUrl && /^postgres(ql)?:\/\//i.test(realDbUrl)) {
    const dbApp = createApp(env);
    try {
      const probe = await dbApp.fetch(new Request('http://localhost/api/health'), env);
      if (probe.ok) {
        return { app: dbApp, env };
      }
    } catch {
      // Fall back to in-memory repository below when DB is unreachable.
    }
    console.warn('[AI Studio] DATABASE_URL is unreachable — falling back to in-memory repository');
  }

  // No reachable Postgres connected in this container — run full Hono API backed by in-memory repository.
  const repo = await createSeededRepository();
  return { app: createApp(env, repo, { whatsapp: null }), env };
}

export function getEmbeddedApi(): Promise<EmbeddedApiState> {
  if (!globalForApi.__pragyaEmbeddedApiPromise) {
    globalForApi.__pragyaEmbeddedApiPromise = initEmbeddedApi();
  }
  return globalForApi.__pragyaEmbeddedApiPromise;
}

export async function handleApiRequest(request: Request): Promise<Response> {
  const { app, env } = await getEmbeddedApi();
  return app.fetch(request, env);
}
