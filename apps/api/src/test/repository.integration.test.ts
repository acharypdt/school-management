import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { eq } from 'drizzle-orm';
import type {
  AdmissionLead,
  AttendanceRecord,
  SchoolAnnouncement,
  SchoolExam,
  SchoolFeeStructure,
  SchoolLesson,
  SchoolParent,
  SchoolStaffMember,
  SchoolStudent,
  StudentResult,
} from '@pragya/shared';
import {
  AnnouncementConflictError,
  DuplicateAdmissionError,
  DuplicateFeeStructureError,
  DuplicateReferenceError,
  DuplicateStaffCodeError,
  DuplicatePhoneError,
  ExamConflictError,
  FeeStructureConflictError,
  LeadConflictError,
  LessonConflictError,
  ParentConflictError,
  StaffConflictError,
  StudentConflictError,
  toSchoolConfig,
  type CreateSchoolRecordInput,
  type LeadPageQuery,
} from '../db/repository';
import { auditLogs, leads, schools, staffMembers, students } from '../db/schema';
import { createTestRepository, type TestRepository } from './pglite';

const baseSchool: CreateSchoolRecordInput = {
  subdomain: 'testalpha',
  displayNameHi: 'टेस्ट अल्फा स्कूल',
  displayNameEn: 'Test Alpha School',
  cityHi: 'इंदौर',
  cityEn: 'Indore',
  whatsappNumber: '919900000001',
  adminPinHash: 'legacy-pin-hash',
  adminPasswordHash: 'password-hash',
  adminEmail: 'Principal@TestAlpha.Example.com',
  classes: ['Class 1', 'Class 2'],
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
};

function makeLead(
  overrides: Partial<AdmissionLead> & {
    referenceNumber: string;
    schoolSubdomain: string;
    createdAt: string;
  }
): AdmissionLead {
  return {
    id: crypto.randomUUID(),
    studentName: 'Student',
    parentName: 'Parent',
    phone: '9876543210',
    className: 'Class 1',
    message: '',
    status: 'NEW',
    notes: '',
    whatsappNotified: false,
    whatsappMessageText: '',
    whatsappUrl: '',
    consentAt: null,
    version: 0,
    updatedAt: overrides.createdAt,
    ...overrides,
  };
}

function makeStudent(
  overrides: Partial<SchoolStudent> & { admissionNo: string; schoolSubdomain: string }
): SchoolStudent {
  const now = '2026-06-15T08:00:00.000Z';
  return {
    id: crypto.randomUUID(),
    leadId: null,
    referenceNumber: null,
    studentName: 'Aarav Student',
    parentName: 'Rajesh Parent',
    phone: '9876543210',
    className: 'Class 1',
    status: 'ACTIVE',
    dateOfBirth: '2015-05-20',
    gender: 'MALE',
    address: '',
    bloodGroup: 'O+',
    notes: '',
    version: 0,
    enrolledAt: now,
    createdAt: now,
    updatedAt: now,
    ...overrides,
  };
}

function makeResultInput(
  overrides: Partial<Omit<StudentResult, 'percentage' | 'grade'>> & {
    schoolSubdomain: string;
    studentId: string;
  }
): Omit<StudentResult, 'percentage' | 'grade'> {
  const now = '2026-06-16T08:00:00.000Z';
  return {
    id: crypto.randomUUID(),
    examId: null,
    subject: 'गणित (Maths)',
    examName: 'Half Yearly',
    term: 'Term 1',
    marksObtained: 85,
    maxMarks: 100,
    notes: '',
    recordedAt: now,
    createdAt: now,
    updatedAt: now,
    ...overrides,
  };
}

function makeAttendance(
  overrides: Partial<AttendanceRecord> & {
    schoolSubdomain: string;
    studentId: string;
    date: string;
  }
): AttendanceRecord {
  const now = '2026-06-16T08:00:00.000Z';
  return {
    id: crypto.randomUUID(),
    status: 'PRESENT',
    notes: '',
    recordedBy: 'admin:testalpha',
    createdAt: now,
    updatedAt: now,
    ...overrides,
  };
}

function makeAnnouncement(
  overrides: Partial<SchoolAnnouncement> & { schoolSubdomain: string; title: string }
): SchoolAnnouncement {
  const now = '2026-06-15T08:00:00.000Z';
  return {
    id: crypto.randomUUID(),
    body: 'सूचना विवरण',
    audience: 'ALL',
    className: null,
    pinned: false,
    publishedAt: now,
    expiresAt: null,
    createdBy: 'admin:testalpha',
    version: 0,
    createdAt: now,
    updatedAt: now,
    ...overrides,
  };
}

function makeStaff(
  overrides: Partial<SchoolStaffMember> & { schoolSubdomain: string; staffCode: string }
): SchoolStaffMember {
  const now = '2026-06-15T08:00:00.000Z';
  return {
    id: crypto.randomUUID(),
    fullName: 'Sunita Sharma',
    designation: 'शिक्षक (Teacher)',
    staffType: 'TEACHING',
    phone: '9876543210',
    email: null,
    qualification: null,
    subjectsTaught: ['गणित (Maths)'],
    classesAssigned: ['Class 1'],
    dateOfBirth: null,
    joinedAt: '2026-06-01',
    status: 'ACTIVE',
    notes: '',
    version: 0,
    createdAt: now,
    updatedAt: now,
    ...overrides,
  };
}

function makeExam(
  overrides: Partial<SchoolExam> & { schoolSubdomain: string; title: string }
): SchoolExam {
  const now = '2026-06-15T08:00:00.000Z';
  return {
    id: crypto.randomUUID(),
    examType: 'EXAM',
    className: 'Class 1',
    term: 'Term 1',
    examDate: '2026-06-20',
    maxMarks: 100,
    notes: '',
    version: 0,
    createdAt: now,
    updatedAt: now,
    ...overrides,
  };
}

function makeLesson(
  overrides: Partial<SchoolLesson> & { schoolSubdomain: string; className: string }
): SchoolLesson {
  const now = '2026-06-15T08:00:00.000Z';
  return {
    id: crypto.randomUUID(),
    subject: 'गणित (Maths)',
    teacherId: null,
    day: 'MONDAY',
    startTime: '09:00',
    endTime: '09:45',
    period: 1,
    room: '',
    notes: '',
    version: 0,
    createdAt: now,
    updatedAt: now,
    ...overrides,
  };
}

function makeParent(
  overrides: Partial<SchoolParent> & { schoolSubdomain: string; phone: string }
): SchoolParent {
  const now = '2026-06-15T08:00:00.000Z';
  return {
    id: crypto.randomUUID(),
    fullName: 'Rajesh Sharma',
    relation: 'पिता',
    email: null,
    address: '',
    notes: '',
    version: 0,
    createdAt: now,
    updatedAt: now,
    ...overrides,
  };
}

let ctx: TestRepository;

beforeEach(async () => {
  ctx = await createTestRepository();
});

afterEach(async () => {
  await ctx.close();
});

describe('DrizzleRepository — schools', () => {
  it('creates, normalizes, lists and looks up schools against real SQL', async () => {
    const { repository } = ctx;
    const created = await repository.createSchool(baseSchool);

    expect(created.subdomain).toBe('testalpha');
    expect(created.adminEmail).toBe('principal@testalpha.example.com');
    expect(created.adminPasswordHash).toBe('password-hash');
    expect(created.failedLoginAttempts).toBe(0);
    expect(created.lockedUntil).toBeNull();
    expect(created.createdAt).toBe('2026-01-10T09:00:00.000Z');

    const beta = await repository.createSchool({
      ...baseSchool,
      subdomain: 'testbeta',
      adminEmail: 'admin@testbeta.example.com',
      createdAt: '2026-01-15T09:00:00.000Z',
    });

    const schools = await repository.listSchools();
    expect(schools.map((school) => school.subdomain)).toEqual(['testalpha', 'testbeta']);

    expect((await repository.getSchool('  TeStAlPhA '))?.id).toBe(created.id);
    expect(await repository.getSchool('unknown')).toBeNull();
    expect((await repository.getSchoolByEmail('  PRINCIPAL@TESTALPHA.EXAMPLE.COM '))?.id).toBe(
      created.id
    );

    const updated = await repository.updateSchool('testalpha', {
      displayNameHi: 'नया नाम',
      displayNameEn: 'New Name',
      cityHi: 'भोपाल',
      cityEn: 'Bhopal',
      whatsappNumber: '919900000009',
      classes: ['Class 3'],
      visibleFields: baseSchool.visibleFields,
      features: { ...baseSchool.features, whatsappNotification: false },
      updatedAt: '2026-02-01T00:00:00.000Z',
    });
    expect(updated?.displayNameEn).toBe('New Name');
    expect(updated?.createdAt).toBe('2026-01-10T09:00:00.000Z');
    expect(updated?.features.whatsappNotification).toBe(false);
    expect(await repository.updateSchool('missing', {
      displayNameHi: 'x',
      displayNameEn: 'x',
      cityHi: 'x',
      cityEn: 'x',
      whatsappNumber: '919900000000',
      classes: [],
      visibleFields: baseSchool.visibleFields,
      features: baseSchool.features,
      updatedAt: '2026-02-01T00:00:00.000Z',
    })).toBeNull();

    // Unique constraints real DB par enforce hote hain (fake repo ke bharose nahi).
    await expect(repository.createSchool(baseSchool)).rejects.toThrow();
    await expect(
      repository.createSchool({
        ...baseSchool,
        subdomain: 'another',
      })
    ).rejects.toThrow();

    // Legacy PIN field domain model me sirf non-empty marker ke roop me jata hai.
    const config = toSchoolConfig(created);
    expect(config.adminPin).toBe('legacy-pin-hash');
    expect(config.adminEmail).toBe('principal@testalpha.example.com');
    expect(updated?.id).toBe(created.id);
    expect(beta.subdomain).toBe('testbeta');
    expect(await repository.ping()).toBe(true);
  });
});

