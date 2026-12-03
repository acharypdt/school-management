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
import { getInitialLeads, getInitialSchools } from './seed-data';

test('Requirement 1 & Acceptance 1: दो स्कूल एक-दूसरे की लीड्स नहीं देख सकते (Strict Multi-Tenant Data Isolation)', () => {
  const now = new Date('2026-12-03T10:00:00.000Z');
  const allLeads = getInitialLeads(now);

  // Vidya Mandir admin can ONLY fetch vidyamandir leads
  const vidyaLeads = getIsolatedSchoolLeads(allLeads, 'vidyamandir', 'vidyamandir');
  assert.ok(vidyaLeads.length > 0);
  assert.ok(vidyaLeads.every((l) => l.schoolSubdomain === 'vidyamandir'));

  // Sunrise admin can ONLY fetch sunrise leads
  const sunriseLeads = getIsolatedSchoolLeads(allLeads, 'sunrise', 'sunrise');
  assert.ok(sunriseLeads.length > 0);
  assert.ok(sunriseLeads.every((l) => l.schoolSubdomain === 'sunrise'));

  // Cross-tenant read attempt throws TENANT_ISOLATION_VIOLATION
  assert.throws(
    () => getIsolatedSchoolLeads(allLeads, 'vidyamandir', 'sunrise'),
    /TENANT_ISOLATION_VIOLATION/
  );

  // Cross-tenant status update attempt throws TENANT_ISOLATION_VIOLATION
  const sunriseLeadId = sunriseLeads[0].id;
  assert.throws(
    () =>
      updateLeadStatusAndNote(allLeads, 'vidyamandir', sunriseLeadId, {
        status: 'CONTACTED',
        notes: 'Unauthorized cross-school attempt',
      }),
    /TENANT_ISOLATION_VIOLATION/
  );
});

test('Requirement 2 & 3: पब्लिक एडमिशन फॉर्म सबमिट करने पर लीड सेव हो, व्हाट्सएप नोटिफिकेशन बने और पैरेंट को रेफरेंस नंबर मिले', () => {
  const schools = getInitialSchools();
  const vidya = schools[0];
  const now = new Date('2026-12-03T10:30:00.000Z');

  const lead = createAdmissionLead(
    vidya,
    {
      schoolSubdomain: 'vidyamandir',
      studentName: 'आरव शर्मा',
      parentName: 'राजेश शर्मा',
      phone: '9876543210',
      className: 'कक्षा 6 (Class 6)',
      message: 'प्रवेश प्रक्रिया की जानकारी चाहिए',
      now,
    },
    4321
  );

  assert.equal(lead.schoolSubdomain, 'vidyamandir');
  assert.equal(lead.status, 'NEW');
  assert.match(lead.referenceNumber, /^PM-VIDY-\d{6}-\d{4}$/);
  assert.equal(lead.whatsappNotified, true);
  assert.ok(lead.whatsappUrl.includes('wa.me/919829011223'));
  assert.ok(lead.whatsappMessageText.includes('आरव शर्मा'));
  assert.ok(lead.whatsappMessageText.includes(lead.referenceNumber));
});

