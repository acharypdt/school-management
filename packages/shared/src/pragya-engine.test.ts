import { test } from 'vitest';
import assert from 'node:assert/strict';
import {
  computeDashboardCounts,
  createAdmissionLead,
  exportLeadsToCsv,
  filterSchoolLeads,
  getIsolatedSchoolLeads,
  registerSchoolByConfig,
  updateLeadStatusAndNote,
} from './pragya-engine';
import { getTestLeads, getTestSchools } from './test-fixtures';

test('Requirement 1 & Acceptance 1: दो स्कूल एक-दूसरे की लीड्स नहीं देख सकते (Strict Multi-Tenant Data Isolation)', () => {
  const now = new Date('2026-12-03T10:00:00.000Z');
  const allLeads = getTestLeads(now);

  // Test Alpha admin can ONLY fetch testalpha leads
  const alphaLeads = getIsolatedSchoolLeads(allLeads, 'testalpha', 'testalpha');
  assert.ok(alphaLeads.length > 0);
  assert.ok(alphaLeads.every((l) => l.schoolSubdomain === 'testalpha'));

  // Test Beta admin can ONLY fetch testbeta leads
  const betaLeads = getIsolatedSchoolLeads(allLeads, 'testbeta', 'testbeta');
  assert.ok(betaLeads.length > 0);
  assert.ok(betaLeads.every((l) => l.schoolSubdomain === 'testbeta'));

  // Cross-tenant read attempt throws TENANT_ISOLATION_VIOLATION
  assert.throws(
    () => getIsolatedSchoolLeads(allLeads, 'testalpha', 'testbeta'),
    /TENANT_ISOLATION_VIOLATION/
  );

  // Cross-tenant status update attempt throws TENANT_ISOLATION_VIOLATION
  const betaLeadId = betaLeads[0].id;
  assert.throws(
    () =>
      updateLeadStatusAndNote(allLeads, 'testalpha', betaLeadId, {
        status: 'CONTACTED',
        notes: 'Unauthorized cross-school attempt',
      }),
    /TENANT_ISOLATION_VIOLATION/
  );
});

test('Requirement 2 & 3: पब्लिक एडमिशन फॉर्म सबमिट करने पर लीड सेव हो, व्हाट्सएप नोटिफिकेशन बने और पैरेंट को रेफरेंस नंबर मिले', () => {
  const schools = getTestSchools();
  const alpha = schools[0];
  const now = new Date('2026-12-03T10:30:00.000Z');

  const lead = createAdmissionLead(
    alpha,
    {
      schoolSubdomain: 'testalpha',
      studentName: 'आरव शर्मा',
      parentName: 'राजेश शर्मा',
      phone: '9876543210',
      className: 'कक्षा 6 (Class 6)',
      message: 'प्रवेश प्रक्रिया की जानकारी चाहिए',
      now,
    },
    1001
  );

  assert.equal(lead.schoolSubdomain, 'testalpha');
  assert.equal(lead.status, 'NEW');
  // DB uuid column ke saath consistent: factory bhi valid UUID banata hai.
  assert.match(
    lead.id,
    /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i
  );
  assert.match(lead.referenceNumber, /^PM-TEST-\d{6}-\d{4}$/);
  assert.equal(lead.whatsappNotified, true);
  assert.ok(lead.whatsappUrl.includes('wa.me/919900000001'));
  assert.ok(lead.whatsappMessageText.includes('आरव शर्मा'));
  assert.ok(lead.whatsappMessageText.includes(lead.referenceNumber));
});