describe('DrizzleRepository — leads', () => {
  beforeEach(async () => {
    await ctx.repository.createSchool(baseSchool);
    await ctx.repository.createSchool({
      ...baseSchool,
      subdomain: 'testbeta',
      adminEmail: 'admin@testbeta.example.com',
    });
  });

  it('creates leads, maps duplicate references, and isolates tenants', async () => {
    const { repository } = ctx;
    const alphaLead = makeLead({
      referenceNumber: 'PM-ALPH-260615-1001',
      schoolSubdomain: 'testalpha',
      createdAt: '2026-06-15T08:00:00.000Z',
      studentName: 'Aarav',
    });
    const betaLead = makeLead({
      referenceNumber: 'PM-BETA-260615-2001',
      schoolSubdomain: 'testbeta',
      createdAt: '2026-06-15T08:00:00.000Z',
      studentName: 'Beta Student',
    });

    const savedAlpha = await repository.createLead(alphaLead);
    const savedBeta = await repository.createLead(betaLead);
    expect(savedAlpha.referenceNumber).toBe(alphaLead.referenceNumber);
    expect(savedAlpha.schoolSubdomain).toBe('testalpha');
    // DB hi authoritative id deta hai (shared factory ka id column me nahi jata).
    expect(savedAlpha.id).toMatch(/^[0-9a-f-]{36}$/i);
    expect(savedBeta.schoolSubdomain).toBe('testbeta');

    const alphaLeads = await repository.listLeads('testalpha');
    expect(alphaLeads.map((lead) => lead.id)).toEqual([savedAlpha.id]);

    await expect(repository.createLead(alphaLead)).rejects.toBeInstanceOf(DuplicateReferenceError);
    await expect(
      repository.createLead({
        ...alphaLead,
        id: crypto.randomUUID(),
        referenceNumber: 'pm-alph-260615-1001'.toUpperCase(),
      })
    ).rejects.toBeInstanceOf(DuplicateReferenceError);

    // Reference lookup case-insensitive aur tenant-scoped hai.
    expect(
      (await repository.findLeadByReference('testalpha', ' pm-alph-260615-1001 '))?.id
    ).toBe(savedAlpha.id);
    expect(await repository.findLeadByReference('testbeta', 'PM-ALPH-260615-1001')).toBeNull();
  });

  it('filters, searches, paginates and counts at SQL level', async () => {
    const { repository } = ctx;
    const now = new Date(2026, 5, 15, 12, 0, 0); // local noon, 15 June 2026
    const todayIso = new Date(2026, 5, 15, 9, 0, 0).toISOString();
    const yesterdayIso = new Date(2026, 5, 14, 9, 0, 0).toISOString();
    const oldIso = new Date(2026, 5, 1, 9, 0, 0).toISOString();

    const today = makeLead({
      referenceNumber: 'PM-ALPH-260615-1001',
      schoolSubdomain: 'testalpha',
      studentName: '100% Scholar',
      parentName: 'Anita',
      phone: '9000000001',
      className: 'Class 1',
      status: 'NEW',
      createdAt: todayIso,
    });
    const yesterday = makeLead({
      referenceNumber: 'PM-ALPH-260614-1002',
      schoolSubdomain: 'testalpha',
      studentName: 'Aarav',
      parentName: 'Bhavna',
      phone: '9000000002',
      className: 'Class 1',
      status: 'CONTACTED',
      createdAt: yesterdayIso,
    });
    const old = makeLead({
      referenceNumber: 'PM-ALPH-260601-1003',
      schoolSubdomain: 'testalpha',
      studentName: 'Meera_Test',
      parentName: 'Chandra',
      phone: '9000000003',
      className: 'Class 2',
      status: 'ADMITTED',
      createdAt: oldIso,
    });
    const otherTenant = makeLead({
      referenceNumber: 'PM-BETA-260615-2001',
      schoolSubdomain: 'testbeta',
      studentName: '6543210',
      className: 'Class 1',
      createdAt: todayIso,
    });

    const savedToday = await repository.createLead(today);
    const savedYesterday = await repository.createLead(yesterday);
    const savedOld = await repository.createLead(old);
    await repository.createLead(otherTenant);

    const page = (query: Partial<LeadPageQuery> = {}) =>
      repository.listLeadsPage('testalpha', {
        ...{ limit: 50, offset: 0, now },
        ...query,
      });

    expect((await page({})).leads.map((lead) => lead.id)).toEqual([
      savedToday.id,
      savedYesterday.id,
      savedOld.id,
    ]);
    expect((await page({})).totalCount).toBe(3);

    expect((await page({ className: 'Class 1' })).totalCount).toBe(2);
    expect((await page({ status: 'CONTACTED' })).leads.map((lead) => lead.id)).toEqual([
      savedYesterday.id,
    ]);
    expect((await page({ dateRange: 'TODAY' })).leads.map((lead) => lead.id)).toEqual([savedToday.id]);
    expect((await page({ dateRange: 'THIS_WEEK' })).leads.map((lead) => lead.id)).toEqual([
      savedToday.id,
      savedYesterday.id,
    ]);
    expect((await page({ dateRange: '2026-06-14' })).leads.map((lead) => lead.id)).toEqual([
      savedYesterday.id,
    ]);

    // LIKE escaping: '%' aur '_' literal match karein, wildcard ban kar sab na aayein.
    expect((await page({ searchQuery: '%' })).leads.map((lead) => lead.id)).toEqual([savedToday.id]);
    expect((await page({ searchQuery: '_' })).leads.map((lead) => lead.id)).toEqual([savedOld.id]);
    expect((await page({ searchQuery: 'AARAV' })).leads.map((lead) => lead.id)).toEqual([
      savedYesterday.id,
    ]);
    expect((await page({ searchQuery: '9000000002' })).leads.map((lead) => lead.id)).toEqual([
      savedYesterday.id,
    ]);
    expect((await page({ searchQuery: '1002' })).leads.map((lead) => lead.id)).toEqual([
      savedYesterday.id,
    ]);

    const paged = await page({ limit: 1, offset: 1 });
    expect(paged.leads.map((lead) => lead.id)).toEqual([savedYesterday.id]);
    expect(paged.totalCount).toBe(3);

    // limit/offset clamp: limit 0 -> 1, negative offset -> 0.
    const clamped = await page({ limit: 0, offset: -5 });
    expect(clamped.leads.map((lead) => lead.id)).toEqual([savedToday.id]);

    const counts = await repository.getDashboardCounts(
      'testalpha',
      ['Class 1', 'Class 2', 'Class 3'],
      now
    );
    expect(counts).toEqual({
      totalCount: 3,
      todayCount: 1,
      thisWeekCount: 2,
      byClass: { 'Class 1': 2, 'Class 2': 1, 'Class 3': 0 },
      byStatus: { NEW: 1, CONTACTED: 1, VISITED: 0, ADMITTED: 1, LOST: 0 },
    });
  });

  it('updates leads, rejects cross-tenant writes and handles malformed ids', async () => {
    const { repository } = ctx;
    const lead = makeLead({
      referenceNumber: 'PM-ALPH-260615-1001',
      schoolSubdomain: 'testalpha',
      createdAt: '2026-06-15T08:00:00.000Z',
    });
    const saved = await repository.createLead(lead);

    const updated = await repository.updateLead('testalpha', saved.id, {
      status: 'ADMITTED',
      notes: 'Documents verified',
      updatedAt: '2026-06-16T08:00:00.000Z',
    });
    expect(updated?.status).toBe('ADMITTED');
    expect(updated?.notes).toBe('Documents verified');
    expect(updated?.updatedAt).toBe('2026-06-16T08:00:00.000Z');
    expect(saved.version).toBe(0);
    expect(updated?.version).toBe(1);

    expect(
      await repository.updateLead('testbeta', saved.id, {
        notes: 'hijack',
        updatedAt: '2026-06-16T08:00:00.000Z',
      })
    ).toBeNull();
    expect(
      await repository.updateLead('testalpha', 'not-a-uuid', {
        notes: 'bad id',
        updatedAt: '2026-06-16T08:00:00.000Z',
      })
    ).toBeNull();
    expect(
      await repository.updateLead('testalpha', crypto.randomUUID(), {
        notes: 'missing',
        updatedAt: '2026-06-16T08:00:00.000Z',
      })
    ).toBeNull();

    const notified = await repository.markWhatsAppNotified('testalpha', saved.id, true);
    expect(notified?.whatsappNotified).toBe(true);
    // WhatsApp delivery admin-edit revision nahi badalti (warna background
    // update se admin ka note save spurious 409 deta).
    expect(notified?.version).toBe(1);
    expect(await repository.markWhatsAppNotified('testbeta', saved.id, true)).toBeNull();
    expect(
      await repository.markWhatsAppNotified('testalpha', crypto.randomUUID(), true)
    ).toBeNull();
  });

  it('rejects stale edits with a conflict and accepts the fresh revision', async () => {
    const { repository } = ctx;
    const saved = await repository.createLead(
      makeLead({
        referenceNumber: 'PM-ALPH-260615-1001',
        schoolSubdomain: 'testalpha',
        createdAt: '2026-06-15T08:00:00.000Z',
      })
    );

    const first = await repository.updateLead('testalpha', saved.id, {
      status: 'CONTACTED',
      expectedVersion: saved.version,
      updatedAt: '2026-06-16T08:00:00.000Z',
    });
    expect(first?.version).toBe(1);

    let conflict: unknown;
    try {
      await repository.updateLead('testalpha', saved.id, {
        notes: 'stale note',
        expectedVersion: saved.version,
        updatedAt: '2026-06-16T08:01:00.000Z',
      });
    } catch (error) {
      conflict = error;
    }
    expect(conflict).toBeInstanceOf(LeadConflictError);
    expect((conflict as LeadConflictError).current.status).toBe('CONTACTED');
    expect((conflict as LeadConflictError).current.version).toBe(1);

    const second = await repository.updateLead('testalpha', saved.id, {
      notes: 'fresh note',
      expectedVersion: first!.version,
      updatedAt: '2026-06-16T08:02:00.000Z',
    });
    expect(second?.version).toBe(2);
    expect(second?.notes).toBe('fresh note');

    // Cross-tenant stale write conflict nahi, 404-style null deta hai.
    expect(
      await repository.updateLead('testbeta', saved.id, {
        notes: 'hijack',
        expectedVersion: second!.version,
        updatedAt: '2026-06-16T08:03:00.000Z',
      })
    ).toBeNull();
  });
});

