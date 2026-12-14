/**
 * प्रज्ञा मित्र (Pragya Mitra) - सिस्टम नियम (System Rules & Multi-Tenant Guards)
 * यह फ़ोल्डर (/rules) प्रोजेक्ट के सभी डोमेन नियमों, मल्टी-टेनेंट आइसोलेशन और स्टेटस वर्कफ़्लो को नियंत्रित करता है।
 */

export type LeadStatus = 'NEW' | 'CONTACTED' | 'VISITED' | 'ADMITTED' | 'LOST';

export const LEAD_STATUS_ORDER: LeadStatus[] = [
  'NEW',
  'CONTACTED',
  'VISITED',
  'ADMITTED',
  'LOST',
];

export const LEAD_STATUS_LABELS: Record<
  LeadStatus,
  { hi: string; en: string; bilingual: string }
> = {
  NEW: {
    hi: 'न्यू (नया)',
    en: 'New',
    bilingual: 'न्यू · New',
  },
  CONTACTED: {
    hi: 'कॉन्टैक्टेड (संपर्क किया)',
    en: 'Contacted',
    bilingual: 'कॉन्टैक्टेड · Contacted',
  },
  VISITED: {
    hi: 'विज़िटेड (स्कूल विज़िट)',
    en: 'Visited',
    bilingual: 'विज़िटेड · Visited',
  },
  ADMITTED: {
    hi: 'एडमिटेड (प्रवेश पूर्ण)',
    en: 'Admitted',
    bilingual: 'एडमिटेड · Admitted',
  },
  LOST: {
    hi: 'लॉस्ट (बंद)',
    en: 'Lost',
    bilingual: 'लॉस्ट · Lost',
  },
};

export interface FormFieldsConfig {
  studentName: boolean; // Always required core field
  parentName: boolean;
  phone: boolean; // Always required core field
  className: boolean; // Always required core field
  message: boolean;
}

export interface SchoolFeatureFlags {
  admissionInquiry: boolean; // मुख्य एडमिशन इन्क्वायरी मॉड्यूल ऑन/ऑफ
  whatsappNotification: boolean; // व्हाट्सएप नोटिफिकेशन ऑन/ऑफ
  referenceStatusLookup: boolean; // पैरेंट रेफरेंस नंबर स्टेटस चेक ऑन/ऑफ
}

export interface SchoolConfig {
  subdomain: string; // e.g., "nalanda", "gurukul"
  displayNameHi: string;
  displayNameEn: string;
  cityHi: string;
  cityEn: string;
  whatsappNumber: string; // 10-12 digit phone number e.g. "919876543210"
  adminPin: string; // Simple PIN/Password for Principal/Admin login
  adminEmail: string;
  classes: string[];
  visibleFields: FormFieldsConfig;
  features: SchoolFeatureFlags;
  createdAt: string;
}

export interface AdmissionLead {
  id: string;
  referenceNumber: string;
  schoolSubdomain: string; // Strict tenant isolation key
  studentName: string;
  parentName: string;
  phone: string;
  className: string;
  message: string;
  status: LeadStatus;
  notes: string;
  whatsappNotified: boolean;
  whatsappMessageText: string;
  whatsappUrl: string;
  /** DPDP: abhibhavak ne data use ke liye consent kab diya. */
  consentAt?: string | null;
  /**
   * Admin-edit revision (optimistic locking). `PATCH` me `expectedVersion`
   * bheja jaata hai; agar beech me kisi aur ne lead badal di to 409 milta hai
   * (last-write-wins nahi).
   */
  version: number;
  createdAt: string; // ISO timestamp
  updatedAt: string; // ISO timestamp
}

/**
 * Enrolled student. Admission lead se alag entity hai: lead inquiry hai,
 * student school ka asal record. `leadId`/`referenceNumber` us lead se link
 * rakhte hain jisse student bana (convert flow).
 */
export type StudentStatus = 'ACTIVE' | 'INACTIVE' | 'GRADUATED';

export const STUDENT_STATUS_ORDER: StudentStatus[] = ['ACTIVE', 'INACTIVE', 'GRADUATED'];

export const STUDENT_STATUS_LABELS: Record<
  StudentStatus,
  { hi: string; en: string; bilingual: string }
