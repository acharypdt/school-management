import { getInitialLeads, getInitialSchools, hashPin } from '@pragya/shared';
import { createDb } from '../src/db/client';
import { DrizzleRepository } from '../src/db/repository';
import { leads, schools } from '../src/db/schema';

const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) {
  console.error('DATABASE_URL is required. Copy .env.example to .env first.');
  process.exit(1);
}

const force = process.argv.includes('--force');
const db = createDb(databaseUrl);
const repository = new DrizzleRepository(db);

const existing = await repository.listSchools();
if (existing.length > 0 && !force) {
  console.log(`Database already has ${existing.length} school(s). Use --force to reset demo data.`);
  process.exit(0);
}

if (force) {
  await db.delete(leads);
  await db.delete(schools);
}

const demoSchools = getInitialSchools();
for (const school of demoSchools) {
  await repository.createSchool({
    subdomain: school.subdomain,
    displayNameHi: school.displayNameHi,
    displayNameEn: school.displayNameEn,
    cityHi: school.cityHi,
    cityEn: school.cityEn,
    whatsappNumber: school.whatsappNumber,
    adminPinHash: await hashPin(school.adminPin),
    adminEmail: school.adminEmail,
    classes: school.classes,
    visibleFields: school.visibleFields,
    features: school.features,
    createdAt: school.createdAt,
  });
  console.log(`Seeded school: ${school.subdomain} (PIN: ${school.adminPin})`);
}

for (const lead of getInitialLeads()) {
  await repository.createLead(lead);
}

console.log(`Seeded ${demoSchools.length} schools and demo leads.`);