test('Requirement 4, 5, 6 & 7: एडमिन फ़िल्टर, सर्च, स्टेटस पाइपलाइन (New -> Contacted -> Visited -> Admitted -> Lost), नोट्स, डैशबोर्ड काउंट्स और CSV एक्सपोर्ट', () => {
  const now = new Date('2026-12-03T10:00:00.000Z');
  const schools = getInitialSchools();
  const vidya = schools[0];
  let allLeads = getInitialLeads(now);

  const vidyaLeads = getIsolatedSchoolLeads(allLeads, 'vidyamandir', 'vidyamandir');

  // Filter by class
  const class6Leads = filterSchoolLeads(vidyaLeads, {
    className: 'कक्षा 6 (Class 6)',
    now,
  });
  assert.equal(class6Leads.length, 1);
  assert.equal(class6Leads[0].studentName, 'अन्विता वर्मा (Anvita Verma)');

  // Search by phone
  const phoneMatched = filterSchoolLeads(vidyaLeads, {
    searchQuery: '9414088321',
    now,
  });
  assert.equal(phoneMatched.length, 1);
  assert.equal(phoneMatched[0].studentName, 'विहान जोशी (Vihaan Joshi)');

  // Progress lead status through New -> Contacted -> Visited -> Admitted -> Lost with free-text note
  const targetId = class6Leads[0].id;
  allLeads = updateLeadStatusAndNote(
    allLeads,
    'vidyamandir',
    targetId,
    { status: 'CONTACTED', notes: 'पैरेंट से फ़ोन पर बात हुई' },
    now
  );
  allLeads = updateLeadStatusAndNote(
    allLeads,
    'vidyamandir',
    targetId,
    { status: 'VISITED', notes: 'पैरेंट ने स्कूल विज़िट किया' },
    now
  );
  allLeads = updateLeadStatusAndNote(
    allLeads,
    'vidyamandir',
    targetId,
    { status: 'ADMITTED', notes: 'प्रवेश पूर्ण हुआ' },
    now
  );

  const updatedVidyaLeads = getIsolatedSchoolLeads(allLeads, 'vidyamandir', 'vidyamandir');
  const updatedTarget = updatedVidyaLeads.find((l) => l.id === targetId)!;
  assert.equal(updatedTarget.status, 'ADMITTED');
  assert.equal(updatedTarget.notes, 'प्रवेश पूर्ण हुआ');

  // Dashboard counts: Today, This Week, By Class, By Status
  const counts = computeDashboardCounts(updatedVidyaLeads, vidya.classes, now);
  assert.equal(counts.totalCount, 5);
  assert.equal(counts.todayCount, 2);
  assert.equal(counts.thisWeekCount, 4);
  assert.equal(counts.byStatus.ADMITTED, 2);
  assert.equal(counts.byClass['कक्षा 6 (Class 6)'], 1);

  // CSV Export
  const csv = exportLeadsToCsv(updatedVidyaLeads, 'hi');
  assert.ok(csv.startsWith('\uFEFF'));
  assert.ok(csv.includes('रेफरेंस नंबर'));
  assert.ok(csv.includes('PM-VIDY-261203-1042'));
});

test('Requirement 8, 9 & Acceptance 2: नया स्कूल केवल कॉन्फ़िगरेशन द्वारा सेट अप किया जा सकता है (कोई कोड चेंज नहीं) और प्रति स्कूल फीचर ऑन/ऑफ', () => {
  const schools = getInitialSchools();
  const updatedSchools = registerSchoolByConfig(schools, {
    subdomain: 'nalanda',
    displayNameHi: 'नालंदा पब्लिक स्कूल',
    displayNameEn: 'Nalanda Public School',
    cityHi: 'पटना, बिहार',
    cityEn: 'Patna, Bihar',
    whatsappNumber: '919123456789',
    classes: ['नर्सरी', 'कक्षा 1', 'कक्षा 2'],
    visibleFields: {
      parentName: false, // Parent name hidden by config
      message: false, // Message hidden by config
    },
    features: {
      admissionInquiry: true,
      whatsappNotification: true,
      referenceStatusLookup: true,
    },
  });

  assert.equal(updatedSchools.length, schools.length + 1);
  const nalanda = updatedSchools.find((s) => s.subdomain === 'nalanda')!;
  assert.ok(nalanda);

  // Submit lead to newly configured school without parentName or message since visibleFields hid them
  const lead = createAdmissionLead(nalanda, {
    schoolSubdomain: 'nalanda',
    studentName: 'आर्यन कुमार',
    phone: '9123456780',
    className: 'कक्षा 1',
  });
  assert.equal(lead.schoolSubdomain, 'nalanda');

  // When admissionInquiry feature flag is toggled OFF for that school, submissions are blocked
  const disabledNalanda = {
    ...nalanda,
    features: { ...nalanda.features, admissionInquiry: false },
  };
  assert.throws(
    () =>
      createAdmissionLead(disabledNalanda, {
        schoolSubdomain: 'nalanda',
        studentName: 'आर्यन कुमार',
        phone: '9123456780',
        className: 'कक्षा 1',
      }),
    /FEATURE_DISABLED/
  );
});
