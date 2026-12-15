/**
 * Unified API entry — ek hi codebase, ek hi worker artifact.
 *
 * Host ke hisaab se request sahi app ko jaati hai:
 *   api.school.nasven.com        → root app API (apps/api, Drizzle) — admission platform
 *   pragnya.nasven.com           → MV platform API (public site assets ke saath)
 *   admin.pragnya.nasven.com     → MV API (Super Admin Flutter assets ke saath)
 *   <slug>.pragnya.nasven.com    → MV API (school Flutter assets, SCHOOL_ID pin)
 *
 * Dono apps ek hi Neon database (root DATABASE_URL) par chalte hain; MV ke
 * students/exams merged superset tables hain (db_migrations_postgres/).
 * Deploy configs: wrangler.toml (platform), wrangler.admin.toml,
 * wrangler.api-school.toml (root API host), generated wrangler-<slug>.toml.
 */
import { createApp as createRootApp } from '../../api/src/app';
import type { Env as RootEnv } from '../../api/src/env';
import mvWorker from './index';

type RootApp = ReturnType<typeof createRootApp>;

const ROOT_API_HOST = 'api.school.nasven.com';

let cachedRoot: { env: unknown; app: RootApp } | null = null;

function getRootApp(env: unknown): RootApp {
  if (!cachedRoot || cachedRoot.env !== env) {
    cachedRoot = { env, app: createRootApp(env as RootEnv) };
  }
  return cachedRoot.app;
}

export default {
  fetch(request: Request, env: any, ctx: any): Response | Promise<Response> {
    const hostname = new URL(request.url).hostname.toLowerCase();
    if (hostname === ROOT_API_HOST) {
      return getRootApp(env).fetch(request, env as RootEnv, ctx);
    }
    return mvWorker.fetch(request, env, ctx);
  },
  scheduled: mvWorker.scheduled,
};