> = {
  ACTIVE: {
    hi: 'एक्टिव (पढ़ रहा है)',
    en: 'Active',
    bilingual: 'एक्टिव · Active',
  },
  INACTIVE: {
    hi: 'इनएक्टिव (बंद)',
    en: 'Inactive',
    bilingual: 'इनएक्टिव · Inactive',
  },
  GRADUATED: {
    hi: 'ग्रेजुएटेड (पास हो गया)',
    en: 'Graduated',
    bilingual: 'ग्रेजुएटेड · Graduated',
  },
};

export type StudentGender = 'MALE' | 'FEMALE';

export interface SchoolStudent {
  id: string;
  schoolSubdomain: string; // Strict tenant isolation key
  /** School ke andar unique admission number (lead convert par reference no). */
  admissionNo: string;
  /** Kis admission lead se bana, agar convert se bana hai to. */
  leadId: string | null;
  referenceNumber: string | null;
  studentName: string;
  parentName: string;
  phone: string;
  className: string;
  status: StudentStatus;
  /** YYYY-MM-DD ya null agar pata nahi. */
  dateOfBirth: string | null;
  gender: StudentGender | null;
  address: string;
  bloodGroup: string | null;
  notes: string;
  /** Optimistic-locking revision (lead jaisa hi pattern). */
  version: number;
  enrolledAt: string; // ISO timestamp
  createdAt: string; // ISO timestamp
  updatedAt: string; // ISO timestamp
}

/** CBSE-style grade bands (percentage se derive hote hain, store nahi hote). */
export type GradeBand = 'A1' | 'A2' | 'B1' | 'B2' | 'C1' | 'C2' | 'D1' | 'D2' | 'E';

export const GRADE_BANDS: GradeBand[] = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2', 'D1', 'D2', 'E'];

export function computePercentage(marksObtained: number, maxMarks: number): number {
  if (!maxMarks || maxMarks <= 0) return 0;
  return Math.round((marksObtained / maxMarks) * 10000) / 100;
}

export function computeGradeBand(percentage: number): GradeBand {
  if (percentage >= 91) return 'A1';
  if (percentage >= 81) return 'A2';
  if (percentage >= 71) return 'B1';
  if (percentage >= 61) return 'B2';
  if (percentage >= 51) return 'C1';
  if (percentage >= 41) return 'C2';
  if (percentage >= 33) return 'D1';
  if (percentage >= 21) return 'D2';
  return 'E';
}

/** Ek student ke results ka kul-jod (report card summary). */
export interface ResultSummary {
  totalObtained: number;
  totalMax: number;
  percentage: number;
  grade: GradeBand;
}

export function summarizeResults(
  results: Array<{ marksObtained: number; maxMarks: number }>
): ResultSummary {
  const totalObtained = results.reduce((sum, r) => sum + r.marksObtained, 0);
  const totalMax = results.reduce((sum, r) => sum + r.maxMarks, 0);
  const percentage = computePercentage(totalObtained, totalMax);
  return { totalObtained, totalMax, percentage, grade: computeGradeBand(percentage) };
}

/** Ek exam/subject ka result. `percentage` aur `grade` marks se derived hain. */
export interface StudentResult {
  id: string;
  schoolSubdomain: string;
  studentId: string;
  /** Agar result kisi exam entity se juda hai to uski id, warna null. */
  examId: string | null;
  subject: string;
  examName: string;
  term: string;
  marksObtained: number;
  maxMarks: number;
  percentage: number;
  grade: GradeBand;
  notes: string;
  recordedAt: string; // ISO timestamp
  createdAt: string; // ISO timestamp
  updatedAt: string; // ISO timestamp
}

/** Exam ya assignment — results in entities se link ho sakte hain. */
export type ExamType = 'EXAM' | 'ASSIGNMENT';

export const EXAM_TYPE_ORDER: ExamType[] = ['EXAM', 'ASSIGNMENT'];

export const EXAM_TYPE_LABELS: Record<
  ExamType,
  { hi: string; en: string; bilingual: string }
> = {
  EXAM: { hi: 'परीक्षा', en: 'Exam', bilingual: 'परीक्षा · Exam' },
  ASSIGNMENT: { hi: 'असाइनमेंट', en: 'Assignment', bilingual: 'असाइनमेंट · Assignment' },
};

export interface SchoolExam {
  id: string;
  schoolSubdomain: string;
  title: string;
  examType: ExamType;
  /** Sirf ek class ke liye ho to uska naam, warna null (saari kakshayein). */
  className: string | null;
  term: string;
  /** YYYY-MM-DD ya null. */
  examDate: string | null;
  maxMarks: number;
  notes: string;
  version: number;
  createdAt: string; // ISO timestamp
  updatedAt: string; // ISO timestamp
}

