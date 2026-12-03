#!/usr/bin/env node
/**
 * Creates (or resets) an admin user for a school.
 *
 *   node --import tsx scripts/create-user.ts <slug> <email> <password> [OWNER|STAFF]
 *
 * Uses the migration connection because it must write outside any tenant
 * context; the app role's RLS policy has no tenant set here.
 */
import { Pool, neonConfig } from '@neondatabase/serverless';
import ws from 'ws';
import { hashPassword } from '../lib/auth/password';

neonConfig.webSocketConstructor = ws;

const [slug, email, password, role = 'OWNER'] = process.argv.slice(2);

if (!slug || !email || !password) {
  console.error('Usage: node --import tsx scripts/create-user.ts <slug> <email> <password> [OWNER|STAFF]');
  process.exit(1);
}
if (password.length < 8) {
  console.error('Password must be at least 8 characters.');
  process.exit(1);
}
if (!['OWNER', 'STAFF'].includes(role)) {
  console.error('Role must be OWNER or STAFF.');
  process.exit(1);
}

const connectionString = process.env.MIGRATION_DATABASE_URL ?? process.env.DATABASE_URL;
if (!connectionString) {
  console.error('Set MIGRATION_DATABASE_URL (preferred) or DATABASE_URL.');
  process.exit(1);
}

const pool = new Pool({ connectionString, max: 1 });
const client = await pool.connect();

try {
  const { rows: tenants } = await client.query(
    'SELECT id, display_name_en FROM tenants WHERE slug = $1',
    [slug]
  );
  if (tenants.length === 0) {
    console.error(`No school with slug "${slug}". Run npm run db:seed, or create it first.`);
    process.exit(1);
  }

  const hash = await hashPassword(password);
  await client.query(
    `INSERT INTO users (tenant_id, email, password_hash, role)
     VALUES ($1, $2, $3, $4)
     ON CONFLICT (tenant_id, email)
     DO UPDATE SET password_hash = EXCLUDED.password_hash,
                   role = EXCLUDED.role,
                   is_active = true`,
    [tenants[0].id, email.toLowerCase(), hash, role]
  );

  console.log(`OK — ${email} (${role}) can sign in to ${tenants[0].display_name_en} [${slug}]`);
} finally {
  client.release();
  await pool.end();
}
