import { AdmissionLead, SchoolConfig } from './tenant-rules';
import { buildSchoolWhatsAppNotification } from './pragya-engine';

/**
 * TEST-ONLY synthetic fixtures.
 *
 * These fictional schools/leads exist solely for unit & API tests. They are
 * deliberately NOT exported from the package index, so they never ship in the
 * production web or API bundles. Never import this file from app code.
 */
export function getTestSchools(): SchoolConfig[] {
  return [
    {
      subdomain: 'testalpha',
      displayNameHi: 'टेस्ट अल्फा पब्लिक स्कूल',
      displayNameEn: 'Test Alpha Public School',
      cityHi: 'इंदौर, मध्य प्रदेश',
      cityEn: 'Indore, Madhya Pradesh',
      whatsappNumber: '919900000001',
      adminPin: 'AlphaPass123',
      adminEmail: 'principal@testalpha.example.com',
      classes: [
        'नर्सरी (Nursery)',
        'केजी (KG)',
        'कक्षा 1 (Class 1)',
        'कक्षा 3 (Class 3)',
        'कक्षा 6 (Class 6)',
        'कक्षा 9 (Class 9)',
        'कक्षा 11 - विज्ञान (Class 11 Science)',
      ],
      visibleFields: {
        studentName: true,
        parentName: true,
        phone: true,
        className: true,
        message: true,
      },
      features: {
        admissionInquiry: true,
        whatsappNotification: true,
        referenceStatusLookup: true,
      },
      createdAt: '2026-01-10T09:00:00.000Z',
    },
    {
      subdomain: 'testbeta',
      displayNameHi: 'टेस्ट बीटा एकेडमी',
      displayNameEn: 'Test Beta Academy',
      cityHi: 'भोपाल, मध्य प्रदेश',
      cityEn: 'Bhopal, Madhya Pradesh',
      whatsappNumber: '919900000002',
      adminPin: 'BetaPass123',
      adminEmail: 'admin@testbeta.example.com',
      classes: [
        'प्लेग्रुप (Playgroup)',
        'कक्षा 1 (Class 1)',
        'कक्षा 5 (Class 5)',
        'कक्षा 8 (Class 8)',
        'कक्षा 10 (Class 10)',
        'कक्षा 11 - कॉमर्स (Class 11 Commerce)',
      ],
      visibleFields: {
        studentName: true,
        parentName: true,
        phone: true,
        className: true,
        message: true,
      },
      features: {
        admissionInquiry: true,
        whatsappNotification: true,
        referenceStatusLookup: true,
      },
      createdAt: '2026-01-15T09:00:00.000Z',
    },
    {
      subdomain: 'testgamma',
      displayNameHi: 'टेस्ट गामा विद्यापीठ',
      displayNameEn: 'Test Gamma Vidyapeeth',
      cityHi: 'लखनऊ, उत्तर प्रदेश',
      cityEn: 'Lucknow, Uttar Pradesh',
      whatsappNumber: '919900000003',
      adminPin: 'GammaPass123',
      adminEmail: 'principal@testgamma.example.com',
      classes: [
        'नर्सरी (Nursery)',
        'कक्षा 1 (Class 1)',
        'कक्षा 4 (Class 4)',
        'कक्षा 7 (Class 7)',
        'कक्षा 9 (Class 9)',
      ],
      visibleFields: {
        studentName: true,
        parentName: true,
        phone: true,
        className: true,
        message: false,
      },
      features: {
        admissionInquiry: true,
        whatsappNotification: true,
        referenceStatusLookup: true,
      },
      createdAt: '2026-02-01T09:00:00.000Z',
    },
  ];
}