/** Timetable ka din (Mon–Sat, Indian schools ka aam hafta). */
export type LessonDay =
  | 'MONDAY'
  | 'TUESDAY'
  | 'WEDNESDAY'
  | 'THURSDAY'
  | 'FRIDAY'
  | 'SATURDAY';

export const LESSON_DAY_ORDER: LessonDay[] = [
  'MONDAY',
  'TUESDAY',
  'WEDNESDAY',
  'THURSDAY',
  'FRIDAY',
  'SATURDAY',
];

export const LESSON_DAY_LABELS: Record<
  LessonDay,
  { hi: string; en: string; bilingual: string }
> = {
  MONDAY: { hi: 'सोमवार', en: 'Monday', bilingual: 'सोमवार · Monday' },
  TUESDAY: { hi: 'मंगलवार', en: 'Tuesday', bilingual: 'मंगलवार · Tuesday' },
  WEDNESDAY: { hi: 'बुधवार', en: 'Wednesday', bilingual: 'बुधवार · Wednesday' },
  THURSDAY: { hi: 'गुरुवार', en: 'Thursday', bilingual: 'गुरुवार · Thursday' },
  FRIDAY: { hi: 'शुक्रवार', en: 'Friday', bilingual: 'शुक्रवार · Friday' },
  SATURDAY: { hi: 'शनिवार', en: 'Saturday', bilingual: 'शनिवार · Saturday' },
};

/** Ek timetable period: class × din × samay × vishay. */
export interface SchoolLesson {
  id: string;
  schoolSubdomain: string;
  className: string;
  subject: string;
  teacherId: string | null;
  day: LessonDay;
  /** HH:MM (24-hour) */
  startTime: string;
  /** HH:MM (24-hour) */
  endTime: string;
  period: number | null;
  room: string;
  notes: string;
  version: number;
  createdAt: string; // ISO timestamp
  updatedAt: string; // ISO timestamp
}

/**
 * Abhibhavak (guardian) record. Ek parent kai bachchon ka ho sakta hai aur
 * ek bachche ke kai parents (mata-pita/dada) — link student_parents table me hai.
 * Phone school ke andar unique hai (WhatsApp pehchan).
 */
export interface SchoolParent {
  id: string;
  schoolSubdomain: string; // Strict tenant isolation key
  fullName: string;
  /** Bachche se rishta, udaa. "पिता", "माता", "दादा" — free text. */
  relation: string;
  phone: string;
  email: string | null;
  address: string;
  notes: string;
  /** Optimistic-locking revision. */
  version: number;
  createdAt: string; // ISO timestamp
  updatedAt: string; // ISO timestamp
}

/** Daily attendance status. Re-marking (upsert) school register ka roz ka kaam hai. */
export type AttendanceStatus = 'PRESENT' | 'ABSENT' | 'LATE' | 'HALF_DAY';

export const ATTENDANCE_STATUS_ORDER: AttendanceStatus[] = [
  'PRESENT',
  'ABSENT',
  'LATE',
  'HALF_DAY',
];

export const ATTENDANCE_STATUS_LABELS: Record<
  AttendanceStatus,
  { hi: string; en: string; bilingual: string }
> = {
  PRESENT: { hi: 'उपस्थित', en: 'Present', bilingual: 'उपस्थित · Present' },
  ABSENT: { hi: 'अनुपस्थित', en: 'Absent', bilingual: 'अनुपस्थित · Absent' },
  LATE: { hi: 'देर से आया', en: 'Late', bilingual: 'देर से · Late' },
  HALF_DAY: { hi: 'आधा दिन', en: 'Half Day', bilingual: 'आधा दिन · Half Day' },
};

export interface AttendanceRecord {
  id: string;
  schoolSubdomain: string;
  studentId: string;
  /** YYYY-MM-DD */
  date: string;
  status: AttendanceStatus;
  notes: string;
  recordedBy: string;
  createdAt: string; // ISO timestamp
  updatedAt: string; // ISO timestamp
}

export interface AttendanceSummary {
  present: number;
  absent: number;
  late: number;
  halfDay: number;
  total: number;
  /** (present + late + halfDay×0.5) / total × 100, 2-decimal rounded. */
  attendancePercentage: number;
}