test('Requirement 4, 5, 6 & 7: एडमिन फ़िल्टर, सर्च, स्टेटस पाइपलाइन (New -> Contacted -> Visited -> Admitted -> Lost), नोट्स, डैशबोर्ड काउंट्स और CSV एक्सपोर्ट', () => {
  const now = new Date('2026-12-03T10:00:00.000Z');
  const schools = getTestSchools();
  const alpha = schools[0];
  let allLeads = getTestLeads(now);

  const alphaLeads = getIsolatedSchoolLeads(allLeads, 'testalpha', 'testalpha');

  // Filter by class
  const class6Leads = filterSchoolLeads(alphaLeads, {
    className: 'कक्षा 6 (Class 6)',
    now,
  });
  assert.equal(class6Leads.length, 1);
  assert.equal(class6Leads[0].studentName, 'Aarav Test (आरव टेस्ट)');

  // Search by phone
  const phoneMatched = filterSchoolLeads(alphaLeads, {
    searchQuery: '9822222222',
    now,
  });
  assert.equal(phoneMatched.length, 1);
  assert.equal(phoneMatched[0].studentName, 'Vihaan Test (विहान टेस्ट)');

  // Progress lead status through New -> Contacted -> Visited -> Admitted with free-text note
  const targetId = class6Leads[0].id;
  allLeads = updateLeadStatusAndNote(
    allLeads,
    'testalpha',
    targetId,
    { status: 'CONTACTED', notes: 'पैरेंट से फ़ोन पर बात हुई' },
    now
  );
  allLeads = updateLeadStatusAndNote(
    allLeads,
    'testalpha',
    targetId,
    { status: 'VISITED', notes: 'पैरेंट ने स्कूल विज़िट किया' },
    now
  );
  allLeads = updateLeadStatusAndNote(
    allLeads,
    'testalpha',
    targetId,
    { status: 'ADMITTED', notes: 'प्रवेश पूर्ण हुआ' },
    now
  );

  const updatedAlphaLeads = getIsolatedSchoolLeads(allLeads, 'testalpha', 'testalpha');
  const updatedTarget = updatedAlphaLeads.find((l) => l.id === targetId)!;
  assert.equal(updatedTarget.status, 'ADMITTED');
  assert.equal(updatedTarget.notes, 'प्रवेश पूर्ण हुआ');

  // Dashboard counts: Today, This Week, By Class, By Status
  const counts = computeDashboardCounts(updatedAlphaLeads, alpha.classes, now);
  assert.equal(counts.totalCount, 5);
  assert.equal(counts.todayCount, 2);
  assert.equal(counts.thisWeekCount, 4);
  assert.equal(counts.byStatus.ADMITTED, 2);
  assert.equal(counts.byClass['कक्षा 6 (Class 6)'], 1);

  // CSV Export
  const csv = exportLeadsToCsv(updatedAlphaLeads, 'hi');
  assert.ok(csv.startsWith('\uFEFF'));
  assert.ok(csv.includes('रेफरेंस नंबर'));
  assert.ok(csv.includes('PM-TEST-261203-1001'));
});

test('CSV formula injection: =, @, + jaise prefix wale cells par single-quote lagta hai, plain cell par nahi', () => {
  const now = new Date('2026-12-03T10:00:00.000Z');
  const [base] = getTestLeads(now);
  const dangerous: typeof base = {
    ...base,
    studentName: '=2+5',
    parentName: '  @SUM(A1:A10)',
    phone: '+919876543210',
    message: '@2+5',
    notes: 'सामान्य नोट, कोई ख़तरा नहीं',
  };

  const csv = exportLeadsToCsv([dangerous], 'en');

  // Khatarnak cells `'` prefix ke saath (quoted CSV cell ke andar).
  assert.ok(csv.includes(`"'=2+5"`), csv);
  assert.ok(csv.includes(`"'  @SUM(A1:A10)"`), csv);
  assert.ok(csv.includes(`"'+919876543210"`), csv);
  assert.ok(csv.includes(`"'@2+5"`), csv);
  // Plain cell par koi prefix nahi.
  assert.ok(csv.includes('"सामान्य नोट, कोई ख़तरा नहीं"'), csv);
  assert.ok(!csv.includes(`"'सामान्य`), csv);
});

test('Requirement 8, 9 & Acceptance 2: नया स्कूल केवल कॉन्फ़िगरेशन द्वारा सेट अप किया जा सकता है (कोई कोड चेंज नहीं) और प्रति स्कूल फीचर ऑन/ऑफ', () => {
  const schools = getTestSchools();
  const updatedSchools = registerSchoolByConfig(schools, {
    subdomain: 'testdelta',
    displayNameHi: 'टेस्ट डेल्टा पब्लिक स्कूल',
    displayNameEn: 'Test Delta Public School',
    cityHi: 'पटना, बिहार',
    cityEn: 'Patna, Bihar',
    whatsappNumber: '919900000099',
    classes: ['नर्सरी', 'कक्षा 1', 'कक्षा 2'],
    visibleFields: {
      parentName: false,
      message: false,
    },
    features: {
      admissionInquiry: true,
      whatsappNotification: true,
      referenceStatusLookup: true,
    },
  });

  assert.equal(updatedSchools.length, schools.length + 1);
  const delta = updatedSchools.find((s) => s.subdomain === 'testdelta')!;
  assert.ok(delta);

  // Submit lead to newly configured school without parentName or message since visibleFields hid them
  const lead = createAdmissionLead(delta, {
    schoolSubdomain: 'testdelta',
    studentName: 'आर्यन कुमार',
    phone: '9123456780',
    className: 'कक्षा 1',
  });
  assert.equal(lead.schoolSubdomain, 'testdelta');

  // When admissionInquiry feature flag is toggled OFF for that school, submissions are blocked
  const disabledDelta = {
    ...delta,
    features: { ...delta.features, admissionInquiry: false },
  };
  assert.throws(
    () =>
      createAdmissionLead(disabledDelta, {
        schoolSubdomain: 'testdelta',
        studentName: 'आर्यन कुमार',
        phone: '9123456780',
        className: 'कक्षा 1',
      }),
    /FEATURE_DISABLED/
  );
});
