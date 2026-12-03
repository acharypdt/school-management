import { Pool, neonConfig, type PoolClient } from '@neondatabase/serverless';
import ws from 'ws';

// Neon's serverless driver talks to Postgres over WebSocket. Node does not
// always expose a global WebSocket (and older versions never do), so we hand
// the driver one. On edge runtimes that already have WebSocket this is skipped.
if (typeof (globalThis as { WebSocket?: unknown }).WebSocket === 'undefined') {
  neonConfig.webSocketConstructor = ws;
}

declare global {
  var __pragyaPool: Pool | undefined;
}

/**
 * Created on first use, not at import time.
 *
 * Route modules are evaluated during `next build`, and building must not
 * require a live database — so constructing the pool eagerly would make a
 * build without DATABASE_URL fail for no good reason. Creating it lazily also
 * keeps the pool cached across dev-mode hot reloads, which otherwise leaks
 * connections until Postgres refuses new ones.
 */
export function getPool(): Pool {
  if (!global.__pragyaPool) {
    const connectionString = process.env.DATABASE_URL;
    if (!connectionString) {
      throw new Error('DATABASE_URL is not set');
    }
    global.__pragyaPool = new Pool({
      connectionString,
      max: Number(process.env.DATABASE_POOL_MAX ?? 5),
      idleTimeoutMillis: 30_000,
    });
  }
  return global.__pragyaPool;
}

export type { PoolClient };
