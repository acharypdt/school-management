import { fail } from './respond';
import { readSessionCookie, verifySessionToken, type SessionPayload } from '../auth/session';
import { requireTenant } from '../tenant';
import { withTenant } from '../db/with-tenant';
import type { TenantRow } from '../db/types';

export type AdminResult =
  | { ok: true; session: SessionPayload; tenant: TenantRow }
  | { ok: false; response: Response };

/**
 * Resolves the caller's session and confirms three things:
 *
 *   1. the cookie signature is valid and the token has not expired
 *   2. the session belongs to the school being addressed — a principal of
 *      school A holding a valid cookie for school A cannot read school B
 *      by visiting B's subdomain
 *   3. the user still exists and is still active, so disabling an account
 *      takes effect immediately rather than when the cookie expires
 *
 * Check 2 is the one that matters: RLS alone would allow it, because the
 * session sets the tenant context. The tenant is taken from the host, and the
 * session must agree with it.
 */
export async function requireAdmin(request: Request): Promise<AdminResult> {
  const token = readSessionCookie(request);
  const session = await verifySessionToken(token);
  if (!session) {
    return { ok: false, response: fail('Sign in to continue', 401) };
  }

  let tenant: TenantRow;
  try {
    tenant = await requireTenant(request);
  } catch {
    return { ok: false, response: fail('Unknown school', 404) };
  }

  if (session.tid !== tenant.id) {
    return {
      ok: false,
      response: fail('This session belongs to a different school', 403),
    };
  }

  const active = await withTenant(tenant.id, async (client) => {
    const { rows } = await client.query<{ is_active: boolean }>(
      'SELECT is_active FROM users WHERE id = $1',
      [session.sub]
    );
    return rows[0]?.is_active === true;
  });

  if (!active) {
    return { ok: false, response: fail('This account is disabled', 403) };
  }

  return { ok: true, session, tenant };
}
