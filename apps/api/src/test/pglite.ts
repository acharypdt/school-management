import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { PGlite } from '@electric-sql/pglite';
import { drizzle, type PgliteDatabase } from 'drizzle-orm/pglite';
import type { Database } from '../db/client';
import { DrizzleRepository } from '../db/repository';
import * as schema from '../db/schema';

const migrationsFolder = fileURLToPath(new URL('../../migrations', import.meta.url));

/**
 * In-memory Postgres (PGlite) par saari SQL migrations apply karta hai.
 * Tests isse REAL Postgres behaviour (constraints, jsonb, timestamptz,
 * atomic UPDATE, LIKE escape) verify karte hain — fake repository se nahi.
 */
export async function createMigratedPglite(): Promise<PGlite> {
  const db = new PGlite();
  const files = readdirSync(migrationsFolder)
    .filter((name) => name.endsWith('.sql'))
    .sort();

  for (const file of files) {
    const sql = readFileSync(`${migrationsFolder}/${file}`, 'utf8');
    for (const statement of sql.split('--> statement-breakpoint')) {
      const trimmed = statement.trim();
      if (trimmed) await db.exec(trimmed);
    }
  }
  return db;
}

export interface TestRepository {
  pglite: PGlite;
  db: PgliteDatabase<typeof schema>;
  repository: DrizzleRepository;
  close: () => Promise<void>;
}

/**
 * Migrated PGlite + DrizzleRepository. Drizzle ka PGlite driver production ke
 * Neon HTTP driver ke same SQL dialect chalata hai, sirf transport alag hai —
 * isliye repository ki queries yahan asli DB par test hoti hain.
 */
export async function createTestRepository(): Promise<TestRepository> {
  const pglite = await createMigratedPglite();
  const db = drizzle(pglite, { schema });
  const repository = new DrizzleRepository(db as unknown as Database);
  return {
    pglite,
    db,
    repository,
    close: () => pglite.close(),
  };
}