describe('DrizzleRepository — students', () => {
  it('creates students, enforces per-school admission uniqueness and isolates tenants', async () => {
    const { repository } = ctx;
    await repository.createSchool(baseSchool);
    await repository.createSchool({
      ...baseSchool,
      subdomain: 'testbeta',
      adminEmail: 'beta@example.com',
    });

    const saved = await repository.createStudent(
      makeStudent({ admissionNo: 'ADM-001', schoolSubdomain: 'testalpha' })
    );
    expect(saved.version).toBe(0);
    expect(saved.admissionNo).toBe('ADM-001');
    expect(saved.dateOfBirth).toBe('2015-05-20');

    // Ek hi school me duplicate admission number DB constraint se reject.
    await expect(
      repository.createStudent(makeStudent({ admissionNo: 'ADM-001', schoolSubdomain: 'testalpha' }))
    ).rejects.toBeInstanceOf(DuplicateAdmissionError);

    // Doosre school me wahi number chalega (per-school uniqueness).
    const betaSaved = await repository.createStudent(
      makeStudent({ admissionNo: 'ADM-001', schoolSubdomain: 'testbeta' })
    );
    expect(betaSaved.schoolSubdomain).toBe('testbeta');

    expect((await repository.findStudentById('testalpha', saved.id))?.id).toBe(saved.id);
    expect(await repository.findStudentById('testbeta', saved.id)).toBeNull();
    expect(await repository.findStudentById('testalpha', 'not-a-uuid')).toBeNull();
    expect(
      (await repository.findStudentByAdmissionNo('testalpha', ' adm-001 '))?.id
    ).toBe(saved.id);

    await repository.createStudent(
      makeStudent({
        admissionNo: 'ADM-002',
        schoolSubdomain: 'testalpha',
        studentName: 'Vihaan Student',
        className: 'Class 2',
        status: 'INACTIVE',
        createdAt: '2026-06-16T08:00:00.000Z',
      })
    );

    const byClass = await repository.listStudentsPage('testalpha', {
      className: 'Class 2',
      limit: 10,
      offset: 0,
    });
    expect(byClass.totalCount).toBe(1);
    expect(byClass.students[0].studentName).toBe('Vihaan Student');

    const byStatus = await repository.listStudentsPage('testalpha', {
      status: 'INACTIVE',
      limit: 10,
      offset: 0,
    });
    expect(byStatus.totalCount).toBe(1);

    const bySearch = await repository.listStudentsPage('testalpha', {
      searchQuery: 'aarav',
      limit: 10,
      offset: 0,
    });
    expect(bySearch.totalCount).toBe(1);

    const page = await repository.listStudentsPage('testalpha', { limit: 1, offset: 1 });
    expect(page.totalCount).toBe(2);
    expect(page.students).toHaveLength(1);

    const betaList = await repository.listStudentsPage('testbeta', { limit: 10, offset: 0 });
    expect(betaList.totalCount).toBe(1);
  });

  it('updates students with version bumps, conflicts on stale and rejects cross-tenant writes', async () => {
    const { repository } = ctx;
    await repository.createSchool(baseSchool);
    await repository.createSchool({
      ...baseSchool,
      subdomain: 'testbeta',
      adminEmail: 'beta@example.com',
    });
    const saved = await repository.createStudent(
      makeStudent({ admissionNo: 'ADM-001', schoolSubdomain: 'testalpha' })
    );

    const updated = await repository.updateStudent('testalpha', saved.id, {
      notes: 'Fee paid',
      status: 'GRADUATED',
      dateOfBirth: null,
      updatedAt: '2026-06-20T08:00:00.000Z',
      expectedVersion: 0,
    });
    expect(updated?.version).toBe(1);
    expect(updated?.status).toBe('GRADUATED');
    expect(updated?.dateOfBirth).toBeNull();

    let conflict: unknown;
    try {
      await repository.updateStudent('testalpha', saved.id, {
        notes: 'stale',
        updatedAt: '2026-06-20T08:01:00.000Z',
        expectedVersion: 0,
      });
    } catch (error) {
      conflict = error;
    }
    expect(conflict).toBeInstanceOf(StudentConflictError);
    expect((conflict as StudentConflictError).current.version).toBe(1);

    expect(
      await repository.updateStudent('testbeta', saved.id, {
        notes: 'hijack',
        updatedAt: '2026-06-20T08:02:00.000Z',
      })
    ).toBeNull();
    expect(
      await repository.updateStudent('testalpha', 'not-a-uuid', {
        notes: 'x',
        updatedAt: '2026-06-20T08:03:00.000Z',
      })
    ).toBeNull();
  });

  it('links converted students to leads and cascades deletes correctly', async () => {
    const { repository, db } = ctx;
    await repository.createSchool(baseSchool);
    const savedLead = await repository.createLead(
      makeLead({
        referenceNumber: 'PM-ALPH-260615-7777',
        schoolSubdomain: 'testalpha',
        createdAt: '2026-06-15T08:00:00.000Z',
      })
    );

    const student = await repository.createStudent(
      makeStudent({
        admissionNo: savedLead.referenceNumber,
        schoolSubdomain: 'testalpha',
        leadId: savedLead.id,
        referenceNumber: savedLead.referenceNumber,
        studentName: savedLead.studentName,
      })
    );
    expect((await repository.findStudentByLeadId('testalpha', savedLead.id))?.id).toBe(student.id);
    expect(await repository.findStudentByLeadId('testbeta', savedLead.id)).toBeNull();

    // Lead delete hone par link null ho jata hai, student record rehta hai.
    await db.delete(leads).where(eq(leads.id, savedLead.id));
    const afterLeadDelete = await repository.findStudentById('testalpha', student.id);
    expect(afterLeadDelete).not.toBeNull();
    expect(afterLeadDelete?.leadId).toBeNull();

    // School delete hone par students cascade se chale jate hain.
    await db.delete(schools).where(eq(schools.subdomain, 'testalpha'));
    expect(await repository.findStudentById('testalpha', student.id)).toBeNull();
  });
});

