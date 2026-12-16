import { describe, expect, it } from 'vitest';
import {
  bulkAttendanceSchema,
  computeGradeBand,
  computePercentage,
  createAnnouncementSchema,
  createAttendanceSchema,
  createExamSchema,
  createFeePaymentSchema,
  createFeeStructureSchema,
  createLeadSchema,
  createLessonSchema,
  createParentSchema,
  createResultSchema,
  createStaffSchema,
  createStudentSchema,
  feePeriodsElapsed,
  isValidPhone,
  isValidSubdomain,
  normalizeSubdomain,
  registerSchoolSchema,
  summarizeAttendance,
  summarizeResults,
  updateLeadSchema,
  updateStudentSchema,
} from './index';

describe('tenant identifiers', () => {
  it('normalizes and validates subdomains', () => {
    expect(normalizeSubdomain(' Test-Alpha ')).toBe('test-alpha');
    expect(isValidSubdomain('test-alpha')).toBe(true);
    expect(isValidSubdomain('a')).toBe(false);
    expect(isValidSubdomain('bad_subdomain')).toBe(true);
    expect(normalizeSubdomain('bad_subdomain')).toBe('badsubdomain');
    expect(isValidSubdomain('!!!')).toBe(false);
  });

  it('blocks platform-reserved subdomains', () => {
    for (const reserved of ['api', 'www', 'admin', 'app', 'dashboard']) {
      expect(isValidSubdomain(reserved)).toBe(false);
    }
  });

  it('accepts 10-13 digit phone numbers', () => {
    expect(isValidPhone('9876543210')).toBe(true);
    expect(isValidPhone('+91 98765 43210')).toBe(true);
    expect(isValidPhone('12345')).toBe(false);
  });
});