export function getTestLeads(now: Date = new Date()): AdmissionLead[] {
  const schools = getTestSchools();
  const alpha = schools[0];
  const beta = schools[1];
  const gamma = schools[2];

  const todayIso = now.toISOString();
  const yesterday = new Date(now.getTime() - 1 * 24 * 60 * 60 * 1000).toISOString();
  const threeDaysAgo = new Date(now.getTime() - 3 * 24 * 60 * 60 * 1000).toISOString();
  const fiveDaysAgo = new Date(now.getTime() - 5 * 24 * 60 * 60 * 1000).toISOString();
  const tenDaysAgo = new Date(now.getTime() - 10 * 24 * 60 * 60 * 1000).toISOString();

  const rawSeeds: Array<{
    id: string;
    referenceNumber: string;
    school: SchoolConfig;
    studentName: string;
    parentName: string;
    phone: string;
    className: string;
    message: string;
    status: AdmissionLead['status'];
    notes: string;
    createdAt: string;
  }> = [
    {
      id: '00000000-0000-4000-8000-000000000101',
      referenceNumber: 'PM-TEST-261203-1001',
      school: alpha,
      studentName: 'Aarav Test (आरव टेस्ट)',
      parentName: 'Ramesh Test (रमेश टेस्ट)',
      phone: '9811111111',
      className: 'कक्षा 6 (Class 6)',
      message: 'Test inquiry about the admission process.',
      status: 'NEW',
      notes: 'Test note: call in the afternoon.',
      createdAt: todayIso,
    },
    {
      id: '00000000-0000-4000-8000-000000000102',
      referenceNumber: 'PM-TEST-261203-1002',
      school: alpha,
      studentName: 'Vihaan Test (विहान टेस्ट)',
      parentName: 'Kavita Test (कविता टेस्ट)',
      phone: '9822222222',
      className: 'नर्सरी (Nursery)',
      message: 'Test inquiry about age criteria and documents.',
      status: 'CONTACTED',
      notes: 'Test note: campus visit planned for Saturday.',
      createdAt: todayIso,
    },
    {
      id: '00000000-0000-4000-8000-000000000103',
      referenceNumber: 'PM-TEST-261202-1003',
      school: alpha,
      studentName: 'Priyanshu Test (प्रियांशु टेस्ट)',
      parentName: 'Mahendra Test (महेंद्र टेस्ट)',
      phone: '9833333333',
      className: 'कक्षा 11 - विज्ञान (Class 11 Science)',
      message: 'Test inquiry for the science stream.',
      status: 'VISITED',
      notes: 'Test note: campus visit completed.',
      createdAt: yesterday,
    },
    {
      id: '00000000-0000-4000-8000-000000000104',
      referenceNumber: 'PM-TEST-261130-1004',
      school: alpha,
      studentName: 'Saumya Test (सौम्या टेस्ट)',
      parentName: 'Sanjay Test (संजय टेस्ट)',
      phone: '9844444444',
      className: 'कक्षा 1 (Class 1)',
      message: 'Test inquiry about form submission time.',
      status: 'ADMITTED',
      notes: 'Test note: documents verified.',
      createdAt: threeDaysAgo,
    },
    {
      id: '00000000-0000-4000-8000-000000000105',
      referenceNumber: 'PM-TEST-261124-1005',
      school: alpha,
      studentName: 'Rohan Test (रोहन टेस्ट)',
      parentName: 'Kamlesh Test (कमलेश टेस्ट)',
      phone: '9855555555',
      className: 'कक्षा 9 (Class 9)',
      message: 'Test inquiry about transfer certificate.',
      status: 'LOST',
      notes: 'Test note: family relocated.',
      createdAt: tenDaysAgo,
    },
    {
      id: '00000000-0000-4000-8000-000000000201',
      referenceNumber: 'PM-TEST-261203-2001',
      school: beta,
      studentName: 'Aditya Test (आदित्य टेस्ट)',
      parentName: 'Alok Test (आलोक टेस्ट)',
      phone: '9866666666',
      className: 'कक्षा 5 (Class 5)',
      message: 'Test inquiry about seat availability.',
      status: 'NEW',
      notes: 'Test note: assigned to a counsellor.',
      createdAt: todayIso,
    },
    {
      id: '00000000-0000-4000-8000-000000000202',
      referenceNumber: 'PM-TEST-261128-2002',
      school: beta,
      studentName: 'Ishita Test (इशिता टेस्ट)',
      parentName: 'Neeraj Test (नीरज टेस्ट)',
      phone: '9877777777',
      className: 'कक्षा 11 - कॉमर्स (Class 11 Commerce)',
      message: 'Test inquiry about commerce counselling.',
      status: 'ADMITTED',
      notes: 'Test note: admission completed.',
      createdAt: fiveDaysAgo,
    },
    {
      id: '00000000-0000-4000-8000-000000000301',
      referenceNumber: 'PM-TEST-261203-3001',
      school: gamma,
      studentName: 'Rudransh Test (रुद्रांश टेस्ट)',
      parentName: 'Abhishek Test (अभिषेक टेस्ट)',
      phone: '9888888888',
      className: 'कक्षा 4 (Class 4)',
      message: '',
      status: 'VISITED',
      notes: 'Test note: parent visited the school.',
      createdAt: todayIso,
    },
  ];

  return rawSeeds.map((item) => {
    const wa = buildSchoolWhatsAppNotification(item.school, {
      referenceNumber: item.referenceNumber,
      studentName: item.studentName,
      parentName: item.parentName,
      phone: item.phone,
      className: item.className,
      message: item.message,
    });

    return {
      id: item.id,
      referenceNumber: item.referenceNumber,
      schoolSubdomain: item.school.subdomain,
      studentName: item.studentName,
      parentName: item.parentName,
      phone: item.phone,
      className: item.className,
      message: item.message,
      status: item.status,
      notes: item.notes,
      whatsappNotified: true,
      whatsappMessageText: wa.messageText,
      whatsappUrl: wa.whatsappUrl,
      consentAt: item.createdAt,
      version: 0,
      createdAt: item.createdAt,
      updatedAt: item.createdAt,
    };
  });
}