describe('DrizzleRepository — student results', () => {
  it('creates results with derived bands, filters, updates and cascades', async () => {
    const { repository, db } = ctx;
    await repository.createSchool(baseSchool);
    await repository.createSchool({
      ...baseSchool,
      subdomain: 'testbeta',
      adminEmail: 'beta@example.com',
    });
    const student = await repository.createStudent(
      makeStudent({ admissionNo: 'ADM-001', schoolSubdomain: 'testalpha' })
    );

    const saved = await repository.createResult(
      makeResultInput({ schoolSubdomain: 'testalpha', studentId: student.id })
    );
    expect(saved.percentage).toBe(85);
    expect(saved.grade).toBe('A2');

    await repository.createResult(
      makeResultInput({
        schoolSubdomain: 'testalpha',
        studentId: student.id,
        subject: 'अंग्रेज़ी (English)',
        examName: 'Half Yearly',
        marksObtained: 100,
      })
    );
    await repository.createResult(
      makeResultInput({
        schoolSubdomain: 'testalpha',
        studentId: student.id,
        subject: 'विज्ञान (Science)',
        examName: 'Unit Test 1',
        marksObtained: 40,
      })
    );

    const halfYearly = await repository.listResultsByStudent('testalpha', student.id, {
      examName: 'Half Yearly',
    });
    expect(halfYearly).toHaveLength(2);

    const searched = await repository.listResultsByStudent('testalpha', student.id, {
      searchQuery: 'maths',
    });
    expect(searched).toHaveLength(1); // "(Maths)" wala subject match hota hai.
    const searchedHindi = await repository.listResultsByStudent('testalpha', student.id, {
      searchQuery: 'गणित',
    });
    expect(searchedHindi).toHaveLength(1);
    const noMatch = await repository.listResultsByStudent('testalpha', student.id, {
      searchQuery: 'history',
    });
    expect(noMatch).toHaveLength(0);

    expect(await repository.listResultsByStudent('testbeta', student.id)).toHaveLength(0);
    expect(await repository.listResultsByStudent('testalpha', 'not-a-uuid')).toEqual([]);

    // DB check: marks > max kabhi save nahi hoga.
    await expect(
      repository.createResult(
        makeResultInput({
          schoolSubdomain: 'testalpha',
          studentId: student.id,
          marksObtained: 150,
          maxMarks: 100,
        })
      )
    ).rejects.toThrow();

    const updated = await repository.updateResult('testalpha', saved.id, {
      marksObtained: 95,
      updatedAt: '2026-06-20T08:00:00.000Z',
    });
    expect(updated?.percentage).toBe(95);
    expect(updated?.grade).toBe('A1');

    expect(
      await repository.updateResult('testbeta', saved.id, {
        marksObtained: 10,
        updatedAt: '2026-06-20T08:01:00.000Z',
      })
    ).toBeNull();
    expect(await repository.findResultById('testbeta', saved.id)).toBeNull();
    expect(await repository.findResultById('testalpha', 'not-a-uuid')).toBeNull();
    expect(await repository.deleteResult('testbeta', saved.id)).toBe(false);

    expect(await repository.deleteResult('testalpha', saved.id)).toBe(true);
    expect(await repository.findResultById('testalpha', saved.id)).toBeNull();

    // Student delete hone par results cascade ho jate hain.
    await db.delete(students).where(eq(students.id, student.id));
    expect(await repository.listResultsByStudent('testalpha', student.id)).toEqual([]);
  });
});

describe('DrizzleRepository — attendance', () => {
  it('upserts daily records, filters history and isolates tenants', async () => {
    const { repository } = ctx;
    await repository.createSchool(baseSchool);
    await repository.createSchool({
      ...baseSchool,
      subdomain: 'testbeta',
      adminEmail: 'beta@example.com',
    });
    const student = await repository.createStudent(
      makeStudent({ admissionNo: 'ADM-001', schoolSubdomain: 'testalpha' })
    );

    const first = await repository.upsertAttendance(
      makeAttendance({ schoolSubdomain: 'testalpha', studentId: student.id, date: '2026-06-15' })
    );
    expect(first.created).toBe(true);
    expect(first.record.status).toBe('PRESENT');

    // Dobara mark = update, wahi row (created=false), id same.
    const remark = await repository.upsertAttendance(
      makeAttendance({
        schoolSubdomain: 'testalpha',
        studentId: student.id,
        date: '2026-06-15',
        status: 'ABSENT',
        notes: 'बुखार',
      })
    );
    expect(remark.created).toBe(false);
    expect(remark.record.id).toBe(first.record.id);
    expect(remark.record.status).toBe('ABSENT');

    await repository.upsertAttendance(
      makeAttendance({
        schoolSubdomain: 'testalpha',
        studentId: student.id,
        date: '2026-06-16',
        status: 'LATE',
      })
    );

    const all = await repository.listAttendanceByStudent('testalpha', student.id);
    expect(all).toHaveLength(2);
    expect(all[0].date).toBe('2026-06-16'); // newest first

    const absentOnly = await repository.listAttendanceByStudent('testalpha', student.id, {
      status: 'ABSENT',
    });
    expect(absentOnly).toHaveLength(1);

    const ranged = await repository.listAttendanceByStudent('testalpha', student.id, {
      from: '2026-06-15',
      to: '2026-06-15',
    });
    expect(ranged).toHaveLength(1);

    const dayRecords = await repository.listAttendanceByDate('testalpha', '2026-06-16');
    expect(dayRecords).toHaveLength(1);
    expect(await repository.listAttendanceByDate('testbeta', '2026-06-16')).toEqual([]);
    expect(await repository.listAttendanceByStudent('testbeta', student.id)).toEqual([]);
    expect(await repository.listAttendanceByStudent('testalpha', 'not-a-uuid')).toEqual([]);

    // Concurrent double-mark ek hi din ke liye: race me ek insert jeetega,
    // dusra unique-violation catch karke update karega — 500 nahi, ek hi row.
    const concurrent = await Promise.all([
      repository.upsertAttendance(
        makeAttendance({ schoolSubdomain: 'testalpha', studentId: student.id, date: '2026-06-17', status: 'PRESENT' })
      ),
      repository.upsertAttendance(
        makeAttendance({ schoolSubdomain: 'testalpha', studentId: student.id, date: '2026-06-17', status: 'ABSENT' })
      ),
    ]);
    expect(concurrent.filter((r) => r.created)).toHaveLength(1);
    expect(concurrent[0].record.id).toBe(concurrent[1].record.id);
    expect(await repository.listAttendanceByDate('testalpha', '2026-06-17')).toHaveLength(1);
  });

  it('patches, deletes and cascades with the student', async () => {
    const { repository, db } = ctx;
    await repository.createSchool(baseSchool);
    await repository.createSchool({
      ...baseSchool,
      subdomain: 'testbeta',
      adminEmail: 'beta@example.com',
    });
    const student = await repository.createStudent(
      makeStudent({ admissionNo: 'ADM-001', schoolSubdomain: 'testalpha' })
    );
    const { record } = await repository.upsertAttendance(
      makeAttendance({ schoolSubdomain: 'testalpha', studentId: student.id, date: '2026-06-15' })
    );

    const updated = await repository.updateAttendance('testalpha', record.id, {
      status: 'HALF_DAY',
      updatedAt: '2026-06-16T09:00:00.000Z',
    });
    expect(updated?.status).toBe('HALF_DAY');

    expect(
      await repository.updateAttendance('testbeta', record.id, {
        status: 'ABSENT',
        updatedAt: '2026-06-16T09:01:00.000Z',
      })
    ).toBeNull();
    expect(await repository.findAttendanceById('testalpha', 'not-a-uuid')).toBeNull();
    expect(await repository.deleteAttendance('testbeta', record.id)).toBe(false);
    expect(await repository.deleteAttendance('testalpha', 'not-a-uuid')).toBe(false);

    // Student delete → attendance cascade.
    await db.delete(students).where(eq(students.id, student.id));
    expect(await repository.findAttendanceById('testalpha', record.id)).toBeNull();
    expect(await repository.listAttendanceByStudent('testalpha', student.id)).toEqual([]);
  });
});

