#!/usr/bin/env node
/**
 * Applies every .sql file in db/migrations in filename order, once.
 * Applied files are recorded in _migrations so re-running is safe.
 *
 * Uses MIGRATION_DATABASE_URL (the database owner) because creating roles,
 * policies and triggers needs privileges the application role must not have.
 */
import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Pool, neonConfig } from '@neondatabase/serverless';
import ws from 'ws';

neonConfig.webSocketConstructor = ws;

const here = path.dirname(fileURLToPath(import.meta.url));
const migrationsDir = path.join(here, '..', 'db', 'migrations');

const connectionString = process.env.MIGRATION_DATABASE_URL ?? process.env.DATABASE_URL;
if (!connectionString) {
  console.error('Set MIGRATION_DATABASE_URL (preferred) or DATABASE_URL.');
  process.exit(1);
}

const pool = new Pool({ connectionString, max: 1 });
const client = await pool.connect();

try {
  await client.query(`
    CREATE TABLE IF NOT EXISTS _migrations (
      name       text PRIMARY KEY,
      applied_at timestamptz NOT NULL DEFAULT now()
    )
  `);

  const files = (await readdir(migrationsDir)).filter((f) => f.endsWith('.sql')).sort();
  const { rows } = await client.query('SELECT name FROM _migrations');
  const applied = new Set(rows.map((r) => r.name));

  let ran = 0;
  for (const file of files) {
    if (applied.has(file)) {
      console.log(`skip   ${file}`);
      continue;
    }
    const sql = await readFile(path.join(migrationsDir, file), 'utf8');
    process.stdout.write(`apply  ${file} ... `);
    try {
      await client.query(sql);
      await client.query('INSERT INTO _migrations (name) VALUES ($1)', [file]);
      console.log('done');
      ran += 1;
    } catch (error) {
      console.log('FAILED');
      throw error;
    }
  }
  console.log(ran === 0 ? 'Nothing to apply.' : `Applied ${ran} migration(s).`);
} finally {
  client.release();
  await pool.end();
}
