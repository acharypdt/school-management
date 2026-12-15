#!/usr/bin/env node
/**
 * Multiventures wale `pragnya` database ko ensure karta hai.
 *
 * Input: DATABASE_URL — usi Neon server ka koi bhi valid connection string
 *        (root app ka database bhi chalega; hum sirf server/credentials lete hain).
 * Output: database `pragnya` maujood hota hai, aur derived connection URL
 *         $GITHUB_ENV me MULTIVENTURES_DATABASE_URL likha jata hai (masked).
 *         URL kabhi stdout par nahi aata.
 *
 *   DATABASE_URL=postgresql://... node scripts/ensure-database.mjs
 */
import { neon } from '@neondatabase/serverless';
import { appendFileSync } from 'node:fs';

const TARGET_DB = 'pragnya';

function deriveUrl(source) {
  const url = new URL(source);
  url.pathname = `/${TARGET_DB}`;
  return url.toString();
}

async function main() {
  const source = process.env.DATABASE_URL?.trim();
  if (!source) {
    console.error('DATABASE_URL is not set');
    process.exit(1);
  }

  const derived = deriveUrl(source);
  const sql = neon(source, { fullResults: true });

  const rows = await sql.query('SELECT 1 FROM pg_database WHERE datname = $1', [TARGET_DB]);
  const exists = (rows.rows ?? []).length > 0;
  if (!exists) {
    // CREATE DATABASE transaction ke andar nahi chal sakta; HTTP driver ka
    // single query standalone chalta hai.
    await sql.query(`CREATE DATABASE "${TARGET_DB}"`);
    console.log(`created database ${TARGET_DB}`);
  } else {
    console.log(`database ${TARGET_DB} already exists`);
  }

  if (process.env.GITHUB_ENV) {
    console.log(`::add-mask::${derived}`);
    appendFileSync(process.env.GITHUB_ENV, `MULTIVENTURES_DATABASE_URL=${derived}\n`);
    console.log('wrote MULTIVENTURES_DATABASE_URL to GITHUB_ENV');
  } else {
    console.log('GITHUB_ENV not set; derived URL not printed. Set MULTIVENTURES_DATABASE_URL secret explicitly.');
  }
}

main().catch((error) => {
  console.error('ensure-database failed:', error?.message || error);
  process.exit(1);
});
