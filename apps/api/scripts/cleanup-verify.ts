import { sql } from 'drizzle-orm';
import { createDb } from '../src/db/client';

const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) {
  console.error('DATABASE_URL is required.');
  process.exit(1);
}

const db = createDb(databaseUrl);
const removed = await db.execute(
  sql`delete from schools where subdomain = ${'yagya-ashram-verify'} returning subdomain`
);
console.log(`Removed verify school rows: ${removed.rows.map((r) => r.subdomain).join(', ') || '(none)'}`);

const remaining = await db.execute(sql`select subdomain from schools order by subdomain`);
console.log(`Remaining schools (${remaining.rows.length}): ${remaining.rows.map((r) => r.subdomain).join(', ') || '(none)'}`);
