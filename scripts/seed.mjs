#!/usr/bin/env node
/**
 * Seeds two demo schools and a handful of leads.
 * Idempotent: re-running replaces the demo data instead of duplicating it.
 *
 * NOTE: no users/passwords are seeded here — authentication lands in its own
 * change. Until then the admin API has no login and is intentionally unusable
 * outside development.
 */
import { Pool, neonConfig } from '@neondatabase/serverless';
import ws from 'ws';

neonConfig.webSocketConstructor = ws;

const connectionString = process.env.MIGRATION_DATABASE_URL ?? process.env.DATABASE_URL;
if (!connectionString) {
  console.error('Set MIGRATION_DATABASE_URL (preferred) or DATABASE_URL.');
  process.exit(1);
}

const DEMO_TENANTS = [
  {
    slug: 'vidyamandir',
    display_name_hi: 'विद्या मंदिर उच्चतर माध्यमिक विद्यालय',
    display_name_en: 'Vidya Mandir Higher Secondary School',
    city_hi: 'ब्यावरा',
    city_en: 'Biaora',
    whatsapp_number: '919876543210',
    admin_email: 'principal@vidyamandir.test',
    config: {
      classes: ['Nursery', 'KG', '1', '2', '3', '4', '5', '6', '7', '8', '9', '10', '11', '12'],
      visibleFields: { studentName: true, parentName: true, phone: true, className: true, message: true },
      features: { admissionInquiry: true, whatsappNotification: true, referenceStatusLookup: true },
    },
    modules: ['enquiry'],
  },
  {
    slug: 'sunrise',
    display_name_hi: 'सनराइज़ पब्लिक स्कूल',
    display_name_en: 'Sunrise Public School',
    city_hi: 'राजगढ़',
    city_en: 'Rajgarh',
    whatsapp_number: '919812345678',
    admin_email: 'principal@sunrise.test',
    config: {
      classes: ['Nursery', 'KG', '1', '2', '3', '4', '5', '6', '7', '8'],
      visibleFields: { studentName: true, parentName: true, phone: true, className: true, message: false },
      features: { admissionInquiry: true, whatsappNotification: false, referenceStatusLookup: true },
    },
    modules: ['enquiry'],
  },
];

const STUDENTS = [
  ['आरव शर्मा', 'राकेश शर्मा', '9826011111', '1'],
  ['दिया पटेल', 'मनीष पटेल', '9826022222', 'KG'],
  ['कबीर जैन', 'सुनील जैन', '9826033333', '5'],
  ['अनन्या तिवारी', 'अजय तिवारी', '9826044444', '8'],
  ['विवान मिश्रा', 'दीपक मिश्रा', '9826055555', '9'],
  ['ईशा वर्मा', 'राजेश वर्मा', '9826066666', '11'],
  ['अर्जुन सिंह', 'महेश सिंह', '9826077777', '4'],
  ['मीरा गुप्ता', 'अनिल गुप्ता', '9826088888', '2'],
  ['रुद्र नायक', 'विनोद नायक', '9826099999', '10'],
  ['सिया दुबे', 'संदीप दुबे', '9826010101', '6'],
];

const STATUSES = ['NEW', 'NEW', 'CONTACTED', 'VISITED', 'ADMITTED', 'LOST'];

function referenceNo(slug, index, date) {
  const prefix = slug.slice(0, 4).toUpperCase().padEnd(3, 'X');
  const yy = String(date.getFullYear()).slice(-2);
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  const dd = String(date.getDate()).padStart(2, '0');
  return `PM-${prefix}-${yy}${mm}${dd}-${String(1000 + index).slice(-4)}`;
}

const pool = new Pool({ connectionString, max: 1 });
const client = await pool.connect();

try {
  await client.query('BEGIN');

  for (const tenant of DEMO_TENANTS) {
    // Remove any previous copy of this demo tenant (cascades to leads/modules).
    await client.query('DELETE FROM tenants WHERE slug = $1', [tenant.slug]);

    const { rows } = await client.query(
      `INSERT INTO tenants
         (slug, display_name_hi, display_name_en, city_hi, city_en,
          whatsapp_number, admin_email, config)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
       RETURNING id`,
      [
        tenant.slug,
        tenant.display_name_hi,
        tenant.display_name_en,
        tenant.city_hi,
        tenant.city_en,
        tenant.whatsapp_number,
        tenant.admin_email,
        JSON.stringify(tenant.config),
      ]
    );
    const tenantId = rows[0].id;

    for (const moduleId of tenant.modules) {
      await client.query(
        `INSERT INTO tenant_modules (tenant_id, module_id, enabled)
         VALUES ($1, $2, true)`,
        [tenantId, moduleId]
      );
    }

    for (let i = 0; i < STUDENTS.length; i += 1) {
      const [studentName, parentName, phone, className] = STUDENTS[i];
      const createdAt = new Date(Date.now() - i * 36 * 60 * 60 * 1000);
      await client.query(
        `INSERT INTO enq_leads
           (tenant_id, reference_no, student_name, parent_name, phone,
            class_name, message, source, status, created_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)`,
        [
          tenantId,
          referenceNo(tenant.slug, i, createdAt),
          studentName,
          parentName,
          phone,
          className,
          i % 3 === 0 ? 'फीस और एडमिशन प्रक्रिया के बारे में जानकारी चाहिए।' : '',
          i % 4 === 0 ? 'walkin' : 'website',
          STATUSES[i % STATUSES.length],
          createdAt,
        ]
      );
    }

    console.log(`seeded ${tenant.slug}: 1 module, ${STUDENTS.length} leads`);
  }

  await client.query('COMMIT');
  console.log('Seed complete.');
} catch (error) {
  await client.query('ROLLBACK');
  throw error;
} finally {
  client.release();
  await pool.end();
}
