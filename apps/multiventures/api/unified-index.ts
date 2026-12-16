/**
 * Unified API entry — ek hi codebase, ek hi worker artifact.
 *
 * Host ke hisaab se request sahi app ko jaati hai:
 *   api.school.nasven.com        → root app API (apps/api, Drizzle) — admission platform
 *   pragnya.school.nasven.com           → MV platform API (public site assets ke saath)
 *   admin.school.nasven.com     → MV API (Super Admin Flutter assets ke saath)
 *   <slug>.school.nasven.com    → MV API (school Flutter assets, SCHOOL_ID pin)
 *
 * Legacy pragnya.nasven.com hosts (aur unke subdomains) par aane wali har
 * request 308 se corresponding school.nasven.com host par redirect hoti hai.
 *
 * Dono apps ek hi Neon database (root DATABASE_URL) par chalte hain; MV ke
 * students/exams merged superset tables hain (db_migrations_postgres/).
 * Deploy configs: wrangler.toml (platform), wrangler.admin.toml,
 * wrangler.api-school.toml (root API host), generated wrangler-<slug>.toml.
 */
import { createApp as createRootApp } from '../../api/src/app';
import { assertEnv, type Env as RootEnv } from '../../api/src/env';
import mvWorker from './index';

type RootApp = ReturnType<typeof createRootApp>;

const ROOT_API_HOST = 'api.school.nasven.com';

/** Purane pragnya.nasven.com hosts ko naye school.nasven.com hosts par map karta hai. */
function legacyTargetHost(hostname: string): string | null {
  if (hostname === 'pragnya.nasven.com') return 'pragnya.school.nasven.com';
  if (hostname === 'admin.pragnya.nasven.com') return 'admin.school.nasven.com';
  const suffix = '.pragnya.nasven.com';
  if (hostname.endsWith(suffix)) {
    const slug = hostname.slice(0, -suffix.length);
    if (slug && !slug.includes('.')) return `${slug}.school.nasven.com`;
  }
  return null;
}

let cachedRoot: { env: unknown; app: RootApp } | null = null;

function getRootApp(env: unknown): RootApp {
  if (!cachedRoot || cachedRoot.env !== env) {
    // Fail-fast: root entry (apps/api/src/index.ts) wala assertEnv guard yahan
    // bhi chalao, warna missing secrets par per-request 500s milenge.
    assertEnv(env as RootEnv);
    cachedRoot = { env, app: createRootApp(env as RootEnv) };
  }
  return cachedRoot.app;
}

export default {
  fetch(request: Request, env: any, ctx: any): Response | Promise<Response> {
    const url = new URL(request.url);
    const hostname = url.hostname.toLowerCase();
    const legacyHost = legacyTargetHost(hostname);
    if (legacyHost) {
      url.hostname = legacyHost;
      // 308: method + body preserve rakhta hai (purani API calls bhi kaam karti rahengi).
      return Response.redirect(url.toString(), 308);
    }
    if (hostname === ROOT_API_HOST) {
      return getRootApp(env).fetch(request, env as RootEnv, ctx);
    }
    return mvWorker.fetch(request, env, ctx);
  },
  scheduled: mvWorker.scheduled,
};
