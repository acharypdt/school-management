/**
 * The most important test in this repository.
 *
 * If any of these fail, a school can see another school's admission leads —
 * which is a data breach, not a bug. Run them against a real database.
 *
 *   DATABASE_URL=postgres://pragya_app:...@.../neondb npm test
 */
import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { getPool } from '../lib/db/pool';
import { withTenant, withoutTenant, MissingTenantError } from '../lib/db/with-tenant';

const skip = process.env.DATABASE_URL
  ? false
  : 'DATABASE_URL not set — database tests skipped';

let tenantA = '';
let tenantB = '';

async function createTenant(slug: string): Promise<string> {
  const { rows } = await withoutTenant((client) =>
    client.query(
      `INSERT INTO tenants (slug, display_name_hi, display_name_en, admin_email)
       VALUES ($1, $1, $1, $1 || '@test.local')
       RETURNING id`,
      [slug]
    )
  );
  return rows[0].id as string;
}

async function insertLead(tenantId: string, studentName: string, referenceNo: string) {
  return withTenant(tenantId, (client) =>
    client.query(
      `INSERT INTO enq_leads (tenant_id, reference_no, student_name, phone)
       VALUES ($1, $2, $3, '9000000000')
       RETURNING id`,
      [tenantId, referenceNo, studentName]
    )
  );
}

before(async () => {
  if (skip) return;
  const suffix = randomUUID().slice(0, 8);
  tenantA = await createTenant(`test-a-${suffix}`);
  tenantB = await createTenant(`test-b-${suffix}`);
});

after(async () => {
  if (!skip) {
    await withoutTenant(async (client) => {
      await client.query('DELETE FROM tenants WHERE id = ANY($1::uuid[])', [[tenantA, tenantB]]);
    });
  }
  if (process.env.DATABASE_URL) await getPool().end().catch(() => {});
});

test('a lead created for school A is invisible to school B', { skip }, async () => {
  await insertLead(tenantA, 'A-student', `REF-A-${randomUUID().slice(0, 6)}`);

  const seenByB = await withTenant(tenantB, (client) =>
    client.query('SELECT * FROM enq_leads')
  );

  assert.equal(seenByB.rows.length, 0, 'school B must not see school A leads');
});

test('school A sees only its own leads', { skip }, async () => {
  await insertLead(tenantB, 'B-student', `REF-B-${randomUUID().slice(0, 6)}`);

  const seenByA = await withTenant(tenantA, (client) =>
    client.query('SELECT student_name FROM enq_leads')
  );

  const names = seenByA.rows.map((r) => r.student_name);
  assert.ok(names.includes('A-student'));
  assert.ok(!names.includes('B-student'), 'school A must not see school B leads');
});

test('writing a row for another tenant is rejected by WITH CHECK', { skip }, async () => {
  await assert.rejects(
    () =>
      withTenant(tenantA, (client) =>
        client.query(
          `INSERT INTO enq_leads (tenant_id, reference_no, student_name, phone)
           VALUES ($1, $2, 'smuggled', '9000000001')`,
          [tenantB, `REF-X-${randomUUID().slice(0, 6)}`]
        )
      ),
    /row-level security|violates row-level security policy/i,
    'a tenant must not be able to insert a row belonging to another tenant'
  );
});

test('cross-tenant UPDATE touches zero rows', { skip }, async () => {
  const result = await withTenant(tenantA, (client) =>
    client.query(`UPDATE enq_leads SET status = 'LOST' WHERE student_name = 'B-student'`)
  );
  assert.equal(result.rowCount, 0, 'school A must not be able to modify school B leads');
});

test('an unset tenant setting returns zero rows, never every row (fail-closed)', { skip }, async () => {
  const result = await withoutTenant((client) =>
    client.query('SELECT * FROM enq_leads')
  );
  assert.equal(
    result.rows.length,
    0,
    'with no app.tenant_id set, RLS must return nothing at all'
  );
});

test('withTenant refuses to run without a tenant id', async () => {
  await assert.rejects(() => withTenant('', async () => 'never'), MissingTenantError);
  await assert.rejects(() => withTenant(null, async () => 'never'), MissingTenantError);
});