describe('DrizzleRepository — announcements', () => {
  it('lists pinned-first, filters audience/class/search and enforces active window', async () => {
    const { repository } = ctx;
    await repository.createSchool(baseSchool);
    const now = new Date('2026-06-20T12:00:00.000Z');

    await repository.createAnnouncement(
      makeAnnouncement({ schoolSubdomain: 'testalpha', title: 'सभी सूचना' })
    );
    const parents = await repository.createAnnouncement(
      makeAnnouncement({
        schoolSubdomain: 'testalpha',
        title: 'अभिभावक सूचना',
        audience: 'PARENTS',
        pinned: true,
        publishedAt: '2026-06-10T08:00:00.000Z',
      })
    );
    expect(parents.pinned).toBe(true);
    await repository.createAnnouncement(
      makeAnnouncement({
        schoolSubdomain: 'testalpha',
        title: 'स्टाफ सूचना',
        audience: 'STAFF',
        publishedAt: '2026-06-18T08:00:00.000Z',
      })
    );
    await repository.createAnnouncement(
      makeAnnouncement({
        schoolSubdomain: 'testalpha',
        title: 'एक्सपायर सूचना',
        expiresAt: '2026-06-19T00:00:00.000Z',
      })
    );
    await repository.createAnnouncement(
      makeAnnouncement({
        schoolSubdomain: 'testalpha',
        title: 'भविष्य की सूचना',
        publishedAt: '2026-07-01T08:00:00.000Z',
      })
    );

    // Pinned sabse upar aata hai, baaki publishedAt desc order me.
    const all = await repository.listAnnouncementsPage('testalpha', { limit: 10, offset: 0 });
    expect(all.totalCount).toBe(5);
    expect(all.announcements[0].title).toBe('अभिभावक सूचना'); // pinned first
    expect(all.announcements[1].title).toBe('भविष्य की सूचना'); // sabse naya published

    const parentsOnly = await repository.listAnnouncementsPage('testalpha', {
      audience: 'PARENTS',
      limit: 10,
      offset: 0,
    });
    expect(parentsOnly.announcements.map((a) => a.title)).toEqual(['अभिभावक सूचना']);

    const publicView = await repository.listAnnouncementsPage('testalpha', {
      publicAudience: 'PARENTS',
      activeOnly: true,
      now,
      limit: 10,
      offset: 0,
    });
    // ALL + PARENTS, expired aur future published bahar, STAFF bahar.
    expect(publicView.announcements.map((a) => a.title)).toEqual([
      'अभिभावक सूचना',
      'सभी सूचना',
    ]);

    const searched = await repository.listAnnouncementsPage('testalpha', {
      searchQuery: 'स्टाफ',
      limit: 10,
      offset: 0,
    });
    expect(searched.announcements.map((a) => a.title)).toEqual(['स्टाफ सूचना']);
  });

  it('updates with version conflict, deletes tenant-scoped and cascades with school', async () => {
    const { repository, db } = ctx;
    await repository.createSchool(baseSchool);
    await repository.createSchool({
      ...baseSchool,
      subdomain: 'testbeta',
      adminEmail: 'beta@example.com',
    });
    const saved = await repository.createAnnouncement(
      makeAnnouncement({ schoolSubdomain: 'testalpha', title: 'सूचना' })
    );

    const updated = await repository.updateAnnouncement('testalpha', saved.id, {
      pinned: true,
      updatedAt: '2026-06-21T08:00:00.000Z',
      expectedVersion: 0,
    });
    expect(updated?.version).toBe(1);
    expect(updated?.pinned).toBe(true);

    await expect(
      repository.updateAnnouncement('testalpha', saved.id, {
        title: 'stale',
        updatedAt: '2026-06-21T08:01:00.000Z',
        expectedVersion: 0,
      })
    ).rejects.toBeInstanceOf(AnnouncementConflictError);

    expect(
      await repository.updateAnnouncement('testbeta', saved.id, {
        title: 'hijack',
        updatedAt: '2026-06-21T08:02:00.000Z',
      })
    ).toBeNull();
    expect(await repository.findAnnouncementById('testbeta', saved.id)).toBeNull();
    expect(await repository.findAnnouncementById('testalpha', 'not-a-uuid')).toBeNull();
    expect(await repository.deleteAnnouncement('testbeta', saved.id)).toBe(false);

    await db.delete(schools).where(eq(schools.subdomain, 'testalpha'));
    expect(await repository.findAnnouncementById('testalpha', saved.id)).toBeNull();
  });
});

describe('DrizzleRepository — staff', () => {
  it('creates staff, enforces per-school code uniqueness, filters and isolates', async () => {
    const { repository } = ctx;
    await repository.createSchool(baseSchool);
    await repository.createSchool({
      ...baseSchool,
      subdomain: 'testbeta',
      adminEmail: 'beta@example.com',
    });

    const saved = await repository.createStaffMember(
      makeStaff({ schoolSubdomain: 'testalpha', staffCode: 'STF-001' })
    );
    expect(saved.version).toBe(0);
    expect(saved.subjectsTaught).toEqual(['गणित (Maths)']);

    await expect(
      repository.createStaffMember(
        makeStaff({ schoolSubdomain: 'testalpha', staffCode: 'STF-001' })
      )
    ).rejects.toBeInstanceOf(DuplicateStaffCodeError);

    // Doosre school me wahi code chalega.
    const betaSaved = await repository.createStaffMember(
      makeStaff({ schoolSubdomain: 'testbeta', staffCode: 'STF-001' })
    );
    expect(betaSaved.schoolSubdomain).toBe('testbeta');

    expect((await repository.findStaffById('testalpha', saved.id))?.id).toBe(saved.id);
    expect(await repository.findStaffById('testbeta', saved.id)).toBeNull();
    expect(await repository.findStaffById('testalpha', 'not-a-uuid')).toBeNull();
    expect((await repository.findStaffByCode('testalpha', ' stf-001 '))?.id).toBe(saved.id);

    await repository.createStaffMember(
      makeStaff({
        schoolSubdomain: 'testalpha',
        staffCode: 'STF-002',
        fullName: 'Ramesh Gupta',
        designation: 'लिपिक (Clerk)',
        staffType: 'NON_TEACHING',
        status: 'INACTIVE',
      })
    );

    const teaching = await repository.listStaffPage('testalpha', {
      staffType: 'TEACHING',
      limit: 10,
      offset: 0,
    });
    expect(teaching.totalCount).toBe(1);

    const searched = await repository.listStaffPage('testalpha', {
      searchQuery: 'ramesh',
      limit: 10,
      offset: 0,
    });
    expect(searched.staff.map((m) => m.fullName)).toEqual(['Ramesh Gupta']);

    const betaList = await repository.listStaffPage('testbeta', { limit: 10, offset: 0 });
    expect(betaList.totalCount).toBe(1);
  });

  it('updates with version conflict, rejects cross-tenant and cascades with school', async () => {
    const { repository, db } = ctx;
    await repository.createSchool(baseSchool);
    await repository.createSchool({
      ...baseSchool,
      subdomain: 'testbeta',
      adminEmail: 'beta@example.com',
    });
    const saved = await repository.createStaffMember(
      makeStaff({ schoolSubdomain: 'testalpha', staffCode: 'STF-001' })
    );

    const updated = await repository.updateStaffMember('testalpha', saved.id, {
      designation: 'वरिष्ठ शिक्षक (Senior Teacher)',
      email: null,
      updatedAt: '2026-06-20T08:00:00.000Z',
      expectedVersion: 0,
    });
    expect(updated?.version).toBe(1);
    expect(updated?.designation).toBe('वरिष्ठ शिक्षक (Senior Teacher)');

    await expect(
      repository.updateStaffMember('testalpha', saved.id, {
        fullName: 'Stale',
        updatedAt: '2026-06-20T08:01:00.000Z',
        expectedVersion: 0,
      })
    ).rejects.toBeInstanceOf(StaffConflictError);

    expect(
      await repository.updateStaffMember('testbeta', saved.id, {
        fullName: 'Hijack',
        updatedAt: '2026-06-20T08:02:00.000Z',
      })
    ).toBeNull();
    expect(
      await repository.updateStaffMember('testalpha', 'not-a-uuid', {
        fullName: 'x',
        updatedAt: '2026-06-20T08:03:00.000Z',
      })
    ).toBeNull();

    await db.delete(schools).where(eq(schools.subdomain, 'testalpha'));
    expect(await repository.findStaffById('testalpha', saved.id)).toBeNull();
  });
});

