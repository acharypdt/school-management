import { fileURLToPath } from 'node:url';
import { migrate } from 'drizzle-orm/neon-http/migrator';
import { createDb } from '../src/db/client';

const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) {
  console.error('DATABASE_URL is required. Copy .env.example to .env first.');
  process.exit(1);
}

const db = createDb(databaseUrl);
await migrate(db, {
  migrationsFolder: fileURLToPath(new URL('../migrations', import.meta.url)),
});
console.log('Database migrations applied.');
