import { withoutTenant } from './db/with-tenant';
import type { TenantRow } from './db/types';

export class TenantNotFoundError extends Error {
  constructor(slug: string) {
    super(`No school is configured for "${slug}"`);
    this.name = 'TenantNotFoundError';
  }
}

/**
 * Pulls the school slug out of the request host.
 *
 *   dps.pragyamitra.com        -> "dps"
 *   dps.localhost:3000         -> "dps"
 *   localhost:3000?tenant=dps  -> "dps"   (local development only)
 *
 * On a bare host (localhost, an IP, or the apex domain) there is no slug, so
 * we fall back to ?tenant= and then to DEFAULT_TENANT_SLUG. In production the
 * wildcard DNS record plus the apex redirect make that path unreachable.
 */
export function resolveSlugFromRequest(request: Request): string | null {
  const url = new URL(request.url);
  const querySlug = url.searchParams.get('tenant');
  if (querySlug) return querySlug.trim().toLowerCase();

  const host = (request.headers.get('host') ?? url.host).split(':')[0].toLowerCase();
  const isBareHost =
    host === 'localhost' ||
    host === '127.0.0.1' ||
    /^\d+\.\d+\.\d+\.\d+$/.test(host) ||
    host.split('.').length < 3;

  if (!isBareHost) {
    return host.split('.')[0];
  }

  const fallback = process.env.DEFAULT_TENANT_SLUG;
  return fallback ? fallback.trim().toLowerCase() : null;
}

/** Loads the tenant row for a slug. This is the one read that runs before RLS context exists. */
export async function getTenantBySlug(slug: string): Promise<TenantRow> {
  const { rows } = await withoutTenant((client) =>
    client.query<TenantRow>('SELECT * FROM tenants WHERE slug = $1', [slug])
  );
  if (rows.length === 0) throw new TenantNotFoundError(slug);
  return rows[0];
}

export async function requireTenant(request: Request): Promise<TenantRow> {
  const slug = resolveSlugFromRequest(request);
  if (!slug) {
    throw new TenantNotFoundError('(no subdomain)');
  }
  return getTenantBySlug(slug);
}