describe('DrizzleRepository — exams', () => {
  it('creates exams, filters, links results and unlinks on delete', async () => {
    const { repository } = ctx;
    await repository.createSchool(baseSchool);
    await repository.createSchool({
      ...baseSchool,
      subdomain: 'testbeta',
      adminEmail: 'beta@example.com',
    });
    const student = await repository.createStudent(
      makeStudent({ admissionNo: 'ADM-001', schoolSubdomain: 'testalpha' })
    );

    const exam = await repository.createExam(
      makeExam({ schoolSubdomain: 'testalpha', title: 'Half Yearly Exam' })
    );
    expect(exam.version).toBe(0);
    expect(exam.examDate).toBe('2026-06-20');

    await repository.createExam(
      makeExam({
        schoolSubdomain: 'testalpha',
        title: 'Maths Homework',
        examType: 'ASSIGNMENT',
        className: null,
      })
    );

    const examsOnly = await repository.listExamsPage('testalpha', {
      examType: 'EXAM',
      limit: 10,
      offset: 0,
    });
    expect(examsOnly.totalCount).toBe(1);
    expect(examsOnly.exams[0].title).toBe('Half Yearly Exam');

    const searched = await repository.listExamsPage('testalpha', {
      searchQuery: 'homework',
      limit: 10,
      offset: 0,
    });
    expect(searched.totalCount).toBe(1);

    expect((await repository.findExamById('testalpha', exam.id))?.id).toBe(exam.id);
    expect(await repository.findExamById('testbeta', exam.id)).toBeNull();
    expect(await repository.findExamById('testalpha', 'not-a-uuid')).toBeNull();

    // Result exam se link hota hai; exam delete par link null, naam barkarar.
    const result = await repository.createResult(
      makeResultInput({
        schoolSubdomain: 'testalpha',
        studentId: student.id,
        examId: exam.id,
        examName: exam.title,
      })
    );
    expect(result.examId).toBe(exam.id);

    expect(await repository.deleteExam('testalpha', exam.id)).toBe(true);
    const afterDelete = await repository.findResultById('testalpha', result.id);
    expect(afterDelete?.examId).toBeNull();
    expect(afterDelete?.examName).toBe('Half Yearly Exam');
  });

  it('updates exams with version conflict and isolates tenants', async () => {
    const { repository, db } = ctx;
    await repository.createSchool(baseSchool);
    await repository.createSchool({
      ...baseSchool,
      subdomain: 'testbeta',
      adminEmail: 'beta@example.com',
    });
    const saved = await repository.createExam(
      makeExam({ schoolSubdomain: 'testalpha', title: 'Unit Test' })
    );

    const updated = await repository.updateExam('testalpha', saved.id, {
      title: 'Unit Test (Revised)',
      maxMarks: 50,
      updatedAt: '2026-06-20T08:00:00.000Z',
      expectedVersion: 0,
    });
    expect(updated?.version).toBe(1);
    expect(updated?.title).toBe('Unit Test (Revised)');

    await expect(
      repository.updateExam('testalpha', saved.id, {
        title: 'Stale',
        updatedAt: '2026-06-20T08:01:00.000Z',
        expectedVersion: 0,
      })
    ).rejects.toBeInstanceOf(ExamConflictError);

    expect(
      await repository.updateExam('testbeta', saved.id, {
        title: 'Hijack',
        updatedAt: '2026-06-20T08:02:00.000Z',
      })
    ).toBeNull();
    expect(await repository.deleteExam('testbeta', saved.id)).toBe(false);
    expect(await repository.deleteExam('testalpha', 'not-a-uuid')).toBe(false);

    await db.delete(schools).where(eq(schools.subdomain, 'testalpha'));
    expect(await repository.findExamById('testalpha', saved.id)).toBeNull();
  });
});

describe('DrizzleRepository — fees', () => {
  function makeFeeStructure(
    overrides: Partial<SchoolFeeStructure> & { schoolSubdomain: string; title: string }
  ): SchoolFeeStructure {
    const now = '2026-06-15T08:00:00.000Z';
    return {
      id: crypto.randomUUID(),
      className: 'Class 1',
      amountPaise: 100000,
      frequency: 'MONTHLY',
      academicYear: '2026-27',
      dueDate: null,
      active: true,
      notes: '',
      version: 0,
      createdAt: now,
      updatedAt: now,
      ...overrides,
    };
  }

  it('creates structures, enforces per-school uniqueness and filters lists', async () => {
    const { repository } = ctx;
    await repository.createSchool(baseSchool);
    await repository.createSchool({
      ...baseSchool,
      subdomain: 'testbeta',
      adminEmail: 'beta@example.com',
    });

    const structure = await repository.createFeeStructure(
      makeFeeStructure({ schoolSubdomain: 'testalpha', title: 'मासिक शुल्क' })
    );
    expect(structure.version).toBe(0);
    expect(structure.amountPaise).toBe(100000);

    // Wahi naam/class/year dobara — DB unique constraint.
    await expect(
      repository.createFeeStructure(
        makeFeeStructure({ schoolSubdomain: 'testalpha', title: 'मासिक शुल्क' })
      )
    ).rejects.toBeInstanceOf(DuplicateFeeStructureError);

    // Dusre school me wahi naam chalega (tenant isolation).
    await repository.createFeeStructure(
      makeFeeStructure({ schoolSubdomain: 'testbeta', title: 'मासिक शुल्क' })
    );

    const onlyActiveYear = await repository.listFeeStructuresPage('testalpha', {
      academicYear: '2026-27',
      active: true,
      limit: 10,
      offset: 0,
    });
    expect(onlyActiveYear.totalCount).toBe(1);

    expect((await repository.findFeeStructureById('testalpha', structure.id))?.id).toBe(
      structure.id
    );
    expect(await repository.findFeeStructureById('testbeta', structure.id)).toBeNull();
    expect(await repository.findFeeStructureById('testalpha', 'not-a-uuid')).toBeNull();
  });

  it('updates with version conflict, deactivates and isolates tenants', async () => {
    const { repository, db } = ctx;
    await repository.createSchool(baseSchool);
    await repository.createSchool({
      ...baseSchool,
      subdomain: 'testbeta',
      adminEmail: 'beta@example.com',
    });
    const saved = await repository.createFeeStructure(
      makeFeeStructure({ schoolSubdomain: 'testalpha', title: 'Transport Fee' })
    );

    const updated = await repository.updateFeeStructure('testalpha', saved.id, {
      amountPaise: 150000,
      updatedAt: '2026-06-20T08:00:00.000Z',
      expectedVersion: 0,
    });
    expect(updated?.version).toBe(1);
    expect(updated?.amountPaise).toBe(150000);

    await expect(
      repository.updateFeeStructure('testalpha', saved.id, {
        title: 'Stale',
        updatedAt: '2026-06-20T08:01:00.000Z',
        expectedVersion: 0,
      })
    ).rejects.toBeInstanceOf(FeeStructureConflictError);

    expect(
      await repository.updateFeeStructure('testbeta', saved.id, {
        title: 'Hijack',
        updatedAt: '2026-06-20T08:02:00.000Z',
      })
    ).toBeNull();

    const deactivated = await repository.updateFeeStructure('testalpha', saved.id, {
      active: false,
      updatedAt: '2026-06-21T08:00:00.000Z',
      expectedVersion: 1,
    });
    expect(deactivated?.active).toBe(false);

    // School delete par structures cascade ho jate hain.
    await db.delete(schools).where(eq(schools.subdomain, 'testalpha'));
    expect(await repository.findFeeStructureById('testalpha', saved.id)).toBeNull();
  });

  it('assigns sequential per-school receipts and lists a student ledger', async () => {
    const { repository } = ctx;
    await repository.createSchool(baseSchool);
    await repository.createSchool({
      ...baseSchool,
      subdomain: 'testbeta',
      adminEmail: 'beta@example.com',
    });
    const student = await repository.createStudent(
      makeStudent({ admissionNo: 'ADM-001', schoolSubdomain: 'testalpha' })
    );
    const betaStudent = await repository.createStudent(
      makeStudent({ admissionNo: 'ADM-001', schoolSubdomain: 'testbeta' })
    );
    const structure = await repository.createFeeStructure(
      makeFeeStructure({ schoolSubdomain: 'testalpha', title: 'मासिक शुल्क' })
    );

    const basePayment = {
      schoolSubdomain: 'testalpha',
      studentId: student.id,
      structureId: structure.id,
      amountPaise: 100000,
      kind: 'PAYMENT' as const,
      mode: 'UPI' as const,
      paidAt: '2026-06-15',
      notes: '',
      recordedBy: 'admin:testalpha',
      createdAt: '2026-06-15T08:00:00.000Z',
    };
    const first = await repository.createFeePayment({
      ...basePayment,
      id: crypto.randomUUID(),
    });
    const second = await repository.createFeePayment({
      ...basePayment,
      id: crypto.randomUUID(),
      amountPaise: -20000,
      kind: 'REFUND',
      paidAt: '2026-06-16',
    });
    expect(first.receiptNo).toBe('RCP-0001');
    expect(second.receiptNo).toBe('RCP-0002');

    // Dusre school ki sequence alag se shuru hoti hai.
    const betaFirst = await repository.createFeePayment({
      ...basePayment,
      id: crypto.randomUUID(),
      schoolSubdomain: 'testbeta',
      studentId: betaStudent.id,
      structureId: null,
      recordedBy: 'admin:testbeta',
    });
    expect(betaFirst.receiptNo).toBe('RCP-0001');

    const ledger = await repository.listFeePaymentsByStudent('testalpha', student.id);
    expect(ledger.map((payment) => payment.receiptNo)).toEqual(['RCP-0002', 'RCP-0001']);
    expect(await repository.listFeePaymentsByStudent('testbeta', student.id)).toEqual([]);
    expect(await repository.listFeePaymentsByStudent('testalpha', 'not-a-uuid')).toEqual([]);
  });

  it('computes dues from elapsed periods minus signed collections', async () => {
    const { repository } = ctx;
    await repository.createSchool(baseSchool);
    const student = await repository.createStudent(
      makeStudent({ admissionNo: 'ADM-001', schoolSubdomain: 'testalpha' })
    );

    await repository.createFeeStructure(
      makeFeeStructure({ schoolSubdomain: 'testalpha', title: 'मासिक शुल्क', amountPaise: 100000 })
    );
    await repository.createFeeStructure(
      makeFeeStructure({
        schoolSubdomain: 'testalpha',
        title: 'प्रवेश शुल्क',
        amountPaise: 50000,
        frequency: 'ONE_TIME',
      })
    );
    // Band (inactive) sir dues me nahi gina jata.
    await repository.createFeeStructure(
      makeFeeStructure({
        schoolSubdomain: 'testalpha',
        title: 'पुराना शुल्क',
        amountPaise: 99900,
        active: false,
      })
    );

    await repository.createFeePayment({
      id: crypto.randomUUID(),
      schoolSubdomain: 'testalpha',
      studentId: student.id,
      structureId: null,
      amountPaise: 150000,
      kind: 'PAYMENT',
      mode: 'CASH',
      paidAt: '2026-06-10',
      notes: '',
      recordedBy: 'admin:testalpha',
      createdAt: '2026-06-10T08:00:00.000Z',
    });

    // Aug 2026 tak 5 mahine: 5 × ₹1000 + ₹500 ek-mushht = ₹5500 expected.
    const rows = await repository.listFeeDues('testalpha', {
      academicYear: '2026-27',
      asOf: '2026-08-31',
    });
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      studentId: student.id,
      expectedPaise: 550000,
      collectedPaise: 150000,
      balancePaise: 400000,
    });

    const otherClass = await repository.listFeeDues('testalpha', {
      className: 'Class 2',
      academicYear: '2026-27',
      asOf: '2026-08-31',
    });
    expect(otherClass).toEqual([]);
  });
});

