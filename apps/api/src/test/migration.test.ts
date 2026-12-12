import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { PGlite } from '@electric-sql/pglite';
import { describe, expect, it } from 'vitest';

const migrationsFolder = fileURLToPath(new URL('../../migrations', import.meta.url));

async function migratedDb(): Promise<PGlite> {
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

const schoolInsert = `
  INSERT INTO schools (
    subdomain, display_name_hi, display_name_en, city_hi, city_en,
    whatsapp_number, admin_pin_hash, admin_email, classes, visible_fields, features
  ) VALUES (
    'testschool', 'टेस्ट स्कूल', 'Test School', 'दिल्ली', 'Delhi',
    '919876543210', 'hash', 'test@example.com', '["Class 1"]'::jsonb,
    '{"studentName":true,"parentName":true,"phone":true,"className":true,"message":true}'::jsonb,
    '{"admissionInquiry":true,"whatsappNotification":true,"referenceStatusLookup":true}'::jsonb
  )
`;

describe('database migrations', () => {
  it('apply cleanly and create the expected constraints', async () => {
    const db = await migratedDb();

    const tables = await db.query<{ table_name: string }>(
      `SELECT table_name FROM information_schema.tables
       WHERE table_schema = 'public' ORDER BY table_name`
    );
    expect(tables.rows.map((row) => row.table_name)).toEqual([
      'audit_logs',
      'leads',
      'password_resets',
      'schools',
    ]);

    const indexes = await db.query<{ indexname: string }>(
      `SELECT indexname FROM pg_indexes WHERE schemaname = 'public' ORDER BY indexname`
    );
    const indexNames = indexes.rows.map((row) => row.indexname);
    expect(indexNames).toContain('schools_subdomain_key');
    expect(indexNames).toContain('schools_admin_email_key');
    expect(indexNames).toContain('password_resets_token_hash_key');
    expect(indexNames).toContain('leads_reference_number_key');
    expect(indexNames).toContain('leads_school_created_idx');
    expect(indexNames).toContain('leads_school_status_idx');

    await db.exec(schoolInsert);
    await db.exec(`
      INSERT INTO leads (reference_number, school_subdomain, student_name, phone, class_name)
      VALUES ('PM-TEST-260101-0001', 'testschool', 'टेस्ट स्टूडेंट', '9876543210', 'Class 1')
    `);

    const lead = await db.query<{ reference_number: string; school_subdomain: string; status: string }>(
      `SELECT reference_number, school_subdomain, status FROM leads`
    );
    expect(lead.rows).toEqual([
      {
        reference_number: 'PM-TEST-260101-0001',
        school_subdomain: 'testschool',
        status: 'NEW',
      },
    ]);

    await expect(
      db.exec(`
        INSERT INTO leads (reference_number, school_subdomain, student_name, phone, class_name)
        VALUES ('PM-TEST-260101-0001', 'testschool', 'Dup', '9876543210', 'Class 1')
      `)
    ).rejects.toThrow();

    await expect(
      db.exec(`
        INSERT INTO leads (reference_number, school_subdomain, student_name, phone, class_name, status)
        VALUES ('PM-TEST-260101-0002', 'testschool', 'Bad', '9876543210', 'Class 1', 'HACKED')
      `)
    ).rejects.toThrow();

    await expect(
      db.exec(`
        INSERT INTO leads (reference_number, school_subdomain, student_name, phone, class_name)
        VALUES ('PM-TEST-260101-0003', 'unknown', 'Bad', '9876543210', 'Class 1')
      `)
    ).rejects.toThrow();

    await db.close();
  }, 20_000);
});