describe('request schemas', () => {
  it('accepts a valid inquiry and trims text', () => {
    const parsed = createLeadSchema.parse({
      schoolSubdomain: 'testalpha',
      studentName: '  आरव शर्मा  ',
      parentName: ' राजेश शर्मा ',
      phone: '9876543210',
      className: 'कक्षा 6 (Class 6)',
      message: ' जानकारी चाहिए ',
      consent: true,
    });
    expect(parsed.studentName).toBe('आरव शर्मा');
    expect(parsed.parentName).toBe('राजेश शर्मा');
    expect(parsed.message).toBe('जानकारी चाहिए');
  });

  it('validates optimistic-locking versions on lead updates', () => {
    expect(
      updateLeadSchema.parse({ status: 'CONTACTED', expectedVersion: 3 })
    ).toMatchObject({ expectedVersion: 3 });
    // Version optional hai (purane clients ke liye)...
    expect(updateLeadSchema.parse({ notes: 'ok' })).not.toHaveProperty('expectedVersion');
    // ...lekin diya ho to non-negative integer hona chahiye.
    expect(() =>
      updateLeadSchema.parse({ status: 'CONTACTED', expectedVersion: -1 })
    ).toThrow();
    expect(() =>
      updateLeadSchema.parse({ status: 'CONTACTED', expectedVersion: 1.5 })
    ).toThrow();
    // Sirf expectedVersion bhejna kaafi nahi — koi asli field chahiye.
    expect(() => updateLeadSchema.parse({ expectedVersion: 1 })).toThrow();
  });

  it('rejects reserved or invalid school subdomains during onboarding', () => {
    const base = {
      displayNameHi: 'टेस्ट डेल्टा पब्लिक स्कूल',
      whatsappNumber: '919900000099',
      adminEmail: 'principal@testdelta.example.com',
      adminPassword: 'DeltaPass123',
      classes: ['कक्षा 1 (Class 1)'],
    };
    expect(() => registerSchoolSchema.parse({ ...base, subdomain: 'api' })).toThrow();
    expect(() => registerSchoolSchema.parse({ ...base, subdomain: 'testdelta' })).not.toThrow();
    // Weak password (no digit) and missing email are rejected.
    expect(() =>
      registerSchoolSchema.parse({ ...base, subdomain: 'testdelta', adminPassword: 'onlyletters' })
    ).toThrow();
    expect(() =>
      registerSchoolSchema.parse({ ...base, subdomain: 'testdelta', adminEmail: 'not-an-email' })
    ).toThrow();
  });

  it('validates student create and update schemas', () => {
    const parsed = createStudentSchema.parse({
      studentName: 'Aarav Sharma',
      phone: '9876543210',
      className: 'कक्षा 1 (Class 1)',
    });
    expect(parsed.status).toBe('ACTIVE');
    expect(parsed.parentName).toBe('');
    expect(parsed.admissionNo).toBeUndefined();

    expect(() =>
      createStudentSchema.parse({ studentName: 'A', phone: '9876543210', className: 'X' })
    ).toThrow();
    expect(() =>
      createStudentSchema.parse({ studentName: 'Aarav', phone: '12345', className: 'X' })
    ).toThrow();
    // 30 Feb jaisi nakliyati date reject hoti hai.
    expect(() =>
      createStudentSchema.parse({
        studentName: 'Aarav',
        phone: '9876543210',
        className: 'X',
        dateOfBirth: '2026-02-30',
      })
    ).toThrow();
    expect(() =>
      createStudentSchema.parse({
        studentName: 'Aarav',
        phone: '9876543210',
        className: 'X',
        gender: 'OTHER',
      })
    ).toThrow();

    expect(updateStudentSchema.parse({ status: 'GRADUATED', expectedVersion: 2 })).toMatchObject({
      status: 'GRADUATED',
      expectedVersion: 2,
    });
    // Sirf expectedVersion kaafi nahi — koi asli field chahiye.
    expect(() => updateStudentSchema.parse({ expectedVersion: 1 })).toThrow();
    expect(() => updateStudentSchema.parse({ status: 'WRONG' })).toThrow();
    // Nullable fields ko null karke clear karna valid update hai.
    expect(updateStudentSchema.parse({ dateOfBirth: null })).toMatchObject({ dateOfBirth: null });
  });

  it('computes grade bands, percentages and result summaries', () => {
    expect(computeGradeBand(100)).toBe('A1');
    expect(computeGradeBand(91)).toBe('A1');
    expect(computeGradeBand(90.99)).toBe('A2');
    expect(computeGradeBand(81)).toBe('A2');
    expect(computeGradeBand(71)).toBe('B1');
    expect(computeGradeBand(61)).toBe('B2');
    expect(computeGradeBand(51)).toBe('C1');
    expect(computeGradeBand(41)).toBe('C2');
    expect(computeGradeBand(33)).toBe('D1');
    expect(computeGradeBand(21)).toBe('D2');
    expect(computeGradeBand(20)).toBe('E');

    expect(computePercentage(85, 100)).toBe(85);
    expect(computePercentage(1, 3)).toBe(33.33);
    expect(computePercentage(10, 0)).toBe(0);

    expect(
      summarizeResults([
        { marksObtained: 85, maxMarks: 100 },
        { marksObtained: 100, maxMarks: 100 },
      ])
    ).toEqual({ totalObtained: 185, totalMax: 200, percentage: 92.5, grade: 'A1' });
    expect(summarizeResults([])).toEqual({
      totalObtained: 0,
      totalMax: 0,
      percentage: 0,
      grade: 'E',
    });

    expect(() =>
      createResultSchema.parse({
        subject: 'Maths',
        examName: 'Half Yearly',
        marksObtained: 101,
        maxMarks: 100,
      })
    ).toThrow();
    expect(
      createResultSchema.parse({
        subject: 'Maths',
        examName: 'Half Yearly',
        marksObtained: 100,
        maxMarks: 100,
      })
    ).toMatchObject({ marksObtained: 100, term: '' });
  });

  it('summarizes attendance and validates attendance schemas', () => {
    expect(
      summarizeAttendance([
        { status: 'PRESENT' },
        { status: 'PRESENT' },
        { status: 'LATE' },
        { status: 'HALF_DAY' },
        { status: 'ABSENT' },
      ])
    ).toEqual({
      present: 2,
      absent: 1,
      late: 1,
      halfDay: 1,
      total: 5,
      // (2 present + 1 late + 0.5 half-day) / 5 = 70%
      attendancePercentage: 70,
    });
    expect(summarizeAttendance([])).toEqual({
      present: 0,
      absent: 0,
      late: 0,
      halfDay: 0,
      total: 0,
      attendancePercentage: 0,
    });

    // Future date attendance ke liye valid nahi.
    expect(() =>
      createAttendanceSchema.parse({ date: '2999-01-01', status: 'PRESENT' })
    ).toThrow();
    expect(() =>
      createAttendanceSchema.parse({ date: '2026-02-30', status: 'PRESENT' })
    ).toThrow();
    expect(
      createAttendanceSchema.parse({ date: '2026-12-10', status: 'LATE' })
    ).toMatchObject({ date: '2026-12-10', status: 'LATE', notes: '' });

    expect(() => bulkAttendanceSchema.parse({ date: '2026-12-10', entries: [] })).toThrow();
    expect(
      bulkAttendanceSchema.parse({
        date: '2026-12-10',
        entries: [{ studentId: 's1', status: 'PRESENT' }],
      }).entries
    ).toHaveLength(1);
  });

  it('validates announcement schemas', () => {
    const parsed = createAnnouncementSchema.parse({
      title: 'छुट्टी की सूचना',
      body: 'कल स्कूल बंद रहेगा।',
    });
    expect(parsed.audience).toBe('ALL');
    expect(parsed.pinned).toBe(false);

    expect(() =>
      createAnnouncementSchema.parse({ title: '', body: 'x' })
    ).toThrow();
    expect(() =>
      createAnnouncementSchema.parse({ title: 'x', body: 'y', audience: 'HACKED' })
    ).toThrow();
    expect(() =>
      createAnnouncementSchema.parse({
        title: 'x',
        body: 'y',
        expiresAt: 'not-a-date',
      })
    ).toThrow();
  });

  it('validates staff create schema defaults and rejects bad email/type', () => {
    const parsed = createStaffSchema.parse({
      fullName: 'Sunita Sharma',
      designation: 'शिक्षक (Teacher)',
      phone: '9876543210',
    });
    expect(parsed.staffType).toBe('TEACHING');
    expect(parsed.status).toBe('ACTIVE');
    expect(parsed.subjectsTaught).toEqual([]);
    expect(parsed.classesAssigned).toEqual([]);

    expect(() =>
      createStaffSchema.parse({
        fullName: 'Sunita Sharma',
        designation: 'शिक्षक',
        phone: '9876543210',
        email: 'not-an-email',
      })
    ).toThrow();
    expect(() =>
      createStaffSchema.parse({
        fullName: 'Sunita Sharma',
        designation: 'शिक्षक',
        phone: '9876543210',
        staffType: 'PRINCIPAL',
      })
    ).toThrow();
  });

  it('validates exam schemas and result examId linkage', () => {
    const parsed = createExamSchema.parse({ title: 'Half Yearly Exam' });
    expect(parsed.examType).toBe('EXAM');
    expect(parsed.maxMarks).toBe(100);
    expect(parsed.className).toBeUndefined();
    // Exam ki tareekh future ho sakti hai (schedule) — isoDateSchema ka
    // no-future rule yahan laagu nahi hona chahiye.
    expect(createExamSchema.parse({ title: 'Future Exam', examDate: '2099-01-01' }).examDate).toBe('2099-01-01');

    expect(() =>
      createExamSchema.parse({ title: 'x', examType: 'QUIZ' })
    ).toThrow();
    expect(() =>
      createExamSchema.parse({ title: 'x', maxMarks: 0 })
    ).toThrow();

    // Result me examId diya ho to examName khaali chalega (naam exam se aayega).
    expect(
      createResultSchema.parse({
        subject: 'Maths',
        examId: 'exam-123',
        marksObtained: 80,
        maxMarks: 100,
      })
    ).toMatchObject({ examId: 'exam-123', examName: '' });
    // examId bhi nahi aur examName bhi nahi to reject.
    expect(() =>
      createResultSchema.parse({
        subject: 'Maths',
        marksObtained: 80,
        maxMarks: 100,
      })
    ).toThrow();
  });

  it('validates lesson time format and ordering', () => {
    const parsed = createLessonSchema.parse({
      className: 'कक्षा 6 (Class 6)',
      subject: 'गणित (Maths)',
      day: 'MONDAY',
      startTime: '09:00',
      endTime: '09:45',
    });
    expect(parsed.room).toBe('');
    expect(parsed.teacherId).toBeUndefined();

    expect(() =>
      createLessonSchema.parse({
        className: 'X',
        subject: 'Y',
        day: 'MONDAY',
        startTime: '09:45',
        endTime: '09:00',
      })
    ).toThrow();
    expect(() =>
      createLessonSchema.parse({
        className: 'X',
        subject: 'Y',
        day: 'MONDAY',
        startTime: '9am',
        endTime: '09:45',
      })
    ).toThrow();
    expect(() =>
      createLessonSchema.parse({
        className: 'X',
        subject: 'Y',
        day: 'SUNDAY',
        startTime: '09:00',
        endTime: '09:45',
      })
    ).toThrow();
  });

  it('validates parent schemas', () => {
    const parsed = createParentSchema.parse({
      fullName: 'Rajesh Sharma',
      phone: '9876543210',
    });
    expect(parsed.relation).toBe('');
    expect(parsed.email).toBeUndefined();

    expect(() =>
      createParentSchema.parse({ fullName: 'R', phone: '9876543210' })
    ).toThrow();
    expect(() =>
      createParentSchema.parse({
        fullName: 'Rajesh Sharma',
        phone: '12345',
      })
    ).toThrow();
    expect(() =>
      createParentSchema.parse({
        fullName: 'Rajesh Sharma',
        phone: '9876543210',
        email: 'not-an-email',
      })
    ).toThrow();
  });
});

