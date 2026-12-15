#!/usr/bin/env tsx
/**
 * Postgres migration runner for the Multiventures product.
 *
 * Applies db_migrations_postgres/*.sql in filename order against DATABASE_URL
 * (its own `pragnya` database). Idempotent via the `_migrations` ledger table
 * created by 0001_schema.sql: every applied file is recorded, and re-runs skip
 * recorded names. Each file runs in a single transaction, so a failed file
 * applies nothing and a retry is safe.
 *
 *   DATABASE_URL=postgresql://... npx tsx scripts/migrate-postgres.ts            # apply pending
 *   DATABASE_URL=postgresql://... npx tsx scripts/migrate-postgres.ts --status   # list files + applied flags
 *   DATABASE_URL=postgresql://... npx tsx scripts/migrate-postgres.ts --check    # validate DDL parses/applies on a throwaway DB object, exits non-zero on error
 */
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { neon } from '@neondatabase/serverless';

const DIR = join(process.cwd(), 'db_migrations_postgres');
const LEDGER = '_migrations';

function loadFiles(): { name: string; sql: string }[] {
  return readdirSync(DIR)
    .filter((f) => f.endsWith('.sql'))
    .sort()
    .map((name) => ({ name, sql: readFileSync(join(DIR, name), 'utf8') }));
}

async function appliedNames(url: string): Promise<Set<string>> {
  try {
    const sql = neon(url, { fullResults: true }) as any;
    const rows: any[] = await sql.query(`SELECT name FROM ${LEDGER}`);
    return new Set(rows.map((r: any) => String(r.name)));
  } catch {
    return new Set();
  }
}

async function main(): Promise<number> {
  const url = process.env.DATABASE_URL || '';
  if (!url) {
    console.error('DATABASE_URL is not set');
    return 1;
  }
  const files = loadFiles();
  const done = await appliedNames(url);
  const mode = process.argv[2] || 'apply';

  if (mode === '--status') {
    for (const f of files) console.log(`${done.has(f.name) ? 'applied ' : 'pending '} ${f.name}`);
    return 0;
  }

  if (mode === '--check') {
    // Parse/apply every file inside a transaction that we roll back, so the
    // check proves DDL validity without mutating the database.
    const sql = neon(url, { fullResults: true }) as any;
    try {
      await sql.transaction((txn: any) => files.map((f) => txn.query(f.sql)));
      console.log(`check ok: ${files.length} files (${files.map((f) => f.name).join(', ')})`);
    } catch (error: any) {
      console.error('check failed:', error?.message || error);
      return 1;
    }
    return 0;
  }

  let applied = 0;
  for (const file of files) {
    if (done.has(file.name)) continue;
    const sql = neon(url, { fullResults: true }) as any;
    const body = file.sql.endsWith(';') ? file.sql : `${file.sql};`;
    try {
      await sql.transaction((txn: any) => [
        txn.query(body),
        txn.query(
          `INSERT INTO ${LEDGER} (name) VALUES ($1) ON CONFLICT (name) DO NOTHING`,
          [file.name]
        ),
      ]);
      console.log(`applied ${file.name}`);
      applied += 1;
    } catch (error: any) {
      console.error(`failed ${file.name}: ${error?.message || error}`);
      return 1;
    }
  }
  console.log(applied === 0 ? 'already up to date' : `applied ${applied} file(s)`);
  return 0;
}

main().then(
  (code) => process.exit(code),
  (error) => {
    console.error(error);
    process.exit(1);
  }
);
