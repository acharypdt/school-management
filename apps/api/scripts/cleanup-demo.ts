import { sql } from 'drizzle-orm';
import { createDb } from '../src/db/client';

const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) {
  console.error('DATABASE_URL is required. Copy .env.example to .env first.');
  process.exit(1);
}

const DEMO_SUBDOMAINS = ['vidyamandir', 'sunrise', 'takshashila'] as const;

const db = createDb(databaseUrl);

// Preview what will be removed (read-only).
const preview = await db.execute(sql`
  select s.subdomain,
         (select count(*) from leads l where l.school_subdomain = s.subdomain) as leads,
         (select count(*) from audit_logs a where a.school_subdomain = s.subdomain) as audit_rows
  from schools s
  where s.subdomain in (${sql.join(DEMO_SUBDOMAINS.map((d) => sql`${d}`), sql`, `)})
  order by s.subdomain
`);
console.log('Demo tenants to remove:');
for (const row of preview.rows) {
  console.log(`  ${row.subdomain}: ${row.leads} lead(s), ${row.audit_rows} audit row(s)`);
}

// FK is ON DELETE CASCADE (leads.school_subdomain / audit_logs.school_subdomain
// -> schools.subdomain), so deleting the schools removes their leads and
// audit rows in the same transaction. Other schools are untouched.
const removed = await db.execute(sql`
  delete from schools
  where subdomain in (${sql.join(DEMO_SUBDOMAINS.map((d) => sql`${d}`), sql`, `)})
  returning subdomain
`);
console.log(
  `Removed ${removed.rows.length} demo school(s): ${removed.rows.map((r) => r.subdomain).join(', ') || '(none)'}`
);

const remaining = await db.execute(sql`select subdomain from schools order by subdomain`);
console.log(
  `Remaining schools (${remaining.rows.length}): ${remaining.rows.map((r) => r.subdomain).join(', ') || '(none)'}`
);