describe('fee schemas and dues periods', () => {
  it('accepts fee structures with paisa amounts and valid academic years', () => {
    const parsed = createFeeStructureSchema.parse({
      title: 'मासिक शुल्क',
      className: 'Class 6',
      amountPaise: 100000,
      academicYear: '2026-27',
    });
    expect(parsed.frequency).toBe('MONTHLY');
    expect(parsed.active).toBe(true);
    // Future due date chalti hai (isoDateSchema ka no-future rule yahan lagu nahi).
    expect(
      createFeeStructureSchema.parse({
        title: 'वार्षिक शुल्क',
        className: 'Class 6',
        amountPaise: 1200000,
        academicYear: '2026-27',
        dueDate: '2027-03-31',
      }).dueDate
    ).toBe('2027-03-31');

    expect(() =>
      createFeeStructureSchema.parse({
        title: 'X',
        className: 'Class 6',
        amountPaise: 0,
        academicYear: '2026-27',
      })
    ).toThrow();
    expect(() =>
      createFeeStructureSchema.parse({
        title: 'X',
        className: 'Class 6',
        amountPaise: 100,
        academicYear: '2026-28',
      })
    ).toThrow();
    expect(() =>
      createFeeStructureSchema.parse({
        title: 'X',
        className: 'Class 6',
        amountPaise: 100,
        academicYear: '2026-27',
        dueDate: '2026-02-30',
      })
    ).toThrow();
  });

  it('enforces signed payment amounts by kind', () => {
    const base = { paidAt: '2026-06-15' };
    expect(createFeePaymentSchema.parse({ ...base, amountPaise: 500000 }).kind).toBe('PAYMENT');
    expect(
      createFeePaymentSchema.parse({ ...base, amountPaise: -1000, kind: 'REFUND' }).amountPaise
    ).toBe(-1000);
    expect(
      createFeePaymentSchema.parse({ ...base, amountPaise: -500, kind: 'ADJUSTMENT' }).kind
    ).toBe('ADJUSTMENT');

    expect(() => createFeePaymentSchema.parse({ ...base, amountPaise: 0 })).toThrow();
    expect(() => createFeePaymentSchema.parse({ ...base, amountPaise: -1000 })).toThrow();
    expect(() =>
      createFeePaymentSchema.parse({ ...base, amountPaise: 1000, kind: 'REFUND' })
    ).toThrow();
    // Future paidAt valid nahi (original bhugtan hamesha aaj tak ka hota hai).
    expect(() => createFeePaymentSchema.parse({ ...base, amountPaise: 100, paidAt: '2999-01-01' })).toThrow();
  });

  it('computes elapsed fee periods within the April–March academic year', () => {
    expect(feePeriodsElapsed('MONTHLY', '2026-27', '2026-03-31')).toBe(0);
    expect(feePeriodsElapsed('MONTHLY', '2026-27', '2026-04-01')).toBe(1);
    expect(feePeriodsElapsed('MONTHLY', '2026-27', '2026-08-31')).toBe(5);
    expect(feePeriodsElapsed('MONTHLY', '2026-27', '2027-03-31')).toBe(12);
    expect(feePeriodsElapsed('MONTHLY', '2026-27', '2027-09-30')).toBe(12);
    expect(feePeriodsElapsed('QUARTERLY', '2026-27', '2026-04-15')).toBe(1);
    expect(feePeriodsElapsed('QUARTERLY', '2026-27', '2026-08-15')).toBe(2);
    expect(feePeriodsElapsed('ANNUAL', '2026-27', '2026-03-31')).toBe(0);
    expect(feePeriodsElapsed('ANNUAL', '2026-27', '2026-04-01')).toBe(1);
    expect(feePeriodsElapsed('ONE_TIME', '2026-27', '2027-01-10')).toBe(1);
  });
});