describe('DrizzleRepository — lessons (timetable)', () => {
  it('creates lessons, orders by day then start time and filters', async () => {
    const { repository } = ctx;
    await repository.createSchool(baseSchool);
    await repository.createSchool({
      ...baseSchool,
      subdomain: 'testbeta',
      adminEmail: 'beta@example.com',
    });

    await repository.createLesson(
      makeLesson({
        schoolSubdomain: 'testalpha',
        className: 'Class 1',
        day: 'WEDNESDAY',
        startTime: '10:00',
        endTime: '10:45',
      })
    );
    await repository.createLesson(
      makeLesson({
        schoolSubdomain: 'testalpha',
        className: 'Class 1',
        day: 'MONDAY',
        startTime: '09:00',
        endTime: '09:45',
      })
    );
    const friday = await repository.createLesson(
      makeLesson({
        schoolSubdomain: 'testalpha',
        className: 'Class 1',
        subject: 'विज्ञान (Science)',
        day: 'FRIDAY',
        startTime: '08:00',
        endTime: '08:45',
      })
    );
    expect(friday.version).toBe(0);

    const ordered = await repository.listLessonsPage('testalpha', {
      className: 'Class 1',
      limit: 10,
      offset: 0,
    });
    expect(ordered.lessons.map((l) => `${l.day} ${l.startTime}`)).toEqual([
      'MONDAY 09:00',
      'WEDNESDAY 10:00',
      'FRIDAY 08:00',
    ]);

    const mondayOnly = await repository.listLessonsPage('testalpha', {
      day: 'MONDAY',
      limit: 10,
      offset: 0,
    });
    expect(mondayOnly.totalCount).toBe(1);

    expect((await repository.findLessonById('testalpha', friday.id))?.id).toBe(friday.id);
    expect(await repository.findLessonById('testbeta', friday.id)).toBeNull();
    expect(await repository.findLessonById('testalpha', 'not-a-uuid')).toBeNull();
    expect(await repository.listLessonsPage('testbeta', { limit: 10, offset: 0 })).toEqual({
      lessons: [],
      totalCount: 0,
    });
  });

  it('updates with version conflict and unlinks teacher on staff delete', async () => {
    const { repository, db } = ctx;
    await repository.createSchool(baseSchool);
    const teacher = await repository.createStaffMember(
      makeStaff({ schoolSubdomain: 'testalpha', staffCode: 'STF-001' })
    );
    const saved = await repository.createLesson(
      makeLesson({
        schoolSubdomain: 'testalpha',
        className: 'Class 1',
        teacherId: teacher.id,
      })
    );

    const updated = await repository.updateLesson('testalpha', saved.id, {
      subject: 'विज्ञान (Science)',
      updatedAt: '2026-06-20T08:00:00.000Z',
      expectedVersion: 0,
    });
    expect(updated?.version).toBe(1);
    expect(updated?.subject).toBe('विज्ञान (Science)');

    await expect(
      repository.updateLesson('testalpha', saved.id, {
        subject: 'Stale',
        updatedAt: '2026-06-20T08:01:00.000Z',
        expectedVersion: 0,
      })
    ).rejects.toBeInstanceOf(LessonConflictError);

    expect(await repository.deleteLesson('testbeta', saved.id)).toBe(false);
    expect(await repository.deleteLesson('testalpha', 'not-a-uuid')).toBe(false);

    // Staff delete hone par lesson ka teacher link null, lesson rehta hai.
    await db.delete(staffMembers).where(eq(staffMembers.id, teacher.id));
    const afterStaffDelete = await repository.findLessonById('testalpha', saved.id);
    expect(afterStaffDelete).not.toBeNull();
    expect(afterStaffDelete?.teacherId).toBeNull();
  });
});

describe('DrizzleRepository — parents', () => {
  it('creates parents, enforces per-school phone uniqueness and searches', async () => {
    const { repository } = ctx;
    await repository.createSchool(baseSchool);
    await repository.createSchool({
      ...baseSchool,
      subdomain: 'testbeta',
      adminEmail: 'beta@example.com',
    });

    const saved = await repository.createParent(
      makeParent({ schoolSubdomain: 'testalpha', phone: '9876543210' })
    );
    expect(saved.version).toBe(0);

    await expect(
      repository.createParent(
        makeParent({ schoolSubdomain: 'testalpha', phone: '9876543210', fullName: 'Dup' })
      )
    ).rejects.toBeInstanceOf(DuplicatePhoneError);

    // Doosre school me wahi phone chalega.
    const betaSaved = await repository.createParent(
      makeParent({ schoolSubdomain: 'testbeta', phone: '9876543210' })
    );
    expect(betaSaved.schoolSubdomain).toBe('testbeta');

    expect((await repository.findParentById('testalpha', saved.id))?.id).toBe(saved.id);
    expect(await repository.findParentById('testbeta', saved.id)).toBeNull();
    expect(await repository.findParentById('testalpha', 'not-a-uuid')).toBeNull();

    await repository.createParent(
      makeParent({
        schoolSubdomain: 'testalpha',
        phone: '9811111111',
        fullName: 'Kavita Sharma',
      })
    );
    const searched = await repository.listParentsPage('testalpha', {
      searchQuery: 'kavita',
      limit: 10,
      offset: 0,
    });
    expect(searched.parents.map((p) => p.fullName)).toEqual(['Kavita Sharma']);
  });

  it('links students many-to-many, conflicts on stale and cascades deletes', async () => {
    const { repository, db } = ctx;
    await repository.createSchool(baseSchool);
    const studentA = await repository.createStudent(
      makeStudent({ admissionNo: 'ADM-001', schoolSubdomain: 'testalpha' })
    );
    const studentB = await repository.createStudent(
      makeStudent({
        admissionNo: 'ADM-002',
        schoolSubdomain: 'testalpha',
        studentName: 'Vihaan Student',
      })
    );
    const father = await repository.createParent(
      makeParent({ schoolSubdomain: 'testalpha', phone: '9876543210' })
    );
    const mother = await repository.createParent(
      makeParent({
        schoolSubdomain: 'testalpha',
        phone: '9822222222',
        fullName: 'Sunita Sharma',
        relation: 'माता',
      })
    );

    expect(await repository.linkStudentParent('testalpha', studentA.id, father.id)).toBe(true);
    expect(await repository.linkStudentParent('testalpha', studentA.id, father.id)).toBe(
      false
    );
    expect(await repository.linkStudentParent('testalpha', studentA.id, mother.id)).toBe(true);
    expect(await repository.linkStudentParent('testalpha', studentB.id, father.id)).toBe(true);

    const parentsOfA = await repository.listParentsByStudent('testalpha', studentA.id);
    expect(parentsOfA.map((p) => p.id).sort()).toEqual([father.id, mother.id].sort());

    const childrenOfFather = await repository.listStudentsByParent('testalpha', father.id);
    expect(childrenOfFather.map((s) => s.id).sort()).toEqual(
      [studentA.id, studentB.id].sort()
    );

    expect(
      await repository.unlinkStudentParent('testalpha', studentA.id, mother.id)
    ).toBe(true);
    expect(
      await repository.unlinkStudentParent('testalpha', studentA.id, mother.id)
    ).toBe(false);
    expect(await repository.listParentsByStudent('testbeta', studentA.id)).toEqual([]);

    const updated = await repository.updateParent('testalpha', father.id, {
      relation: 'पिता (Father)',
      updatedAt: '2026-06-20T08:00:00.000Z',
      expectedVersion: 0,
    });
    expect(updated?.version).toBe(1);

    await expect(
      repository.updateParent('testalpha', father.id, {
        fullName: 'Stale',
        updatedAt: '2026-06-20T08:01:00.000Z',
        expectedVersion: 0,
      })
    ).rejects.toBeInstanceOf(ParentConflictError);

    // Parent delete: links cascade, students bache rehte hain.
    expect(await repository.deleteParent('testalpha', father.id)).toBe(true);
    expect(await repository.listParentsByStudent('testalpha', studentA.id)).toEqual([]);
    expect((await repository.findStudentById('testalpha', studentA.id))?.id).toBe(
      studentA.id
    );

    await db.delete(schools).where(eq(schools.subdomain, 'testalpha'));
    expect(await repository.findParentById('testalpha', mother.id)).toBeNull();
  });
});