export function summarizeAttendance(
  records: Array<Pick<AttendanceRecord, 'status'>>
): AttendanceSummary {
  const summary: AttendanceSummary = {
    present: 0,
    absent: 0,
    late: 0,
    halfDay: 0,
    total: records.length,
    attendancePercentage: 0,
  };
  for (const record of records) {
    summary[record.status === 'HALF_DAY' ? 'halfDay' : record.status.toLowerCase() as 'present' | 'absent' | 'late'] += 1;
  }
  if (summary.total > 0) {
    const effective =
      summary.present + summary.late + summary.halfDay * 0.5;
    summary.attendancePercentage =
      Math.round((effective / summary.total) * 10000) / 100;
  }
  return summary;
}

/** Announcement kis ke liye hai. Public listing ALL + apni audience dikhati hai. */
export type AnnouncementAudience = 'ALL' | 'STUDENTS' | 'PARENTS' | 'STAFF';

export const ANNOUNCEMENT_AUDIENCE_ORDER: AnnouncementAudience[] = [
  'ALL',
  'STUDENTS',
  'PARENTS',
  'STAFF',
];

export const ANNOUNCEMENT_AUDIENCE_LABELS: Record<
  AnnouncementAudience,
  { hi: string; en: string; bilingual: string }
> = {
  ALL: { hi: 'सभी के लिए', en: 'Everyone', bilingual: 'सभी · Everyone' },
  STUDENTS: { hi: 'छात्रों के लिए', en: 'Students', bilingual: 'छात्र · Students' },
  PARENTS: { hi: 'अभिभावकों के लिए', en: 'Parents', bilingual: 'अभिभावक · Parents' },
  STAFF: { hi: 'स्टाफ के लिए', en: 'Staff', bilingual: 'स्टाफ · Staff' },
};

export interface SchoolAnnouncement {
  id: string;
  schoolSubdomain: string;
  title: string;
  body: string;
  audience: AnnouncementAudience;
  /** Sirf ek class ke liye ho to uska naam, warna null (poora school). */
  className: string | null;
  pinned: boolean;
  publishedAt: string; // ISO timestamp
  expiresAt: string | null; // ISO timestamp
  createdBy: string;
  version: number;
  createdAt: string; // ISO timestamp
  updatedAt: string; // ISO timestamp
}

/** Staff prakar: padhane wala (teacher) ya dusra staff. */
export type StaffType = 'TEACHING' | 'NON_TEACHING';

export const STAFF_TYPE_ORDER: StaffType[] = ['TEACHING', 'NON_TEACHING'];

export const STAFF_TYPE_LABELS: Record<
  StaffType,
  { hi: string; en: string; bilingual: string }
> = {
  TEACHING: { hi: 'शिक्षक', en: 'Teaching', bilingual: 'शिक्षक · Teaching' },
  NON_TEACHING: { hi: 'गैर-शिक्षण स्टाफ', en: 'Non-Teaching', bilingual: 'गैर-शिक्षण · Non-Teaching' },
};

export type StaffStatus = 'ACTIVE' | 'INACTIVE';

export const STAFF_STATUS_ORDER: StaffStatus[] = ['ACTIVE', 'INACTIVE'];

export const STAFF_STATUS_LABELS: Record<
  StaffStatus,
  { hi: string; en: string; bilingual: string }
> = {
  ACTIVE: { hi: 'एक्टिव (कार्यरत)', en: 'Active', bilingual: 'एक्टिव · Active' },
  INACTIVE: { hi: 'इनएक्टिव (बंद)', en: 'Inactive', bilingual: 'इनएक्टिव · Inactive' },
};

/** Ek staff/teacher record. Staff code school ke andar unique hai. */
export interface SchoolStaffMember {
  id: string;
  schoolSubdomain: string; // Strict tenant isolation key
  staffCode: string;
  fullName: string;
  designation: string;
  staffType: StaffType;
  phone: string;
  email: string | null;
  qualification: string | null;
  subjectsTaught: string[];
  classesAssigned: string[];
  /** YYYY-MM-DD ya null. */
  dateOfBirth: string | null;
  /** YYYY-MM-DD ya null. */
  joinedAt: string | null;
  status: StaffStatus;
  notes: string;
  /** Optimistic-locking revision. */
  version: number;
  createdAt: string; // ISO timestamp
  updatedAt: string; // ISO timestamp
}

