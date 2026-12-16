import { beforeAll, describe, expect, it } from 'vitest';
import { PGlite } from '@electric-sql/pglite';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { PgDatabase, toPostgresPlaceholders } from './pg-d1';

/**
 * Adapter ko asli Postgres engine (PGlite) par test karta hai:
 * generated schema apply karke D1-shaped API (prepare/bind/first/all/run/batch)
 * aur `.meta.changes` compatibility verify hoti hai.
 */
describe('Postgres D1 adapter', () => {
  let pglite: PGlite;
  let db: PgDatabase;

  beforeAll(async () => {
    pglite = new PGlite();
    const dir = join(process.cwd(), 'db_migrations_postgres');
    for (const file of readdirSync(dir).filter((f) => f.endsWith('.sql')).sort()) {
      await pglite.exec(readFileSync(join(dir, file), 'utf8'));
    }

    // Neon HTTP driver ka wahi shape jo adapter use karta hai.
    db = new PgDatabase({
      query: async (text: string, params?: unknown[]) => {
        const result = await pglite.query(text, params);
        return { rows: result.rows, rowCount: result.affectedRows };
      },
      transaction: async (run: (txn: any) => unknown[]) => {
        const results: any[] = [];
        await pglite.transaction(async (tx) => {
          const ops = run({ query: (text: string, params?: unknown[]) => ({ text, params }) }) as any[];
          for (const op of ops) {
            const result = await tx.query(op.text, op.params);
            results.push({ rows: result.rows, rowCount: result.affectedRows });
          }
        });
        return results;
      },
    } as any);
  });

  it('? placeholders ko $n banata hai, string/comment ke andar nahi', () => {
    expect(
      toPostgresPlaceholders("SELECT * FROM t WHERE a = ? AND b = 'kitna? hai' -- ?\n AND c = ?")
    ).toBe("SELECT * FROM t WHERE a = $1 AND b = 'kitna? hai' -- ?\n AND c = $2");
  });

  it('bind + first/all se rows milti hain', async () => {
    await db
      .prepare('INSERT INTO classes (id, school_id, name, section) VALUES (?, ?, ?, ?)')
      .bind('cls-1', 'school-qa', 'कक्षा 1', 'A')
      .run();

    const first = await db
      .prepare('SELECT name FROM classes WHERE id = ?')
      .bind('cls-1')
      .first<{ name: string }>();
    expect(first?.name).toBe('कक्षा 1');

    const all = await db.prepare('SELECT id FROM classes WHERE school_id = ?').bind('school-qa').all();
    expect(all.results).toEqual([{ id: 'cls-1' }]);
  });

  it('run() D1 jaisa meta.changes deta hai', async () => {
    const updated = await db
      .prepare("UPDATE classes SET section = 'B' WHERE id = ?")
      .bind('cls-1')
      .run();
    expect(updated.meta.changes).toBe(1);

    const missing = await db
      .prepare("UPDATE classes SET section = 'C' WHERE id = ?")
      .bind('nahi-hai')
      .run();
    expect(missing.meta.changes).toBe(0);
  });

  it('batch ek transaction hai: fail par kuch bhi nahi rukta', async () => {
    await expect(
      db.batch([
        db.prepare('INSERT INTO subjects (id, school_id, subject_name) VALUES (?, ?, ?)').bind('sub-1', 'school-qa', 'गणित'),
        db.prepare('INSERT INTO subjects (id, school_id, subject_name) VALUES (?, ?, ?)').bind('sub-1', 'school-qa', 'duplicate'),
      ])
    ).rejects.toThrow();

    const rows = await db.prepare('SELECT id FROM subjects WHERE school_id = ?').bind('school-qa').all();
    expect(rows.results).toEqual([]);
  });

  it('int8 string values ko number banata hai, TEXT columns ko nahi chhuta', async () => {
    const fakeDb = new PgDatabase({
      query: async () => ({
        rows: [{ is_trial: '0', active: '1', total: '42', phone: '09999999999' }],
        fields: [
          { name: 'is_trial', dataTypeID: 20 },
          { name: 'active', dataTypeID: 20 },
          { name: 'total', dataTypeID: 20 },
          { name: 'phone', dataTypeID: 25 },
        ],
        rowCount: 1,
      }),
      transaction: async () => [],
    } as any);

    const res = await fakeDb.prepare('SELECT is_trial, active, COUNT(*) AS total, phone FROM t').all();
    expect(res.results[0]).toEqual({ is_trial: 0, active: 1, total: 42, phone: '09999999999' });
    // Regression: "0" string truthy hone se saare plans trial filter ho jaate the.
    expect(!!res.results[0].is_trial).toBe(false);
  });
});