describe('DrizzleRepository — login lockout', () => {
  it('atomically increments failures, locks on the threshold and clears on reset', async () => {
    const { repository } = ctx;
    await repository.createSchool(baseSchool);

    for (let attempt = 1; attempt <= 4; attempt += 1) {
      const result = await repository.recordLoginFailure('testalpha', 5, 15 * 60 * 1000);
      expect(result.attempts).toBe(attempt);
      expect(result.lockedUntil).toBeNull();
    }

    const locked = await repository.recordLoginFailure('testalpha', 5, 15 * 60 * 1000);
    expect(locked.attempts).toBe(5);
    expect(locked.lockedUntil).not.toBeNull();
    expect(new Date(locked.lockedUntil as string).getTime()).toBeGreaterThan(Date.now());

    // Lock ke dauraan agla attempt bhi locked hi rehta hai.
    const stillLocked = await repository.recordLoginFailure('testalpha', 5, 15 * 60 * 1000);
    expect(stillLocked.attempts).toBe(5);
    expect(stillLocked.lockedUntil).toBe(locked.lockedUntil);

    const record = await repository.getSchool('testalpha');
    // Lock active hai; 6th attempt ne counter ko 0 -> 1 kar diya (lock intact).
    expect(record?.failedLoginAttempts).toBe(1);
    expect(record?.lockedUntil).not.toBeNull();

    await repository.resetLoginFailures('testalpha');
    const cleared = await repository.getSchool('testalpha');
    expect(cleared?.failedLoginAttempts).toBe(0);
    expect(cleared?.lockedUntil).toBeNull();

    expect((await repository.recordLoginFailure('testalpha', 5, 60_000)).attempts).toBe(1);

    // Past locked_until lock nahi maani jati (expired = free).
    await ctx.db
      .update(schools)
      .set({ failedLoginAttempts: 2, lockedUntil: new Date('2020-01-01T00:00:00.000Z') })
      .where(eq(schools.subdomain, 'testalpha'));
    const expired = await repository.recordLoginFailure('testalpha', 5, 60_000);
    expect(expired.attempts).toBe(3);
    expect(expired.lockedUntil).toBeNull();
  });
});

describe('DrizzleRepository — password resets', () => {
  it('invalidates older tokens, enforces single-use and supports bulk revocation', async () => {
    const { repository } = ctx;
    await repository.createSchool(baseSchool);
    const expiresAt = new Date('2026-06-15T10:00:00.000Z');

    await repository.createPasswordReset('testalpha', 'hash-a', expiresAt);
    const first = await repository.findPasswordReset('hash-a');
    expect(first).toEqual({
      subdomain: 'testalpha',
      expiresAt: '2026-06-15T10:00:00.000Z',
      usedAt: null,
    });

    // Naya token banane par purana pending token invalid ho jata hai.
    await repository.createPasswordReset('testalpha', 'hash-b', expiresAt);
    expect((await repository.findPasswordReset('hash-a'))?.usedAt).not.toBeNull();
    expect((await repository.findPasswordReset('hash-b'))?.usedAt).toBeNull();

    expect(await repository.consumePasswordReset('hash-b')).toBe(true);
    expect(await repository.consumePasswordReset('hash-b')).toBe(false);
    expect((await repository.findPasswordReset('hash-b'))?.usedAt).not.toBeNull();

    await repository.createPasswordReset('testalpha', 'hash-c', expiresAt);
    await repository.invalidatePasswordResets('testalpha');
    expect((await repository.findPasswordReset('hash-c'))?.usedAt).not.toBeNull();
    expect(await repository.consumePasswordReset('hash-c')).toBe(false);

    expect(await repository.findPasswordReset('missing')).toBeNull();
  });
});

describe('DrizzleRepository — audit trail', () => {
  it('stores jsonb details and returns newest-first, school-scoped entries', async () => {
    const { repository, db } = ctx;
    await repository.createSchool(baseSchool);
    await repository.createSchool({
      ...baseSchool,
      subdomain: 'testbeta',
      adminEmail: 'admin@testbeta.example.com',
    });

    await repository.recordAudit({
      schoolSubdomain: 'testalpha',
      actor: 'admin@testalpha.example.com',
      action: 'LEAD_UPDATED',
      entityType: 'lead',
      entityId: 'lead-old',
      details: { status: 'ADMITTED', note: 'ok' },
    });
    await repository.recordAudit({
      schoolSubdomain: 'testalpha',
      actor: 'admin@testalpha.example.com',
      action: 'SETTINGS_UPDATED',
      entityType: 'school',
      entityId: 'lead-new',
      details: { nested: { a: 1 }, list: [1, 2] },
    });
    await repository.recordAudit({
      schoolSubdomain: 'testbeta',
      actor: 'admin@testbeta.example.com',
      action: 'LEAD_UPDATED',
      entityType: 'lead',
      entityId: 'beta-entry',
    });

    // Deterministic ordering: ek entry ka timestamp purana karo.
    await db
      .update(auditLogs)
      .set({ createdAt: new Date('2026-01-01T00:00:00.000Z') })
      .where(eq(auditLogs.entityId, 'lead-old'));

    const entries = await repository.listAudit('testalpha', 10);
    expect(entries.map((entry) => entry.entityId)).toEqual(['lead-new', 'lead-old']);
    expect(entries[1].details).toEqual({ status: 'ADMITTED', note: 'ok' });
    expect(entries[0].details).toEqual({ nested: { a: 1 }, list: [1, 2] });
    expect(entries.map((entry) => entry.schoolSubdomain)).toEqual(['testalpha', 'testalpha']);

    expect(await repository.listAudit('testalpha', 0)).toHaveLength(1);
  });
});

describe('DrizzleRepository — sessions', () => {
  it('stores, revokes and tenant-scopes sessions, and cleans expired rows', async () => {
    const { repository } = ctx;
    await repository.createSchool(baseSchool);
    await repository.createSchool({
      ...baseSchool,
      subdomain: 'testbeta',
      adminEmail: 'admin@testbeta.example.com',
    });

    const alphaId = crypto.randomUUID();
    const betaId = crypto.randomUUID();
    const expiresAt = new Date(Date.now() + 60 * 60 * 1000);
    await repository.createSession({ id: alphaId, schoolSubdomain: 'testalpha', expiresAt });
    await repository.createSession({ id: betaId, schoolSubdomain: 'TESTBETA', expiresAt });

    const found = await repository.findSession(alphaId);
    expect(found).toMatchObject({
      id: alphaId,
      schoolSubdomain: 'testalpha',
      revokedAt: null,
    });
    expect(new Date(found!.expiresAt).getTime()).toBe(expiresAt.getTime());
    expect((await repository.findSession(betaId))?.schoolSubdomain).toBe('testbeta');

    // Malformed ya unknown jti 500 nahi, null deta hai.
    expect(await repository.findSession('not-a-uuid')).toBeNull();
    expect(await repository.findSession(crypto.randomUUID())).toBeNull();

    // Logout sirf ek session revoke karta hai, dobara call false.
    expect(await repository.revokeSession(alphaId)).toBe(true);
    expect((await repository.findSession(alphaId))?.revokedAt).not.toBeNull();
    expect(await repository.revokeSession(alphaId)).toBe(false);
    expect(await repository.revokeSession('not-a-uuid')).toBe(false);
    expect((await repository.findSession(betaId))?.revokedAt).toBeNull();

    // Password change/reset school ke saare active sessions revoke karta hai.
    const alphaSecond = crypto.randomUUID();
    await repository.createSession({
      id: alphaSecond,
      schoolSubdomain: 'testalpha',
      expiresAt,
    });
    await repository.revokeSchoolSessions('testalpha');
    expect((await repository.findSession(alphaSecond))?.revokedAt).not.toBeNull();
    expect((await repository.findSession(betaId))?.revokedAt).toBeNull();

    // Naya session banane par is school ke expired rows cleanup ho jate hain.
    const expiredId = crypto.randomUUID();
    await repository.createSession({
      id: expiredId,
      schoolSubdomain: 'testalpha',
      expiresAt: new Date(Date.now() - 1000),
    });
    expect(await repository.findSession(expiredId)).not.toBeNull();
    await repository.createSession({
      id: crypto.randomUUID(),
      schoolSubdomain: 'testalpha',
      expiresAt,
    });
    expect(await repository.findSession(expiredId)).toBeNull();
  });
});