/** Fees: kaksha-war shulk sir aur chhatr-war bhugtan ledger. */
export type FeeFrequency = 'MONTHLY' | 'QUARTERLY' | 'ANNUAL' | 'ONE_TIME';

export const FEE_FREQUENCY_ORDER: FeeFrequency[] = [
  'MONTHLY',
  'QUARTERLY',
  'ANNUAL',
  'ONE_TIME',
];

export const FEE_FREQUENCY_LABELS: Record<
  FeeFrequency,
  { hi: string; en: string; bilingual: string }
> = {
  MONTHLY: { hi: 'मासिक (हर महीने)', en: 'Monthly', bilingual: 'मासिक · Monthly' },
  QUARTERLY: { hi: 'त्रैमासिक', en: 'Quarterly', bilingual: 'त्रैमासिक · Quarterly' },
  ANNUAL: { hi: 'वार्षिक (साल में एक बार)', en: 'Annual', bilingual: 'वार्षिक · Annual' },
  ONE_TIME: { hi: 'एकमुश्त (सिर्फ़ एक बार)', en: 'One-time', bilingual: 'एकमुश्त · One-time' },
};

/**
 * Bhugtan ka prakar. Ledger insert-only hai: galat entry edit/delete nahi
 * hoti, uska ulta ADJUSTMENT/REFUND entry banta hai — isliye amountPaise
 * signed hai (PAYMENT > 0, REFUND < 0, ADJUSTMENT dono dishaon me ho sakta hai).
 */
export type FeePaymentKind = 'PAYMENT' | 'REFUND' | 'ADJUSTMENT';

export const FEE_PAYMENT_KIND_ORDER: FeePaymentKind[] = ['PAYMENT', 'REFUND', 'ADJUSTMENT'];

export const FEE_PAYMENT_KIND_LABELS: Record<
  FeePaymentKind,
  { hi: string; en: string; bilingual: string }
> = {
  PAYMENT: { hi: 'भुगतान', en: 'Payment', bilingual: 'भुगतान · Payment' },
  REFUND: { hi: 'वापसी', en: 'Refund', bilingual: 'वापसी · Refund' },
  ADJUSTMENT: { hi: 'समायोजन', en: 'Adjustment', bilingual: 'समायोजन · Adjustment' },
};

export type FeePaymentMode = 'CASH' | 'UPI' | 'CHEQUE' | 'ONLINE';

export const FEE_PAYMENT_MODE_ORDER: FeePaymentMode[] = ['CASH', 'UPI', 'CHEQUE', 'ONLINE'];

export const FEE_PAYMENT_MODE_LABELS: Record<
  FeePaymentMode,
  { hi: string; en: string; bilingual: string }
> = {
  CASH: { hi: 'नकद', en: 'Cash', bilingual: 'नकद · Cash' },
  UPI: { hi: 'UPI', en: 'UPI', bilingual: 'UPI · UPI' },
  CHEQUE: { hi: 'चेक', en: 'Cheque', bilingual: 'चेक · Cheque' },
  ONLINE: { hi: 'ऑनलाइन', en: 'Online', bilingual: 'ऑनलाइन · Online' },
};

/** Ek kaksha ke liye ek shulk sir (udaa. "मासिक शुल्क 2026-27"). Amount hamesha paisa me (integer). */
export interface SchoolFeeStructure {
  id: string;
  schoolSubdomain: string; // Strict tenant isolation key
  title: string;
  className: string;
  /** Paisa me (₹1 = 100). Float kabhi nahi — paisa-rounding bugs se bachne ke liye. */
  amountPaise: number;
  frequency: FeeFrequency;
  /** "2026-27" प्रारूप; academic year April se March tak mana jata hai. */
  academicYear: string;
  /** YYYY-MM-DD ya null (koi due date tay nahi). */
  dueDate: string | null;
  active: boolean;
  notes: string;
  /** Optimistic-locking revision. */
  version: number;
  createdAt: string; // ISO timestamp
  updatedAt: string; // ISO timestamp
}

/**
 * Ek bhugtan/refund/samajonan entry — insert-only ledger ka record.
 * `amountPaise` signed hai: PAYMENT dhanatmak, REFUND rinaatmak, ADJUSTMENT
 * kisi bhi disha me (lekin kabhi shunya nahi).
 */
