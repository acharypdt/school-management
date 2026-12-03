import { Pool, neonConfig, type PoolClient } from '@neondatabase/serverless';
import ws from 'ws';

// Neon's serverless driver talks to Postgres over WebSocket. Node does not
// always expose a global WebSocket (and older versions never do), so we hand
// the driver one. On edge runtimes that already have WebSocket this is skipped.
if (typeof (globalThis as { WebSocket?: unknown }).WebSocket === 'undefined') {
  neonConfig.webSocketConstructor = ws;
}

declare global {
  // eslint-disable-next-line no-var
  var __pragyaPool: Pool | undefined;
}

/**
 * Single pool for the whole process. Next.js dev mode re-evaluates modules on
 * every hot reload, so the pool is cached on globalThis to avoid leaking
 * connections until Postgres refuses new ones.
 */
export const pool: Pool =
  global.__pragyaPool ??
  new Pool({
    connectionString: process.env.DATABASE_URL,
    max: Number(process.env.DATABASE_POOL_MAX ?? 5),
    idleTimeoutMillis: 30_000,
  });

if (process.env.NODE_ENV !== 'production') {
  global.__pragyaPool = pool;
}

export type { PoolClient };
