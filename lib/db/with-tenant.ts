import { getPool, type PoolClient } from './pool';

export class MissingTenantError extends Error {
  constructor(message = 'withTenant() was called without a tenant id') {
    super(message);
    this.name = 'MissingTenantError';
  }
}

const TENANT_SETTING = 'app.tenant_id';

/**
 * Runs `fn` inside a transaction with the RLS tenant context set.
 *
 * Every query that touches a tenant-scoped table MUST go through here.
 * If the tenant id is missing we throw rather than run un-scoped: an unset
 * `app.tenant_id` makes RLS return zero rows (fail-closed), which would look
 * like "no data" instead of a bug. Throwing makes the bug visible.
 *
 * `set_config(name, value, true)` is used instead of `SET LOCAL` because
 * SET does not accept bind parameters. The third argument `true` makes the
 * setting transaction-local, so it cannot leak to the next request that
 * borrows this pooled connection.
 */
export async function withTenant<T>(
  tenantId: string | null | undefined,
  fn: (client: PoolClient) => Promise<T>
): Promise<T> {
  if (!tenantId || typeof tenantId !== 'string' || tenantId.trim() === '') {
    throw new MissingTenantError();
  }

  const client = await getPool().connect();
  try {
    await client.query('BEGIN');
    await client.query('SELECT set_config($1, $2, true)', [TENANT_SETTING, tenantId]);
    const result = await fn(client);
    await client.query('COMMIT');
    return result;
  } catch (error) {
    try {
      await client.query('ROLLBACK');
    } catch {
      // The connection may already be dead; the original error is what matters.
    }
    throw error;
  } finally {
    client.release();
  }
}

/**
 * Escape hatch for the few queries that legitimately run before a tenant is
 * known — resolving a subdomain slug to a tenant id, for example. Do not use
 * this to read tenant-scoped tables; RLS will return nothing anyway.
 */
export async function withoutTenant<T>(fn: (client: PoolClient) => Promise<T>): Promise<T> {
  const client = await getPool().connect();
  try {
    return await fn(client);
  } finally {
    client.release();
  }
}