export interface SchoolFeePayment {
  id: string;
  schoolSubdomain: string;
  studentId: string;
  /** Kis shulk sir ke viruddh bhugtan hai; ad-hoc bhugtan par null. */
  structureId: string | null;
  /** Signed paisa (PAYMENT > 0, REFUND < 0, ADJUSTMENT ≠ 0). */
  amountPaise: number;
  kind: FeePaymentKind;
  mode: FeePaymentMode;
  /** YYYY-MM-DD (actual bhugtan ki tithi). */
  paidAt: string;
  /** School ke andar unique, server-generated (udaa. "RCP-0001"). */
  receiptNo: string;
  /** Entry likhne wala admin (session subdomain/email). */
  recordedBy: string;
  notes: string;
  createdAt: string; // ISO timestamp
}

/** Ek chhatr ki dues sthiti: kitna banna tha, kitna mila, kitna bacha. Sab paisa me. */
export interface FeeDuesRow {
  studentId: string;
  studentName: string;
  admissionNo: string;
  className: string;
  expectedPaise: number;
  collectedPaise: number;
  /** expected − collected. Rinaatmak matlab advance/adhik jama. */
  balancePaise: number;
}

/** Academic year "2026-27" ka shuruaat saal (2026). */
export function academicYearStartYear(academicYear: string): number {
  const year = Number.parseInt(academicYear.slice(0, 4), 10);
  return Number.isFinite(year) ? year : NaN;
}

/**
 * Academic year (April–Mar, 12 mahine) me `asOf` tak kitne shulk periods
 * beet gaye — dues ke "expected" hisab ka ekmatra strot (dono repos yahi use karte hain).
 */
export function feePeriodsElapsed(
  frequency: FeeFrequency,
  academicYear: string,
  asOf: string
): number {
  const startYear = academicYearStartYear(academicYear);
  if (!Number.isFinite(startYear)) return 0;
  const [year, month] = asOf.split('-').map((part) => Number.parseInt(part, 10));
  if (!year || !month) return 0;
  const rawMonths = (year - startYear) * 12 + (month - 4) + 1;
  const months = Math.max(0, Math.min(12, rawMonths));
  switch (frequency) {
    case 'MONTHLY':
      return months;
    case 'QUARTERLY':
      return Math.ceil(months / 3);
    case 'ANNUAL':
    case 'ONE_TIME':
      return months > 0 ? 1 : 0;
  }
}

/**
 * नियम 1: सबडोमेन सामान्यीकरण (Subdomain Normalization & Validation)
 */
export function normalizeSubdomain(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9-]/g, '')
    .replace(/^-+|-+$/g, '');
}

const RESERVED_SUBDOMAINS = new Set([
  'www',
  'api',
  'app',
  'admin',
  'mail',
  'ftp',
  'dev',
  'staging',
  'static',
  'assets',
  'cdn',
  'status',
  'support',
  'docs',
  'blog',
  'dashboard',
]);

export function isValidSubdomain(subdomain: string): boolean {
  const cleaned = normalizeSubdomain(subdomain);
  return (
    cleaned.length >= 2 &&
    cleaned.length <= 32 &&
    /^[a-z0-9-]+$/.test(cleaned) &&
    !RESERVED_SUBDOMAINS.has(cleaned)
  );
}

/**
 * नियम 2: कठोर मल्टी-टेनेंट डेटा आइसोलेशन (Strict Multi-Tenant Isolation Rule)
 * कोई भी स्कूल किसी दूसरे स्कूल की लीड्स या सेटिंग्स नहीं देख सकता।
 */
export function assertTenantAccess(
  authenticatedSchoolSubdomain: string | null | undefined,
  requestedSchoolSubdomain: string
): void {
  const authClean = normalizeSubdomain(authenticatedSchoolSubdomain || '');
  const reqClean = normalizeSubdomain(requestedSchoolSubdomain || '');
  if (!authClean || authClean !== reqClean) {
    throw new Error(
      `TENANT_ISOLATION_VIOLATION: स्कूल '${authClean || 'ANONYMOUS'}' को स्कूल '${reqClean}' का डेटा देखने या बदलने की अनुमति नहीं है।`
    );
  }
}

/**
 * नियम 3: फ़ोन नंबर सत्यापन (10-digit Indian mobile or international format)
 */
export function sanitizePhone(phone: string): string {
  return phone.replace(/[^\d+]/g, '').trim();
}

export function isValidPhone(phone: string): boolean {
  const digitsOnly = phone.replace(/\D/g, '');
  return digitsOnly.length >= 10 && digitsOnly.length <= 13;
}
