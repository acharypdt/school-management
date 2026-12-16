import { and, asc, desc, eq, gte, inArray, lt, lte, sql } from 'drizzle-orm';
import {
  LEAD_STATUS_ORDER,
  academicYearStartYear,
  computeGradeBand,
  computePercentage,
  feePeriodsElapsed,
} from '@pragya/shared';
import type {
  AdmissionLead,
  AnnouncementAudience,
  AttendanceRecord,
  AttendanceStatus,
  AuditEntry,
  DashboardCounts,
  ExamType,
  FeeDuesRow,
  FeeFrequency,
  FeePaymentKind,
  FeePaymentMode,
  FormFieldsConfig,
  LeadStatus,
  LessonDay,
  SchoolAnnouncement,
  SchoolConfig,
  SchoolExam,
  SchoolFeePayment,
  SchoolFeeStructure,
  SchoolFeatureFlags,
  SchoolLesson,
  SchoolParent,
  SchoolStaffMember,
  SchoolStudent,
  StaffStatus,
  StaffType,
  StudentGender,
  StudentResult,
  StudentStatus,
} from '@pragya/shared';
import { normalizeSubdomain } from '@pragya/shared';
import type { Database } from './client';
import {
  announcements,
  attendanceRecords,
  auditLogs,
  exams,
  feePayments,
  feeStructures,
  leads,
  lessons,
  parents,
  passwordResets,
  schools,
  sessions,
  staffMembers,
  studentParents,
  studentResults,
  students,
  type AnnouncementRow,
  type AttendanceRow,
  type ExamRow,
  type FeePaymentRow,
  type FeeStructureRow,
  type LeadRow,
  type LessonRow,
  type ParentRow,
  type SchoolRow,
  type SessionRow,
  type StaffRow,
  type StudentResultRow,
  type StudentRow,
} from './schema';

export interface SchoolRecord {
  id: string;
  subdomain: string;
  displayNameHi: string;
  displayNameEn: string;
  cityHi: string;
  cityEn: string;
  whatsappNumber: string;
  adminPinHash: string | null;
  adminPasswordHash: string | null;
  adminEmail: string;
  classes: string[];
  visibleFields: FormFieldsConfig;
  features: SchoolFeatureFlags;
  createdAt: string;
  failedLoginAttempts: number;
  lockedUntil: string | null;
}


export interface NewAuditEntry {
  schoolSubdomain: string;
  actor: string;
  action: string;
  entityType: string;
  entityId: string;
  details?: Record<string, unknown>;
}

export interface CreateSchoolRecordInput {
  subdomain: string;
  displayNameHi: string;
  displayNameEn: string;
  cityHi: string;
  cityEn: string;
  whatsappNumber: string;
  adminPinHash?: string | null;
  adminPasswordHash?: string | null;
  adminEmail: string;
  classes: string[];
  visibleFields: FormFieldsConfig;
  features: SchoolFeatureFlags;
  createdAt: string;
}

export interface UpdateSchoolPatch {
  displayNameHi: string;
  displayNameEn: string;
  cityHi: string;
  cityEn: string;
  whatsappNumber: string;
  classes: string[];
  visibleFields: FormFieldsConfig;
  features: SchoolFeatureFlags;
  updatedAt: string;
}

export interface LeadPageQuery {
  className?: string;
  status?: LeadStatus | 'ALL';
  dateRange?: 'ALL' | 'TODAY' | 'THIS_WEEK' | string;
  searchQuery?: string;
  limit: number;
  offset: number;
  now?: Date;
}

export interface LeadPage {
  leads: AdmissionLead[];
  totalCount: number;
}

export interface StudentPageQuery {
  className?: string;
  status?: StudentStatus | 'ALL';
  searchQuery?: string;
  limit: number;
  offset: number;
}

export interface StudentPage {
  students: SchoolStudent[];
  totalCount: number;
}

export interface ResultListQuery {
  examName?: string;
  term?: string;
  searchQuery?: string;
}

export interface AttendanceListQuery {
  from?: string;
  to?: string;
  status?: AttendanceStatus | 'ALL';
}

export interface AnnouncementPageQuery {
  audience?: AnnouncementAudience | 'ALL';
  /** Public listing mode: 'ALL' audience + ye wali audience dono dikhao. */
  publicAudience?: 'PARENTS' | 'STUDENTS';
  className?: string;
  searchQuery?: string;
  /** Sirf published aur expiry ke andar wali (public listing ke liye). */
  activeOnly?: boolean;
  now?: Date;
  limit: number;
  offset: number;
}

export interface AnnouncementPage {
  announcements: SchoolAnnouncement[];
  totalCount: number;
}

export interface StaffPageQuery {
  staffType?: StaffType | 'ALL';
  status?: StaffStatus | 'ALL';
  searchQuery?: string;
  limit: number;
  offset: number;
}

export interface StaffPage {
  staff: SchoolStaffMember[];
  totalCount: number;
}

export interface ExamPageQuery {
  examType?: ExamType | 'ALL';
  className?: string;
  searchQuery?: string;
  limit: number;
  offset: number;
}

export interface ExamPage {
  exams: SchoolExam[];
  totalCount: number;
}

export interface LessonPageQuery {
  className?: string;
  day?: LessonDay | 'ALL';
  searchQuery?: string;
  limit: number;
  offset: number;
}

export interface LessonPage {
  lessons: SchoolLesson[];
  totalCount: number;
}

export interface ParentPageQuery {
  searchQuery?: string;
  limit: number;
  offset: number;
}

export interface ParentPage {
  parents: SchoolParent[];
  totalCount: number;
}

export interface FeeStructurePageQuery {
  className?: string;
  academicYear?: string;
  /** `true`/`false` sirf wahi waale; `'ALL'` ya undefined = dono. */
  active?: boolean | 'ALL';
  searchQuery?: string;
  limit: number;
  offset: number;
}

export interface FeeStructurePage {
  structures: SchoolFeeStructure[];
  totalCount: number;
}

/** Nayi bhugtan entry ka input — receipt number repository banata hai. */
export interface NewFeePaymentInput {
  id: string;
  schoolSubdomain: string;
  studentId: string;
  structureId: string | null;
  /** Signed paisa: PAYMENT > 0, REFUND < 0, ADJUSTMENT ≠ 0. */
  amountPaise: number;
  kind: FeePaymentKind;
  mode: FeePaymentMode;
  paidAt: string;
  notes: string;
  recordedBy: string;
  createdAt: string;
}

export interface FeeDuesRepoQuery {
  className?: string;
  academicYear: string;
  /** YYYY-MM-DD — is tithi tak beetey periods ka expected hisab. */
  asOf: string;
}

/** Receipt number ka sthayi format: school ke andar sequence (RCP-0001...). */
export function formatReceiptNo(sequence: number): string {
  return `RCP-${String(sequence).padStart(4, '0')}`;
}

export interface SessionRecord {
  id: string;
  schoolSubdomain: string;
  createdAt: string;
  expiresAt: string;
  revokedAt: string | null;
}

export interface Repository {
  listSchools(): Promise<SchoolRecord[]>;
  getSchool(subdomain: string): Promise<SchoolRecord | null>;
  createSchool(input: CreateSchoolRecordInput): Promise<SchoolRecord>;
  updateSchool(subdomain: string, patch: UpdateSchoolPatch): Promise<SchoolRecord | null>;
  listLeads(schoolSubdomain: string): Promise<AdmissionLead[]>;
  /** SQL-level filter + pagination; counts ke liye alag full-scan nahi karta. */
  listLeadsPage(schoolSubdomain: string, query: LeadPageQuery): Promise<LeadPage>;
  /** Dashboard KPI counts — SQL aggregation, poora dataset JS me nahi lata. */
  getDashboardCounts(
    schoolSubdomain: string,
    schoolClasses: string[],
    now?: Date
  ): Promise<DashboardCounts>;
  createLead(lead: AdmissionLead): Promise<AdmissionLead>;
  updateLead(
    schoolSubdomain: string,
    leadId: string,
    updates: {
      status?: LeadStatus;
      notes?: string;
      updatedAt: string;
      /** Diya ho to stale revision par LeadConflictError (409) throw hota hai. */
      expectedVersion?: number;
    }
  ): Promise<AdmissionLead | null>;
  findLeadByReference(
    schoolSubdomain: string,
    referenceNumber: string
  ): Promise<AdmissionLead | null>;
  /** Ek lead usi school ki hai ya nahi (convert-to-student flow ke liye). */
  findLeadById(schoolSubdomain: string, leadId: string): Promise<AdmissionLead | null>;
  /** Naya enrolled student banao; admission number school me unique rakho. */
  createStudent(student: SchoolStudent): Promise<SchoolStudent>;
  findStudentById(schoolSubdomain: string, studentId: string): Promise<SchoolStudent | null>;
  /** Bulk validation ke liye: kai ids ek query me (tenant-scoped). */
  listStudentsByIds(schoolSubdomain: string, studentIds: string[]): Promise<SchoolStudent[]>;
  findStudentByAdmissionNo(
    schoolSubdomain: string,
    admissionNo: string
  ): Promise<SchoolStudent | null>;
  /** Convert dedupe ke liye: is lead se student pehle hi bana hai kya? */
  findStudentByLeadId(schoolSubdomain: string, leadId: string): Promise<SchoolStudent | null>;
  /** Survey-level filter + pagination (leads jaisa SQL pattern). */
  listStudentsPage(schoolSubdomain: string, query: StudentPageQuery): Promise<StudentPage>;
  updateStudent(
    schoolSubdomain: string,
    studentId: string,
    updates: {
      studentName?: string;
      parentName?: string;
      phone?: string;
      className?: string;
      status?: StudentStatus;
      dateOfBirth?: string | null;
      gender?: StudentGender | null;
      address?: string;
      bloodGroup?: string | null;
      notes?: string;
      updatedAt: string;
      expectedVersion?: number;
    }
  ): Promise<SchoolStudent | null>;
  /** Naya result banao (percentage/grade marks se derived hain). */
  createResult(result: Omit<StudentResult, 'percentage' | 'grade'>): Promise<StudentResult>;
  /** Ek student ke saare results, exam/subject order me report-jaisa. */
  listResultsByStudent(
    schoolSubdomain: string,
    studentId: string,
    query?: ResultListQuery
  ): Promise<StudentResult[]>;
  findResultById(schoolSubdomain: string, resultId: string): Promise<StudentResult | null>;
  updateResult(
    schoolSubdomain: string,
    resultId: string,
    updates: {
      subject?: string;
      examName?: string;
      examId?: string | null;
      term?: string;
      marksObtained?: number;
      maxMarks?: number;
      notes?: string;
      updatedAt: string;
    }
  ): Promise<StudentResult | null>;
  deleteResult(schoolSubdomain: string, resultId: string): Promise<boolean>;
  /**
   * Ek din ki attendance set karo: pehle se record hai to update (created=false),
   * warna naya banao (created=true). Register correction isi upsert se hota hai.
   */
  upsertAttendance(
    record: AttendanceRecord
  ): Promise<{ record: AttendanceRecord; created: boolean }>;
  listAttendanceByStudent(
    schoolSubdomain: string,
    studentId: string,
    query?: AttendanceListQuery
  ): Promise<AttendanceRecord[]>;
  /** Ek din ke saare records (class register view ke liye). */
  listAttendanceByDate(schoolSubdomain: string, date: string): Promise<AttendanceRecord[]>;
  findAttendanceById(
    schoolSubdomain: string,
    attendanceId: string
  ): Promise<AttendanceRecord | null>;
  updateAttendance(
    schoolSubdomain: string,
    attendanceId: string,
    updates: { status?: AttendanceStatus; notes?: string; updatedAt: string }
  ): Promise<AttendanceRecord | null>;
  deleteAttendance(schoolSubdomain: string, attendanceId: string): Promise<boolean>;
  createAnnouncement(announcement: SchoolAnnouncement): Promise<SchoolAnnouncement>;
  listAnnouncementsPage(
    schoolSubdomain: string,
    query: AnnouncementPageQuery
  ): Promise<AnnouncementPage>;
  findAnnouncementById(
    schoolSubdomain: string,
    announcementId: string
  ): Promise<SchoolAnnouncement | null>;
  updateAnnouncement(
    schoolSubdomain: string,
    announcementId: string,
    updates: {
      title?: string;
      body?: string;
      audience?: AnnouncementAudience;
      className?: string | null;
      pinned?: boolean;
      expiresAt?: string | null;
      updatedAt: string;
      expectedVersion?: number;
    }
  ): Promise<SchoolAnnouncement | null>;
  deleteAnnouncement(schoolSubdomain: string, announcementId: string): Promise<boolean>;
  /** Naya staff record; staff code school me unique (duplicate par error). */
  createStaffMember(member: SchoolStaffMember): Promise<SchoolStaffMember>;
  findStaffById(schoolSubdomain: string, staffId: string): Promise<SchoolStaffMember | null>;
  findStaffByCode(
    schoolSubdomain: string,
    staffCode: string
  ): Promise<SchoolStaffMember | null>;
  listStaffPage(schoolSubdomain: string, query: StaffPageQuery): Promise<StaffPage>;
  updateStaffMember(
    schoolSubdomain: string,
    staffId: string,
    updates: {
      fullName?: string;
      designation?: string;
      staffType?: StaffType;
      phone?: string;
      email?: string | null;
      qualification?: string | null;
      subjectsTaught?: string[];
      classesAssigned?: string[];
      dateOfBirth?: string | null;
      joinedAt?: string | null;
      status?: StaffStatus;
      notes?: string;
      updatedAt: string;
      expectedVersion?: number;
    }
  ): Promise<SchoolStaffMember | null>;
  createExam(exam: SchoolExam): Promise<SchoolExam>;
  listExamsPage(schoolSubdomain: string, query: ExamPageQuery): Promise<ExamPage>;
  findExamById(schoolSubdomain: string, examId: string): Promise<SchoolExam | null>;
  updateExam(
    schoolSubdomain: string,
    examId: string,
    updates: {
      title?: string;
      examType?: ExamType;
      className?: string | null;
      term?: string;
      examDate?: string | null;
      maxMarks?: number;
      notes?: string;
      updatedAt: string;
      expectedVersion?: number;
    }
  ): Promise<SchoolExam | null>;
  deleteExam(schoolSubdomain: string, examId: string): Promise<boolean>;
  createLesson(lesson: SchoolLesson): Promise<SchoolLesson>;
  listLessonsPage(schoolSubdomain: string, query: LessonPageQuery): Promise<LessonPage>;
  findLessonById(schoolSubdomain: string, lessonId: string): Promise<SchoolLesson | null>;
  updateLesson(
    schoolSubdomain: string,
    lessonId: string,
    updates: {
      className?: string;
      subject?: string;
      teacherId?: string | null;
      day?: LessonDay;
      startTime?: string;
      endTime?: string;
      period?: number | null;
      room?: string;
      notes?: string;
      updatedAt: string;
      expectedVersion?: number;
    }
  ): Promise<SchoolLesson | null>;
  deleteLesson(schoolSubdomain: string, lessonId: string): Promise<boolean>;
  /** Naya guardian banao; phone school ke andar unique (duplicate par error). */
  createParent(parent: SchoolParent): Promise<SchoolParent>;
  findParentById(schoolSubdomain: string, parentId: string): Promise<SchoolParent | null>;
  listParentsPage(schoolSubdomain: string, query: ParentPageQuery): Promise<ParentPage>;
  updateParent(
    schoolSubdomain: string,
    parentId: string,
    updates: {
      fullName?: string;
      relation?: string;
      phone?: string;
      email?: string | null;
      address?: string;
      notes?: string;
      updatedAt: string;
      expectedVersion?: number;
    }
  ): Promise<SchoolParent | null>;
  deleteParent(schoolSubdomain: string, parentId: string): Promise<boolean>;
  /** Student-parent link banao; pehle se link ho to false (dobara nahi banta). */
  linkStudentParent(
    schoolSubdomain: string,
    studentId: string,
    parentId: string
  ): Promise<boolean>;
  unlinkStudentParent(
    schoolSubdomain: string,
    studentId: string,
    parentId: string
  ): Promise<boolean>;
  listParentsByStudent(
    schoolSubdomain: string,
    studentId: string
  ): Promise<SchoolParent[]>;
  listStudentsByParent(
    schoolSubdomain: string,
    parentId: string
  ): Promise<SchoolStudent[]>;
  /** Naya shulk sir banao; ek hi kaksha/year me ek hi naam (duplicate par error). */
  createFeeStructure(structure: SchoolFeeStructure): Promise<SchoolFeeStructure>;
  listFeeStructuresPage(
    schoolSubdomain: string,
    query: FeeStructurePageQuery
  ): Promise<FeeStructurePage>;
  findFeeStructureById(
    schoolSubdomain: string,
    structureId: string
  ): Promise<SchoolFeeStructure | null>;
  updateFeeStructure(
    schoolSubdomain: string,
    structureId: string,
    updates: {
      title?: string;
      className?: string;
      amountPaise?: number;
      frequency?: FeeFrequency;
      academicYear?: string;
      dueDate?: string | null;
      active?: boolean;
      notes?: string;
      updatedAt: string;
      expectedVersion?: number;
    }
  ): Promise<SchoolFeeStructure | null>;
  /**
   * Ledger entry likho (insert-only — edit/delete nahi). Receipt number
   * school ke andar sequence se banta hai; takraav par implementation retry karta hai.
   */
  createFeePayment(input: NewFeePaymentInput): Promise<SchoolFeePayment>;
  /** Ek chhatr ki saari bhugtan entries, sabse nayi pehle. */
  listFeePaymentsByStudent(
    schoolSubdomain: string,
    studentId: string
  ): Promise<SchoolFeePayment[]>;
  /** Kaksha-war dues: expected (beetey periods × shulk) vs collected (signed kul). */
  listFeeDues(schoolSubdomain: string, query: FeeDuesRepoQuery): Promise<FeeDuesRow[]>;
  /** Galat PIN par counter badhao; limit cross hone par account lock karo. */
  recordLoginFailure(
    subdomain: string,
    maxAttempts: number,
    lockMs: number
  ): Promise<{ attempts: number; lockedUntil: string | null }>;
  /** Successful login par counter aur lock clear karo. */
  resetLoginFailures(subdomain: string): Promise<void>;
  /** School ka admin PIN hash badlo (legacy; kept for migration window). */
  updateAdminPin(subdomain: string, adminPinHash: string): Promise<boolean>;
  /** Email se school dhundo (login/forgot). Email case-insensitive compare hota hai. */
  getSchoolByEmail(email: string): Promise<SchoolRecord | null>;
  /** Admin password hash set karo (signup, change-password, reset). */
  updateAdminPassword(subdomain: string, adminPasswordHash: string): Promise<boolean>;
  /** Forgot-password token banao (purane unused tokens invalidate karke). */
  createPasswordReset(
    subdomain: string,
    tokenHash: string,
    expiresAt: Date
  ): Promise<void>;
  /** Token hash se school subdomain lao (expiry/used check caller karta hai). */
  findPasswordReset(tokenHash: string): Promise<{ subdomain: string; expiresAt: string; usedAt: string | null } | null>;
  /** Token ko single-use mark karo. */
  consumePasswordReset(tokenHash: string): Promise<boolean>;
  /** School ke saare pending reset tokens invalidate karo (password change par). */
  invalidatePasswordResets(subdomain: string): Promise<void>;
  /** Server-side session row banao (JWT `jti` hi id hai). */
  createSession(input: { id: string; schoolSubdomain: string; expiresAt: Date }): Promise<void>;
  /** jti se session row lao; expiry/revocation caller (middleware) check karta hai. */
  findSession(id: string): Promise<SessionRecord | null>;
  /** Ek device ka session revoke karo (logout). */
  revokeSession(id: string): Promise<boolean>;
  /** School ke saare active sessions revoke karo (password change/reset). */
  revokeSchoolSessions(subdomain: string): Promise<void>;
  /** DB connectivity check (health endpoint ke liye). */
  ping(): Promise<boolean>;
  /** Audit trail me ek entry likho. */
  recordAudit(entry: NewAuditEntry): Promise<void>;
  /** School ki recent activity (newest first). */
  listAudit(schoolSubdomain: string, limit: number): Promise<AuditEntry[]>;
  /** WhatsApp delivery ka asli natija lead par likho. */
  markWhatsAppNotified(
    schoolSubdomain: string,
    leadId: string,
    notified: boolean
  ): Promise<AdmissionLead | null>;
}

export class DuplicateReferenceError extends Error {
  constructor(referenceNumber: string) {
    super(`Reference number already exists: ${referenceNumber}`);
    this.name = 'DuplicateReferenceError';
  }
}

/**
 * Optimistic-locking conflict: lead beech me kisi aur ne badal di. Caller
 * (route) isse 409 me map karta hai; `current` UI/retry ke liye kaam aata hai.
 */
export class LeadConflictError extends Error {
  constructor(public readonly current: AdmissionLead) {
    super('Lead was modified by another session');
    this.name = 'LeadConflictError';
  }
}

/** Admission number usi school me pehle se hai (DB unique constraint). */
export class DuplicateAdmissionError extends Error {
  constructor(admissionNo: string) {
    super(`Admission number already exists: ${admissionNo}`);
    this.name = 'DuplicateAdmissionError';
  }
}

/** Student optimistic-locking conflict (lead wala hi pattern). */
export class StudentConflictError extends Error {
  constructor(public readonly current: SchoolStudent) {
    super('Student was modified by another session');
    this.name = 'StudentConflictError';
  }
}

/** Announcement optimistic-locking conflict. */
export class AnnouncementConflictError extends Error {
  constructor(public readonly current: SchoolAnnouncement) {
    super('Announcement was modified by another session');
    this.name = 'AnnouncementConflictError';
  }
}

/** Staff code usi school me pehle se hai (DB unique constraint). */
export class DuplicateStaffCodeError extends Error {
  constructor(staffCode: string) {
    super(`Staff code already exists: ${staffCode}`);
    this.name = 'DuplicateStaffCodeError';
  }
}

/** Staff optimistic-locking conflict. */
export class StaffConflictError extends Error {
  constructor(public readonly current: SchoolStaffMember) {
    super('Staff member was modified by another session');
    this.name = 'StaffConflictError';
  }
}

/** Exam optimistic-locking conflict. */
export class ExamConflictError extends Error {
  constructor(public readonly current: SchoolExam) {
    super('Exam was modified by another session');
    this.name = 'ExamConflictError';
  }
}

/** Lesson optimistic-locking conflict. */
export class LessonConflictError extends Error {
  constructor(public readonly current: SchoolLesson) {
    super('Lesson was modified by another session');
    this.name = 'LessonConflictError';
  }
}

/** Phone number usi school me pehle se kisi parent ke paas hai. */
export class DuplicatePhoneError extends Error {
  constructor(phone: string) {
    super(`Phone number already exists: ${phone}`);
    this.name = 'DuplicatePhoneError';
  }
}

/** Fee structure optimistic-locking conflict. */
export class FeeStructureConflictError extends Error {
  constructor(public readonly current: SchoolFeeStructure) {
    super('Fee structure was modified by another session');
    this.name = 'FeeStructureConflictError';
  }
}

/** Usi kaksha/year me is naam ka shulk sir pehle se hai (DB unique constraint). */
export class DuplicateFeeStructureError extends Error {
  constructor(title: string) {
    super(`Fee structure already exists: ${title}`);
    this.name = 'DuplicateFeeStructureError';
  }
}

/** Receipt sequence kai takraavon ke baad bhi nahi ban payi (retry caller kare). */
export class DuplicateReceiptError extends Error {
  constructor(receiptNo: string) {
    super(`Receipt number already exists: ${receiptNo}`);
    this.name = 'DuplicateReceiptError';
  }
}

/** Parent optimistic-locking conflict. */
export class ParentConflictError extends Error {
  constructor(public readonly current: SchoolParent) {
    super('Parent was modified by another session');
    this.name = 'ParentConflictError';
  }
}

/** Convert a DB school row into the domain-facing SchoolConfig shape. */
export function toSchoolConfig(record: SchoolRecord): SchoolConfig {
  return {
    subdomain: record.subdomain,
    displayNameHi: record.displayNameHi,
    displayNameEn: record.displayNameEn,
    cityHi: record.cityHi,
    cityEn: record.cityEn,
    whatsappNumber: record.whatsappNumber,
    // The domain model never exposes this value; it only needs a non-empty marker.
    // (Legacy PIN field kept for shape compatibility; real auth uses password.)
    adminPin: record.adminPinHash ?? '',
    adminEmail: record.adminEmail,
    classes: record.classes,
    visibleFields: record.visibleFields,
    features: record.features,
    createdAt: record.createdAt,
  };
}

function toSchoolRecord(row: SchoolRow): SchoolRecord {
  return {
    id: row.id,
    subdomain: row.subdomain,
    displayNameHi: row.displayNameHi,
    displayNameEn: row.displayNameEn,
    cityHi: row.cityHi,
    cityEn: row.cityEn,
    whatsappNumber: row.whatsappNumber,
    adminPinHash: row.adminPinHash ?? null,
    adminPasswordHash: row.adminPasswordHash ?? null,
    adminEmail: row.adminEmail,
    classes: row.classes,
    visibleFields: row.visibleFields,
    features: row.features,
    createdAt: row.createdAt.toISOString(),
    failedLoginAttempts: row.failedLoginAttempts,
    lockedUntil: row.lockedUntil ? row.lockedUntil.toISOString() : null,
  };
}

function toSessionRecord(row: SessionRow): SessionRecord {
  return {
    id: row.id,
    schoolSubdomain: row.schoolSubdomain,
    createdAt: row.createdAt.toISOString(),
    expiresAt: row.expiresAt.toISOString(),
    revokedAt: row.revokedAt ? row.revokedAt.toISOString() : null,
  };
}

function toLead(row: LeadRow): AdmissionLead {
  return {
    id: row.id,
    referenceNumber: row.referenceNumber,
    schoolSubdomain: row.schoolSubdomain,
    studentName: row.studentName,
    parentName: row.parentName,
    phone: row.phone,
    className: row.className,
    message: row.message,
    status: row.status,
    notes: row.notes,
    whatsappNotified: row.whatsappNotified,
    whatsappMessageText: row.whatsappMessageText,
    whatsappUrl: row.whatsappUrl,
    consentAt: row.consentAt ? row.consentAt.toISOString() : null,
    version: row.version,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

function toStudent(row: StudentRow): SchoolStudent {
  return {
    id: row.id,
    schoolSubdomain: row.schoolSubdomain,
    admissionNo: row.admissionNo,
    leadId: row.leadId,
    referenceNumber: row.referenceNumber,
    studentName: row.studentName,
    parentName: row.parentName,
    phone: row.phone,
    className: row.className,
    status: row.status,
    dateOfBirth: row.dateOfBirth,
    gender: row.gender,
    address: row.address,
    bloodGroup: row.bloodGroup,
    notes: row.notes,
    version: row.version,
    enrolledAt: row.enrolledAt.toISOString(),
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

function toResult(row: StudentResultRow): StudentResult {
  const percentage = computePercentage(row.marksObtained, row.maxMarks);
  return {
    id: row.id,
    schoolSubdomain: row.schoolSubdomain,
    studentId: row.studentId,
    examId: row.examId,
    subject: row.subject,
    examName: row.examName,
    term: row.term,
    marksObtained: row.marksObtained,
    maxMarks: row.maxMarks,
    percentage,
    grade: computeGradeBand(percentage),
    notes: row.notes,
    recordedAt: row.recordedAt.toISOString(),
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

function toAttendance(row: AttendanceRow): AttendanceRecord {
  return {
    id: row.id,
    schoolSubdomain: row.schoolSubdomain,
    studentId: row.studentId,
    date: row.date,
    status: row.status,
    notes: row.notes,
    recordedBy: row.recordedBy,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

function toAnnouncement(row: AnnouncementRow): SchoolAnnouncement {
  return {
    id: row.id,
    schoolSubdomain: row.schoolSubdomain,
    title: row.title,
    body: row.body,
    audience: row.audience,
    className: row.className,
    pinned: row.pinned,
    publishedAt: row.publishedAt.toISOString(),
    expiresAt: row.expiresAt ? row.expiresAt.toISOString() : null,
    createdBy: row.createdBy,
    version: row.version,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

function toStaff(row: StaffRow): SchoolStaffMember {
  return {
    id: row.id,
    schoolSubdomain: row.schoolSubdomain,
    staffCode: row.staffCode,
    fullName: row.fullName,
    designation: row.designation,
    staffType: row.staffType,
    phone: row.phone,
    email: row.email,
    qualification: row.qualification,
    subjectsTaught: row.subjectsTaught,
    classesAssigned: row.classesAssigned,
    dateOfBirth: row.dateOfBirth,
    joinedAt: row.joinedAt,
    status: row.status,
    notes: row.notes,
    version: row.version,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

function toExam(row: ExamRow): SchoolExam {
  return {
    id: row.id,
    schoolSubdomain: row.schoolSubdomain,
    title: row.title,
    examType: row.examType,
    className: row.className,
    term: row.term,
    examDate: row.examDate,
    maxMarks: row.maxMarks,
    notes: row.notes,
    version: row.version,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

function toLesson(row: LessonRow): SchoolLesson {
  return {
    id: row.id,
    schoolSubdomain: row.schoolSubdomain,
    className: row.className,
    subject: row.subject,
    teacherId: row.teacherId,
    day: row.day,
    startTime: row.startTime,
    endTime: row.endTime,
    period: row.period,
    room: row.room,
    notes: row.notes,
    version: row.version,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

function toFeeStructure(row: FeeStructureRow): SchoolFeeStructure {
  return {
    id: row.id,
    schoolSubdomain: row.schoolSubdomain,
    title: row.title,
    className: row.className,
    amountPaise: row.amountPaise,
    frequency: row.frequency,
    academicYear: row.academicYear,
    dueDate: row.dueDate,
    active: row.active,
    notes: row.notes,
    version: row.version,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

function toFeePayment(row: FeePaymentRow): SchoolFeePayment {
  return {
    id: row.id,
    schoolSubdomain: row.schoolSubdomain,
    studentId: row.studentId,
    structureId: row.structureId,
    amountPaise: row.amountPaise,
    kind: row.kind,
    mode: row.mode,
    paidAt: row.paidAt,
    receiptNo: row.receiptNo,
    recordedBy: row.recordedBy,
    notes: row.notes,
    createdAt: row.createdAt.toISOString(),
  };
}

function toParent(row: ParentRow): SchoolParent {
  return {
    id: row.id,
    schoolSubdomain: row.schoolSubdomain,
    fullName: row.fullName,
    relation: row.relation,
    phone: row.phone,
    email: row.email,
    address: row.address,
    notes: row.notes,
    version: row.version,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

export class DrizzleRepository implements Repository {
  constructor(private readonly db: Database) {}

  async listSchools(): Promise<SchoolRecord[]> {
    const rows = await this.db.select().from(schools).orderBy(asc(schools.createdAt));
    return rows.map(toSchoolRecord);
  }

  async getSchool(subdomain: string): Promise<SchoolRecord | null> {
    const normalized = normalizeSubdomain(subdomain);
    const rows = await this.db
      .select()
      .from(schools)
      .where(eq(schools.subdomain, normalized))
      .limit(1);
    return rows[0] ? toSchoolRecord(rows[0]) : null;
  }

  async createSchool(input: CreateSchoolRecordInput): Promise<SchoolRecord> {
    const rows = await this.db
      .insert(schools)
      .values({
        subdomain: normalizeSubdomain(input.subdomain),
        displayNameHi: input.displayNameHi,
        displayNameEn: input.displayNameEn,
        cityHi: input.cityHi,
        cityEn: input.cityEn,
        whatsappNumber: input.whatsappNumber,
        adminPinHash: input.adminPinHash ?? null,
        adminPasswordHash: input.adminPasswordHash ?? null,
        adminEmail: input.adminEmail.trim().toLowerCase(),
        classes: input.classes,
        visibleFields: input.visibleFields,
        features: input.features,
        createdAt: new Date(input.createdAt),
        updatedAt: new Date(input.createdAt),
      })
      .returning();
    return toSchoolRecord(rows[0]);
  }

  async updateSchool(subdomain: string, patch: UpdateSchoolPatch): Promise<SchoolRecord | null> {
    const rows = await this.db
      .update(schools)
      .set({
        displayNameHi: patch.displayNameHi,
        displayNameEn: patch.displayNameEn,
        cityHi: patch.cityHi,
        cityEn: patch.cityEn,
        whatsappNumber: patch.whatsappNumber,
        classes: patch.classes,
        visibleFields: patch.visibleFields,
        features: patch.features,
        updatedAt: new Date(patch.updatedAt),
      })
      .where(eq(schools.subdomain, normalizeSubdomain(subdomain)))
      .returning();
    return rows[0] ? toSchoolRecord(rows[0]) : null;
  }

  async listLeads(schoolSubdomain: string): Promise<AdmissionLead[]> {
    const rows = await this.db
      .select()
      .from(leads)
      .where(eq(leads.schoolSubdomain, normalizeSubdomain(schoolSubdomain)))
      .orderBy(desc(leads.createdAt));
    return rows.map(toLead);
  }

  async listLeadsPage(schoolSubdomain: string, query: LeadPageQuery): Promise<LeadPage> {
    const target = normalizeSubdomain(schoolSubdomain);
    const now = query.now ?? new Date();
    const conditions = [eq(leads.schoolSubdomain, target)];

    if (query.className && query.className !== 'ALL') {
      conditions.push(eq(leads.className, query.className));
    }
    if (query.status && query.status !== 'ALL') {
      conditions.push(eq(leads.status, query.status));
    }
    if (query.dateRange && query.dateRange !== 'ALL') {
      if (query.dateRange === 'TODAY') {
        const start = new Date(now.getFullYear(), now.getMonth(), now.getDate());
        const end = new Date(start.getTime() + 24 * 60 * 60 * 1000);
        conditions.push(sql`${leads.createdAt} >= ${start} and ${leads.createdAt} < ${end}`);
      } else if (query.dateRange === 'THIS_WEEK') {
        const start = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 6);
        const end = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
        conditions.push(sql`${leads.createdAt} >= ${start} and ${leads.createdAt} < ${end}`);
      } else if (/^\d{4}-\d{2}-\d{2}$/.test(query.dateRange)) {
        const start = new Date(`${query.dateRange}T00:00:00`);
        const end = new Date(start.getTime() + 24 * 60 * 60 * 1000);
        if (!Number.isNaN(start.getTime())) {
          conditions.push(sql`${leads.createdAt} >= ${start} and ${leads.createdAt} < ${end}`);
        }
      }
    }
    const needle = (query.searchQuery ?? '').trim().toLowerCase();

    const whereClause = needle
      ? and(
          ...conditions,
          sql`(
            lower(${leads.studentName}) like ${`%${needle.replace(/[%_\\]/g, '\\$&')}%`} escape '\\'
            or lower(${leads.parentName}) like ${`%${needle.replace(/[%_\\]/g, '\\$&')}%`} escape '\\'
            or lower(${leads.phone}) like ${`%${needle.replace(/[%_\\]/g, '\\$&')}%`} escape '\\'
            or lower(${leads.referenceNumber}) like ${`%${needle.replace(/[%_\\]/g, '\\$&')}%`} escape '\\'
          )`
        )
      : and(...conditions);

    const [countRows, rows] = await Promise.all([
      this.db
        .select({ count: sql<number>`count(*)::int` })
        .from(leads)
        .where(whereClause),
      this.db
        .select()
        .from(leads)
        .where(whereClause)
        .orderBy(desc(leads.createdAt))
        .limit(Math.max(1, Math.min(query.limit, 500)))
        .offset(Math.max(0, query.offset)),
    ]);

    return {
      leads: rows.map(toLead),
      totalCount: countRows[0]?.count ?? 0,
    };
  }

  async getDashboardCounts(
    schoolSubdomain: string,
    schoolClasses: string[],
    now: Date = new Date()
  ): Promise<DashboardCounts> {
    const target = normalizeSubdomain(schoolSubdomain);
    const dayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const weekStart = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 6);
    const weekEnd = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);

    const [byStatusRows, byClassRows, windowRows] = await Promise.all([
      this.db
        .select({ status: leads.status, count: sql<number>`count(*)::int` })
        .from(leads)
        .where(eq(leads.schoolSubdomain, target))
        .groupBy(leads.status),
      this.db
        .select({ className: leads.className, count: sql<number>`count(*)::int` })
        .from(leads)
        .where(eq(leads.schoolSubdomain, target))
        .groupBy(leads.className),
      this.db
        .select({
          total: sql<number>`count(*)::int`,
          today: sql<number>`count(*) filter (where ${leads.createdAt} >= ${dayStart} and ${leads.createdAt} < ${new Date(dayStart.getTime() + 24 * 60 * 60 * 1000)})::int`,
          thisWeek: sql<number>`count(*) filter (where ${leads.createdAt} >= ${weekStart} and ${leads.createdAt} < ${weekEnd})::int`,
        })
        .from(leads)
        .where(eq(leads.schoolSubdomain, target)),
    ]);

    const byStatus: Record<LeadStatus, number> = {
      NEW: 0,
      CONTACTED: 0,
      VISITED: 0,
      ADMITTED: 0,
      LOST: 0,
    };
    for (const status of LEAD_STATUS_ORDER) byStatus[status] = 0;
    for (const row of byStatusRows) {
      if (row.status in byStatus) byStatus[row.status as LeadStatus] = row.count;
    }

    const byClass: Record<string, number> = {};
    for (const cls of schoolClasses) byClass[cls] = 0;
    for (const row of byClassRows) {
      byClass[row.className] = (byClass[row.className] ?? 0) + row.count;
    }

    const windowRow = windowRows[0];
    return {
      totalCount: windowRow?.total ?? 0,
      todayCount: windowRow?.today ?? 0,
      thisWeekCount: windowRow?.thisWeek ?? 0,
      byClass,
      byStatus: byStatus as Record<LeadStatus, number>,
    };
  }

  async createLead(lead: AdmissionLead): Promise<AdmissionLead> {
    try {
      const rows = await this.db
        .insert(leads)
        .values({
          referenceNumber: lead.referenceNumber,
          schoolSubdomain: normalizeSubdomain(lead.schoolSubdomain),
          studentName: lead.studentName,
          parentName: lead.parentName,
          phone: lead.phone,
          className: lead.className,
          message: lead.message,
          status: lead.status,
          notes: lead.notes,
          whatsappNotified: lead.whatsappNotified,
          whatsappMessageText: lead.whatsappMessageText,
          whatsappUrl: lead.whatsappUrl,
          consentAt: lead.consentAt ? new Date(lead.consentAt) : null,
          createdAt: new Date(lead.createdAt),
          updatedAt: new Date(lead.updatedAt),
        })
        .returning();
      return toLead(rows[0]);
    } catch (error) {
      if (isUniqueViolation(error)) throw new DuplicateReferenceError(lead.referenceNumber);
      throw error;
    }
  }

  async updateLead(
    schoolSubdomain: string,
    leadId: string,
    updates: {
      status?: LeadStatus;
      notes?: string;
      updatedAt: string;
      expectedVersion?: number;
    }
  ): Promise<AdmissionLead | null> {
    const target = normalizeSubdomain(schoolSubdomain);
    try {
      const rows = await this.db
        .update(leads)
        .set({
          ...(updates.status !== undefined ? { status: updates.status } : {}),
          ...(updates.notes !== undefined ? { notes: updates.notes } : {}),
          updatedAt: new Date(updates.updatedAt),
          version: sql`${leads.version} + 1`,
        })
        .where(
          and(
            eq(leads.id, leadId),
            eq(leads.schoolSubdomain, target),
            ...(updates.expectedVersion !== undefined
              ? [eq(leads.version, updates.expectedVersion)]
              : [])
          )
        )
        .returning();
      if (rows[0]) return toLead(rows[0]);

      if (updates.expectedVersion !== undefined) {
        // Update ne koi row nahi chhui: ya lead exist nahi karti (404), ya
        // revision badal chuki hai (409). Existence check se dono alag karo.
        const current = await this.db
          .select()
          .from(leads)
          .where(and(eq(leads.id, leadId), eq(leads.schoolSubdomain, target)))
          .limit(1);
        if (current[0]) throw new LeadConflictError(toLead(current[0]));
      }
      return null;
    } catch (error) {
      // Malformed UUIDs are treated as "not found" instead of a 500.
      if (isInvalidTextRepresentation(error)) return null;
      throw error;
    }
  }

  async findLeadByReference(
    schoolSubdomain: string,
    referenceNumber: string
  ): Promise<AdmissionLead | null> {
    const rows = await this.db
      .select()
      .from(leads)
      .where(
        and(
          eq(leads.schoolSubdomain, normalizeSubdomain(schoolSubdomain)),
          eq(leads.referenceNumber, referenceNumber.trim().toUpperCase())
        )
      )
      .limit(1);
    return rows[0] ? toLead(rows[0]) : null;
  }

  async findLeadById(
    schoolSubdomain: string,
    leadId: string
  ): Promise<AdmissionLead | null> {
    try {
      const rows = await this.db
        .select()
        .from(leads)
        .where(
          and(eq(leads.id, leadId), eq(leads.schoolSubdomain, normalizeSubdomain(schoolSubdomain)))
        )
        .limit(1);
      return rows[0] ? toLead(rows[0]) : null;
    } catch (error) {
      if (isInvalidTextRepresentation(error)) return null;
      throw error;
    }
  }

  async createStudent(student: SchoolStudent): Promise<SchoolStudent> {
    try {
      const rows = await this.db
        .insert(students)
        .values({
          schoolSubdomain: normalizeSubdomain(student.schoolSubdomain),
          admissionNo: student.admissionNo,
          leadId: student.leadId,
          referenceNumber: student.referenceNumber,
          studentName: student.studentName,
          parentName: student.parentName,
          phone: student.phone,
          className: student.className,
          status: student.status,
          dateOfBirth: student.dateOfBirth,
          gender: student.gender,
          address: student.address,
          bloodGroup: student.bloodGroup,
          notes: student.notes,
          enrolledAt: new Date(student.enrolledAt),
          createdAt: new Date(student.createdAt),
          updatedAt: new Date(student.updatedAt),
        })
        .returning();
      return toStudent(rows[0]);
    } catch (error) {
      if (isUniqueViolation(error)) throw new DuplicateAdmissionError(student.admissionNo);
      throw error;
    }
  }

  async findStudentById(
    schoolSubdomain: string,
    studentId: string
  ): Promise<SchoolStudent | null> {
    try {
      const rows = await this.db
        .select()
        .from(students)
        .where(
          and(
            eq(students.id, studentId),
            eq(students.schoolSubdomain, normalizeSubdomain(schoolSubdomain))
          )
        )
        .limit(1);
      return rows[0] ? toStudent(rows[0]) : null;
    } catch (error) {
      if (isInvalidTextRepresentation(error)) return null;
      throw error;
    }
  }

  async listStudentsByIds(
    schoolSubdomain: string,
    studentIds: string[]
  ): Promise<SchoolStudent[]> {
    if (studentIds.length === 0) return [];
    try {
      const rows = await this.db
        .select()
        .from(students)
        .where(
          and(
            eq(students.schoolSubdomain, normalizeSubdomain(schoolSubdomain)),
            inArray(students.id, studentIds)
          )
        );
      return rows.map(toStudent);
    } catch (error) {
      // Koi id uuid format me nahi -> query invalid text dega; use "koi nahi mila" samjho.
      if (isInvalidTextRepresentation(error)) return [];
      throw error;
    }
  }

  async findStudentByAdmissionNo(
    schoolSubdomain: string,
    admissionNo: string
  ): Promise<SchoolStudent | null> {
    const rows = await this.db
      .select()
      .from(students)
      .where(
        and(
          eq(students.schoolSubdomain, normalizeSubdomain(schoolSubdomain)),
          eq(students.admissionNo, admissionNo.trim().toUpperCase())
        )
      )
      .limit(1);
    return rows[0] ? toStudent(rows[0]) : null;
  }

  async findStudentByLeadId(
    schoolSubdomain: string,
    leadId: string
  ): Promise<SchoolStudent | null> {
    try {
      const rows = await this.db
        .select()
        .from(students)
        .where(
          and(
            eq(students.leadId, leadId),
            eq(students.schoolSubdomain, normalizeSubdomain(schoolSubdomain))
          )
        )
        .limit(1);
      return rows[0] ? toStudent(rows[0]) : null;
    } catch (error) {
      if (isInvalidTextRepresentation(error)) return null;
      throw error;
    }
  }

  async listStudentsPage(
    schoolSubdomain: string,
    query: StudentPageQuery
  ): Promise<StudentPage> {
    const target = normalizeSubdomain(schoolSubdomain);
    const conditions = [eq(students.schoolSubdomain, target)];

    if (query.className && query.className !== 'ALL') {
      conditions.push(eq(students.className, query.className));
    }
    if (query.status && query.status !== 'ALL') {
      conditions.push(eq(students.status, query.status));
    }
    const needle = (query.searchQuery ?? '').trim().toLowerCase();
    const escaped = `%${needle.replace(/[%_\\]/g, '\\$&')}%`;
    const whereClause = needle
      ? and(
          ...conditions,
          sql`(
            lower(${students.studentName}) like ${escaped} escape '\\'
            or lower(${students.parentName}) like ${escaped} escape '\\'
            or lower(${students.phone}) like ${escaped} escape '\\'
            or lower(${students.admissionNo}) like ${escaped} escape '\\'
            or lower(coalesce(${students.referenceNumber}, '')) like ${escaped} escape '\\'
          )`
        )
      : and(...conditions);

    const [countRows, rows] = await Promise.all([
      this.db
        .select({ count: sql<number>`count(*)::int` })
        .from(students)
        .where(whereClause),
      this.db
        .select()
        .from(students)
        .where(whereClause)
        .orderBy(desc(students.createdAt))
        .limit(Math.max(1, Math.min(query.limit, 500)))
        .offset(Math.max(0, query.offset)),
    ]);

    return {
      students: rows.map(toStudent),
      totalCount: countRows[0]?.count ?? 0,
    };
  }

  async updateStudent(
    schoolSubdomain: string,
    studentId: string,
    updates: {
      studentName?: string;
      parentName?: string;
      phone?: string;
      className?: string;
      status?: StudentStatus;
      dateOfBirth?: string | null;
      gender?: StudentGender | null;
      address?: string;
      bloodGroup?: string | null;
      notes?: string;
      updatedAt: string;
      expectedVersion?: number;
    }
  ): Promise<SchoolStudent | null> {
    const target = normalizeSubdomain(schoolSubdomain);
    try {
      const rows = await this.db
        .update(students)
        .set({
          ...(updates.studentName !== undefined ? { studentName: updates.studentName } : {}),
          ...(updates.parentName !== undefined ? { parentName: updates.parentName } : {}),
          ...(updates.phone !== undefined ? { phone: updates.phone } : {}),
          ...(updates.className !== undefined ? { className: updates.className } : {}),
          ...(updates.status !== undefined ? { status: updates.status } : {}),
          ...(updates.dateOfBirth !== undefined ? { dateOfBirth: updates.dateOfBirth } : {}),
          ...(updates.gender !== undefined ? { gender: updates.gender } : {}),
          ...(updates.address !== undefined ? { address: updates.address } : {}),
          ...(updates.bloodGroup !== undefined ? { bloodGroup: updates.bloodGroup } : {}),
          ...(updates.notes !== undefined ? { notes: updates.notes } : {}),
          updatedAt: new Date(updates.updatedAt),
          version: sql`${students.version} + 1`,
        })
        .where(
          and(
            eq(students.id, studentId),
            eq(students.schoolSubdomain, target),
            ...(updates.expectedVersion !== undefined
              ? [eq(students.version, updates.expectedVersion)]
              : [])
          )
        )
        .returning();
      if (rows[0]) return toStudent(rows[0]);

      if (updates.expectedVersion !== undefined) {
        const current = await this.db
          .select()
          .from(students)
          .where(and(eq(students.id, studentId), eq(students.schoolSubdomain, target)))
          .limit(1);
        if (current[0]) throw new StudentConflictError(toStudent(current[0]));
      }
      return null;
    } catch (error) {
      if (isInvalidTextRepresentation(error)) return null;
      throw error;
    }
  }

  async createResult(
    result: Omit<StudentResult, 'percentage' | 'grade'>
  ): Promise<StudentResult> {
    const rows = await this.db
      .insert(studentResults)
      .values({
        schoolSubdomain: normalizeSubdomain(result.schoolSubdomain),
        studentId: result.studentId,
        examId: result.examId,
        subject: result.subject,
        examName: result.examName,
        term: result.term,
        marksObtained: result.marksObtained,
        maxMarks: result.maxMarks,
        notes: result.notes,
        recordedAt: new Date(result.recordedAt),
        createdAt: new Date(result.createdAt),
        updatedAt: new Date(result.updatedAt),
      })
      .returning();
    return toResult(rows[0]);
  }

  async listResultsByStudent(
    schoolSubdomain: string,
    studentId: string,
    query: ResultListQuery = {}
  ): Promise<StudentResult[]> {
    const target = normalizeSubdomain(schoolSubdomain);
    try {
      const conditions = [
        eq(studentResults.schoolSubdomain, target),
        eq(studentResults.studentId, studentId),
      ];
      if (query.examName) conditions.push(eq(studentResults.examName, query.examName));
      if (query.term) conditions.push(eq(studentResults.term, query.term));

      const needle = (query.searchQuery ?? '').trim().toLowerCase();
      const whereClause = needle
        ? and(
            ...conditions,
            sql`(
              lower(${studentResults.subject}) like ${`%${needle.replace(/[%_\\]/g, '\\$&')}%`} escape '\\'
              or lower(${studentResults.examName}) like ${`%${needle.replace(/[%_\\]/g, '\\$&')}%`} escape '\\'
            )`
          )
        : and(...conditions);

      const rows = await this.db
        .select()
        .from(studentResults)
        .where(whereClause)
        .orderBy(asc(studentResults.examName), asc(studentResults.subject));
      return rows.map(toResult);
    } catch (error) {
      if (isInvalidTextRepresentation(error)) return [];
      throw error;
    }
  }

  async findResultById(
    schoolSubdomain: string,
    resultId: string
  ): Promise<StudentResult | null> {
    try {
      const rows = await this.db
        .select()
        .from(studentResults)
        .where(
          and(
            eq(studentResults.id, resultId),
            eq(studentResults.schoolSubdomain, normalizeSubdomain(schoolSubdomain))
          )
        )
        .limit(1);
      return rows[0] ? toResult(rows[0]) : null;
    } catch (error) {
      if (isInvalidTextRepresentation(error)) return null;
      throw error;
    }
  }

  async updateResult(
    schoolSubdomain: string,
    resultId: string,
    updates: {
      subject?: string;
      examName?: string;
      examId?: string | null;
      term?: string;
      marksObtained?: number;
      maxMarks?: number;
      notes?: string;
      updatedAt: string;
    }
  ): Promise<StudentResult | null> {
    try {
      const rows = await this.db
        .update(studentResults)
        .set({
          ...(updates.subject !== undefined ? { subject: updates.subject } : {}),
          ...(updates.examName !== undefined ? { examName: updates.examName } : {}),
          ...(updates.examId !== undefined ? { examId: updates.examId } : {}),
          ...(updates.term !== undefined ? { term: updates.term } : {}),
          ...(updates.marksObtained !== undefined
            ? { marksObtained: updates.marksObtained }
            : {}),
          ...(updates.maxMarks !== undefined ? { maxMarks: updates.maxMarks } : {}),
          ...(updates.notes !== undefined ? { notes: updates.notes } : {}),
          updatedAt: new Date(updates.updatedAt),
        })
        .where(
          and(
            eq(studentResults.id, resultId),
            eq(studentResults.schoolSubdomain, normalizeSubdomain(schoolSubdomain))
          )
        )
        .returning();
      return rows[0] ? toResult(rows[0]) : null;
    } catch (error) {
      if (isInvalidTextRepresentation(error)) return null;
      throw error;
    }
  }

  async deleteResult(schoolSubdomain: string, resultId: string): Promise<boolean> {
    try {
      const rows = await this.db
        .delete(studentResults)
        .where(
          and(
            eq(studentResults.id, resultId),
            eq(studentResults.schoolSubdomain, normalizeSubdomain(schoolSubdomain))
          )
        )
        .returning({ id: studentResults.id });
      return rows.length > 0;
    } catch (error) {
      if (isInvalidTextRepresentation(error)) return false;
      throw error;
    }
  }

  async upsertAttendance(
    record: AttendanceRecord
  ): Promise<{ record: AttendanceRecord; created: boolean }> {
    const target = normalizeSubdomain(record.schoolSubdomain);
    const existing = await this.db
      .select()
      .from(attendanceRecords)
      .where(
        and(
          eq(attendanceRecords.schoolSubdomain, target),
          eq(attendanceRecords.studentId, record.studentId),
          eq(attendanceRecords.date, record.date)
        )
      )
      .limit(1);

    if (existing[0]) {
      const rows = await this.db
        .update(attendanceRecords)
        .set({
          status: record.status,
          notes: record.notes,
          recordedBy: record.recordedBy,
          updatedAt: new Date(record.updatedAt),
        })
        .where(eq(attendanceRecords.id, existing[0].id))
        .returning();
      return { record: toAttendance(rows[0]), created: false };
    }

    try {
      const rows = await this.db
        .insert(attendanceRecords)
        .values({
          schoolSubdomain: target,
          studentId: record.studentId,
          date: record.date,
          status: record.status,
          notes: record.notes,
          recordedBy: record.recordedBy,
          createdAt: new Date(record.createdAt),
          updatedAt: new Date(record.updatedAt),
        })
        .returning();
      return { record: toAttendance(rows[0]), created: true };
    } catch (error) {
      // Concurrent double-mark race: select miss ke baad dusra insert unique
      // violation (23505) deta hai. Us case me existing row par update karo.
      const code = (error as { cause?: { code?: string }; code?: string })?.cause?.code
        ?? (error as { code?: string })?.code;
      if (code !== '23505') throw error;
      const raced = await this.db
        .select()
        .from(attendanceRecords)
        .where(
          and(
            eq(attendanceRecords.schoolSubdomain, target),
            eq(attendanceRecords.studentId, record.studentId),
            eq(attendanceRecords.date, record.date)
          )
        )
        .limit(1);
      if (!raced[0]) throw error;
      const rows = await this.db
        .update(attendanceRecords)
        .set({
          status: record.status,
          notes: record.notes,
          recordedBy: record.recordedBy,
          updatedAt: new Date(record.updatedAt),
        })
        .where(eq(attendanceRecords.id, raced[0].id))
        .returning();
      return { record: toAttendance(rows[0]), created: false };
    }
  }

  async listAttendanceByStudent(
    schoolSubdomain: string,
    studentId: string,
    query: AttendanceListQuery = {}
  ): Promise<AttendanceRecord[]> {
    try {
      const conditions = [
        eq(attendanceRecords.schoolSubdomain, normalizeSubdomain(schoolSubdomain)),
        eq(attendanceRecords.studentId, studentId),
      ];
      if (query.from) conditions.push(sql`${attendanceRecords.date} >= ${query.from}`);
      if (query.to) conditions.push(sql`${attendanceRecords.date} <= ${query.to}`);
      if (query.status && query.status !== 'ALL') {
        conditions.push(eq(attendanceRecords.status, query.status));
      }
      const rows = await this.db
        .select()
        .from(attendanceRecords)
        .where(and(...conditions))
        .orderBy(desc(attendanceRecords.date));
      return rows.map(toAttendance);
    } catch (error) {
      if (isInvalidTextRepresentation(error)) return [];
      throw error;
    }
  }

  async listAttendanceByDate(
    schoolSubdomain: string,
    date: string
  ): Promise<AttendanceRecord[]> {
    const rows = await this.db
      .select()
      .from(attendanceRecords)
      .where(
        and(
          eq(attendanceRecords.schoolSubdomain, normalizeSubdomain(schoolSubdomain)),
          eq(attendanceRecords.date, date)
        )
      )
      .orderBy(asc(attendanceRecords.studentId));
    return rows.map(toAttendance);
  }

  async findAttendanceById(
    schoolSubdomain: string,
    attendanceId: string
  ): Promise<AttendanceRecord | null> {
    try {
      const rows = await this.db
        .select()
        .from(attendanceRecords)
        .where(
          and(
            eq(attendanceRecords.id, attendanceId),
            eq(attendanceRecords.schoolSubdomain, normalizeSubdomain(schoolSubdomain))
          )
        )
        .limit(1);
      return rows[0] ? toAttendance(rows[0]) : null;
    } catch (error) {
      if (isInvalidTextRepresentation(error)) return null;
      throw error;
    }
  }

  async updateAttendance(
    schoolSubdomain: string,
    attendanceId: string,
    updates: { status?: AttendanceStatus; notes?: string; updatedAt: string }
  ): Promise<AttendanceRecord | null> {
    try {
      const rows = await this.db
        .update(attendanceRecords)
        .set({
          ...(updates.status !== undefined ? { status: updates.status } : {}),
          ...(updates.notes !== undefined ? { notes: updates.notes } : {}),
          updatedAt: new Date(updates.updatedAt),
        })
        .where(
          and(
            eq(attendanceRecords.id, attendanceId),
            eq(attendanceRecords.schoolSubdomain, normalizeSubdomain(schoolSubdomain))
          )
        )
        .returning();
      return rows[0] ? toAttendance(rows[0]) : null;
    } catch (error) {
      if (isInvalidTextRepresentation(error)) return null;
      throw error;
    }
  }

  async deleteAttendance(schoolSubdomain: string, attendanceId: string): Promise<boolean> {
    try {
      const rows = await this.db
        .delete(attendanceRecords)
        .where(
          and(
            eq(attendanceRecords.id, attendanceId),
            eq(attendanceRecords.schoolSubdomain, normalizeSubdomain(schoolSubdomain))
          )
        )
        .returning({ id: attendanceRecords.id });
      return rows.length > 0;
    } catch (error) {
      if (isInvalidTextRepresentation(error)) return false;
      throw error;
    }
  }

  async createAnnouncement(announcement: SchoolAnnouncement): Promise<SchoolAnnouncement> {
    const rows = await this.db
      .insert(announcements)
      .values({
        schoolSubdomain: normalizeSubdomain(announcement.schoolSubdomain),
        title: announcement.title,
        body: announcement.body,
        audience: announcement.audience,
        className: announcement.className,
        pinned: announcement.pinned,
        publishedAt: new Date(announcement.publishedAt),
        expiresAt: announcement.expiresAt ? new Date(announcement.expiresAt) : null,
        createdBy: announcement.createdBy,
        createdAt: new Date(announcement.createdAt),
        updatedAt: new Date(announcement.updatedAt),
      })
      .returning();
    return toAnnouncement(rows[0]);
  }

  async listAnnouncementsPage(
    schoolSubdomain: string,
    query: AnnouncementPageQuery
  ): Promise<AnnouncementPage> {
    const target = normalizeSubdomain(schoolSubdomain);
    const now = query.now ?? new Date();
    const conditions = [eq(announcements.schoolSubdomain, target)];

    if (query.publicAudience) {
      conditions.push(
        sql`${announcements.audience} in ('ALL', ${query.publicAudience})`
      );
    } else if (query.audience && query.audience !== 'ALL') {
      conditions.push(eq(announcements.audience, query.audience));
    }
    if (query.className && query.className !== 'ALL') {
      conditions.push(eq(announcements.className, query.className));
    }
    if (query.activeOnly) {
      conditions.push(
        sql`${announcements.publishedAt} <= ${now} and (${announcements.expiresAt} is null or ${announcements.expiresAt} > ${now})`
      );
    }
    const needle = (query.searchQuery ?? '').trim().toLowerCase();
    const whereClause = needle
      ? and(
          ...conditions,
          sql`(
            lower(${announcements.title}) like ${`%${needle.replace(/[%_\\]/g, '\\$&')}%`} escape '\\'
            or lower(${announcements.body}) like ${`%${needle.replace(/[%_\\]/g, '\\$&')}%`} escape '\\'
          )`
        )
      : and(...conditions);

    const [countRows, rows] = await Promise.all([
      this.db
        .select({ count: sql<number>`count(*)::int` })
        .from(announcements)
        .where(whereClause),
      this.db
        .select()
        .from(announcements)
        .where(whereClause)
        .orderBy(desc(announcements.pinned), desc(announcements.publishedAt))
        .limit(Math.max(1, Math.min(query.limit, 500)))
        .offset(Math.max(0, query.offset)),
    ]);

    return {
      announcements: rows.map(toAnnouncement),
      totalCount: countRows[0]?.count ?? 0,
    };
  }

  async findAnnouncementById(
    schoolSubdomain: string,
    announcementId: string
  ): Promise<SchoolAnnouncement | null> {
    try {
      const rows = await this.db
        .select()
        .from(announcements)
        .where(
          and(
            eq(announcements.id, announcementId),
            eq(announcements.schoolSubdomain, normalizeSubdomain(schoolSubdomain))
          )
        )
        .limit(1);
      return rows[0] ? toAnnouncement(rows[0]) : null;
    } catch (error) {
      if (isInvalidTextRepresentation(error)) return null;
      throw error;
    }
  }

  async updateAnnouncement(
    schoolSubdomain: string,
    announcementId: string,
    updates: {
      title?: string;
      body?: string;
      audience?: AnnouncementAudience;
      className?: string | null;
      pinned?: boolean;
      expiresAt?: string | null;
      updatedAt: string;
      expectedVersion?: number;
    }
  ): Promise<SchoolAnnouncement | null> {
    const target = normalizeSubdomain(schoolSubdomain);
    try {
      const rows = await this.db
        .update(announcements)
        .set({
          ...(updates.title !== undefined ? { title: updates.title } : {}),
          ...(updates.body !== undefined ? { body: updates.body } : {}),
          ...(updates.audience !== undefined ? { audience: updates.audience } : {}),
          ...(updates.className !== undefined ? { className: updates.className } : {}),
          ...(updates.pinned !== undefined ? { pinned: updates.pinned } : {}),
          ...(updates.expiresAt !== undefined
            ? { expiresAt: updates.expiresAt ? new Date(updates.expiresAt) : null }
            : {}),
          updatedAt: new Date(updates.updatedAt),
          version: sql`${announcements.version} + 1`,
        })
        .where(
          and(
            eq(announcements.id, announcementId),
            eq(announcements.schoolSubdomain, target),
            ...(updates.expectedVersion !== undefined
              ? [eq(announcements.version, updates.expectedVersion)]
              : [])
          )
        )
        .returning();
      if (rows[0]) return toAnnouncement(rows[0]);

      if (updates.expectedVersion !== undefined) {
        const current = await this.db
          .select()
          .from(announcements)
          .where(and(eq(announcements.id, announcementId), eq(announcements.schoolSubdomain, target)))
          .limit(1);
        if (current[0]) throw new AnnouncementConflictError(toAnnouncement(current[0]));
      }
      return null;
    } catch (error) {
      if (isInvalidTextRepresentation(error)) return null;
      throw error;
    }
  }

  async deleteAnnouncement(schoolSubdomain: string, announcementId: string): Promise<boolean> {
    try {
      const rows = await this.db
        .delete(announcements)
        .where(
          and(
            eq(announcements.id, announcementId),
            eq(announcements.schoolSubdomain, normalizeSubdomain(schoolSubdomain))
          )
        )
        .returning({ id: announcements.id });
      return rows.length > 0;
    } catch (error) {
      if (isInvalidTextRepresentation(error)) return false;
      throw error;
    }
  }

  async createStaffMember(member: SchoolStaffMember): Promise<SchoolStaffMember> {
    try {
      const rows = await this.db
        .insert(staffMembers)
        .values({
          schoolSubdomain: normalizeSubdomain(member.schoolSubdomain),
          staffCode: member.staffCode,
          fullName: member.fullName,
          designation: member.designation,
          staffType: member.staffType,
          phone: member.phone,
          email: member.email,
          qualification: member.qualification,
          subjectsTaught: member.subjectsTaught,
          classesAssigned: member.classesAssigned,
          dateOfBirth: member.dateOfBirth,
          joinedAt: member.joinedAt,
          status: member.status,
          notes: member.notes,
          createdAt: new Date(member.createdAt),
          updatedAt: new Date(member.updatedAt),
        })
        .returning();
      return toStaff(rows[0]);
    } catch (error) {
      if (isUniqueViolation(error)) throw new DuplicateStaffCodeError(member.staffCode);
      throw error;
    }
  }

  async findStaffById(
    schoolSubdomain: string,
    staffId: string
  ): Promise<SchoolStaffMember | null> {
    try {
      const rows = await this.db
        .select()
        .from(staffMembers)
        .where(
          and(
            eq(staffMembers.id, staffId),
            eq(staffMembers.schoolSubdomain, normalizeSubdomain(schoolSubdomain))
          )
        )
        .limit(1);
      return rows[0] ? toStaff(rows[0]) : null;
    } catch (error) {
      if (isInvalidTextRepresentation(error)) return null;
      throw error;
    }
  }

  async findStaffByCode(
    schoolSubdomain: string,
    staffCode: string
  ): Promise<SchoolStaffMember | null> {
    const rows = await this.db
      .select()
      .from(staffMembers)
      .where(
        and(
          eq(staffMembers.schoolSubdomain, normalizeSubdomain(schoolSubdomain)),
          eq(staffMembers.staffCode, staffCode.trim().toUpperCase())
        )
      )
      .limit(1);
    return rows[0] ? toStaff(rows[0]) : null;
  }

  async listStaffPage(
    schoolSubdomain: string,
    query: StaffPageQuery
  ): Promise<StaffPage> {
    const target = normalizeSubdomain(schoolSubdomain);
    const conditions = [eq(staffMembers.schoolSubdomain, target)];

    if (query.staffType && query.staffType !== 'ALL') {
      conditions.push(eq(staffMembers.staffType, query.staffType));
    }
    if (query.status && query.status !== 'ALL') {
      conditions.push(eq(staffMembers.status, query.status));
    }
    const needle = (query.searchQuery ?? '').trim().toLowerCase();
    const escaped = `%${needle.replace(/[%_\\]/g, '\\$&')}%`;
    const whereClause = needle
      ? and(
          ...conditions,
          sql`(
            lower(${staffMembers.fullName}) like ${escaped} escape '\\'
            or lower(${staffMembers.designation}) like ${escaped} escape '\\'
            or lower(${staffMembers.phone}) like ${escaped} escape '\\'
            or lower(coalesce(${staffMembers.email}, '')) like ${escaped} escape '\\'
            or lower(${staffMembers.staffCode}) like ${escaped} escape '\\'
          )`
        )
      : and(...conditions);

    const [countRows, rows] = await Promise.all([
      this.db
        .select({ count: sql<number>`count(*)::int` })
        .from(staffMembers)
        .where(whereClause),
      this.db
        .select()
        .from(staffMembers)
        .where(whereClause)
        .orderBy(desc(staffMembers.createdAt))
        .limit(Math.max(1, Math.min(query.limit, 500)))
        .offset(Math.max(0, query.offset)),
    ]);

    return {
      staff: rows.map(toStaff),
      totalCount: countRows[0]?.count ?? 0,
    };
  }

  async updateStaffMember(
    schoolSubdomain: string,
    staffId: string,
    updates: {
      fullName?: string;
      designation?: string;
      staffType?: StaffType;
      phone?: string;
      email?: string | null;
      qualification?: string | null;
      subjectsTaught?: string[];
      classesAssigned?: string[];
      dateOfBirth?: string | null;
      joinedAt?: string | null;
      status?: StaffStatus;
      notes?: string;
      updatedAt: string;
      expectedVersion?: number;
    }
  ): Promise<SchoolStaffMember | null> {
    const target = normalizeSubdomain(schoolSubdomain);
    try {
      const rows = await this.db
        .update(staffMembers)
        .set({
          ...(updates.fullName !== undefined ? { fullName: updates.fullName } : {}),
          ...(updates.designation !== undefined ? { designation: updates.designation } : {}),
          ...(updates.staffType !== undefined ? { staffType: updates.staffType } : {}),
          ...(updates.phone !== undefined ? { phone: updates.phone } : {}),
          ...(updates.email !== undefined ? { email: updates.email } : {}),
          ...(updates.qualification !== undefined
            ? { qualification: updates.qualification }
            : {}),
          ...(updates.subjectsTaught !== undefined
            ? { subjectsTaught: updates.subjectsTaught }
            : {}),
          ...(updates.classesAssigned !== undefined
            ? { classesAssigned: updates.classesAssigned }
            : {}),
          ...(updates.dateOfBirth !== undefined ? { dateOfBirth: updates.dateOfBirth } : {}),
          ...(updates.joinedAt !== undefined ? { joinedAt: updates.joinedAt } : {}),
          ...(updates.status !== undefined ? { status: updates.status } : {}),
          ...(updates.notes !== undefined ? { notes: updates.notes } : {}),
          updatedAt: new Date(updates.updatedAt),
          version: sql`${staffMembers.version} + 1`,
        })
        .where(
          and(
            eq(staffMembers.id, staffId),
            eq(staffMembers.schoolSubdomain, target),
            ...(updates.expectedVersion !== undefined
              ? [eq(staffMembers.version, updates.expectedVersion)]
              : [])
          )
        )
        .returning();
      if (rows[0]) return toStaff(rows[0]);

      if (updates.expectedVersion !== undefined) {
        const current = await this.db
          .select()
          .from(staffMembers)
          .where(and(eq(staffMembers.id, staffId), eq(staffMembers.schoolSubdomain, target)))
          .limit(1);
        if (current[0]) throw new StaffConflictError(toStaff(current[0]));
      }
      return null;
    } catch (error) {
      if (isInvalidTextRepresentation(error)) return null;
      throw error;
    }
  }

  async createExam(exam: SchoolExam): Promise<SchoolExam> {
    const rows = await this.db
      .insert(exams)
      .values({
        schoolSubdomain: normalizeSubdomain(exam.schoolSubdomain),
        title: exam.title,
        examType: exam.examType,
        className: exam.className,
        term: exam.term,
        examDate: exam.examDate,
        maxMarks: exam.maxMarks,
        notes: exam.notes,
        createdAt: new Date(exam.createdAt),
        updatedAt: new Date(exam.updatedAt),
      })
      .returning();
    return toExam(rows[0]);
  }

  async listExamsPage(
    schoolSubdomain: string,
    query: ExamPageQuery
  ): Promise<ExamPage> {
    const target = normalizeSubdomain(schoolSubdomain);
    const conditions = [eq(exams.schoolSubdomain, target)];

    if (query.examType && query.examType !== 'ALL') {
      conditions.push(eq(exams.examType, query.examType));
    }
    if (query.className && query.className !== 'ALL') {
      conditions.push(eq(exams.className, query.className));
    }
    const needle = (query.searchQuery ?? '').trim().toLowerCase();
    const whereClause = needle
      ? and(
          ...conditions,
          sql`lower(${exams.title}) like ${`%${needle.replace(/[%_\\]/g, '\\$&')}%`} escape '\\'`
        )
      : and(...conditions);

    const [countRows, rows] = await Promise.all([
      this.db
        .select({ count: sql<number>`count(*)::int` })
        .from(exams)
        .where(whereClause),
      this.db
        .select()
        .from(exams)
        .where(whereClause)
        .orderBy(desc(exams.examDate), desc(exams.createdAt))
        .limit(Math.max(1, Math.min(query.limit, 500)))
        .offset(Math.max(0, query.offset)),
    ]);

    return {
      exams: rows.map(toExam),
      totalCount: countRows[0]?.count ?? 0,
    };
  }

  async findExamById(
    schoolSubdomain: string,
    examId: string
  ): Promise<SchoolExam | null> {
    try {
      const rows = await this.db
        .select()
        .from(exams)
        .where(
          and(
            eq(exams.id, examId),
            eq(exams.schoolSubdomain, normalizeSubdomain(schoolSubdomain))
          )
        )
        .limit(1);
      return rows[0] ? toExam(rows[0]) : null;
    } catch (error) {
      if (isInvalidTextRepresentation(error)) return null;
      throw error;
    }
  }

  async updateExam(
    schoolSubdomain: string,
    examId: string,
    updates: {
      title?: string;
      examType?: ExamType;
      className?: string | null;
      term?: string;
      examDate?: string | null;
      maxMarks?: number;
      notes?: string;
      updatedAt: string;
      expectedVersion?: number;
    }
  ): Promise<SchoolExam | null> {
    const target = normalizeSubdomain(schoolSubdomain);
    try {
      const rows = await this.db
        .update(exams)
        .set({
          ...(updates.title !== undefined ? { title: updates.title } : {}),
          ...(updates.examType !== undefined ? { examType: updates.examType } : {}),
          ...(updates.className !== undefined ? { className: updates.className } : {}),
          ...(updates.term !== undefined ? { term: updates.term } : {}),
          ...(updates.examDate !== undefined ? { examDate: updates.examDate } : {}),
          ...(updates.maxMarks !== undefined ? { maxMarks: updates.maxMarks } : {}),
          ...(updates.notes !== undefined ? { notes: updates.notes } : {}),
          updatedAt: new Date(updates.updatedAt),
          version: sql`${exams.version} + 1`,
        })
        .where(
          and(
            eq(exams.id, examId),
            eq(exams.schoolSubdomain, target),
            ...(updates.expectedVersion !== undefined
              ? [eq(exams.version, updates.expectedVersion)]
              : [])
          )
        )
        .returning();
      if (rows[0]) return toExam(rows[0]);

      if (updates.expectedVersion !== undefined) {
        const current = await this.db
          .select()
          .from(exams)
          .where(and(eq(exams.id, examId), eq(exams.schoolSubdomain, target)))
          .limit(1);
        if (current[0]) throw new ExamConflictError(toExam(current[0]));
      }
      return null;
    } catch (error) {
      if (isInvalidTextRepresentation(error)) return null;
      throw error;
    }
  }

  async deleteExam(schoolSubdomain: string, examId: string): Promise<boolean> {
    try {
      const rows = await this.db
        .delete(exams)
        .where(
          and(
            eq(exams.id, examId),
            eq(exams.schoolSubdomain, normalizeSubdomain(schoolSubdomain))
          )
        )
        .returning({ id: exams.id });
      return rows.length > 0;
    } catch (error) {
      if (isInvalidTextRepresentation(error)) return false;
      throw error;
    }
  }

  async createFeeStructure(structure: SchoolFeeStructure): Promise<SchoolFeeStructure> {
    try {
      const rows = await this.db
        .insert(feeStructures)
        .values({
          schoolSubdomain: normalizeSubdomain(structure.schoolSubdomain),
          title: structure.title,
          className: structure.className,
          amountPaise: structure.amountPaise,
          frequency: structure.frequency,
          academicYear: structure.academicYear,
          dueDate: structure.dueDate,
          active: structure.active,
          notes: structure.notes,
          createdAt: new Date(structure.createdAt),
          updatedAt: new Date(structure.updatedAt),
        })
        .returning();
      return toFeeStructure(rows[0]);
    } catch (error) {
      if (isUniqueViolation(error)) throw new DuplicateFeeStructureError(structure.title);
      throw error;
    }
  }

  async listFeeStructuresPage(
    schoolSubdomain: string,
    query: FeeStructurePageQuery
  ): Promise<FeeStructurePage> {
    const target = normalizeSubdomain(schoolSubdomain);
    const conditions = [eq(feeStructures.schoolSubdomain, target)];

    if (query.className && query.className !== 'ALL') {
      conditions.push(eq(feeStructures.className, query.className));
    }
    if (query.academicYear) {
      conditions.push(eq(feeStructures.academicYear, query.academicYear));
    }
    if (query.active === true || query.active === false) {
      conditions.push(eq(feeStructures.active, query.active));
    }
    const needle = (query.searchQuery ?? '').trim().toLowerCase();
    const whereClause = needle
      ? and(
          ...conditions,
          sql`lower(${feeStructures.title}) like ${`%${needle.replace(/[%_\\]/g, '\\$&')}%`} escape '\\'`
        )
      : and(...conditions);

    const [countRows, rows] = await Promise.all([
      this.db
        .select({ count: sql<number>`count(*)::int` })
        .from(feeStructures)
        .where(whereClause),
      this.db
        .select()
        .from(feeStructures)
        .where(whereClause)
        .orderBy(desc(feeStructures.academicYear), desc(feeStructures.createdAt))
        .limit(Math.max(1, Math.min(query.limit, 500)))
        .offset(Math.max(0, query.offset)),
    ]);

    return {
      structures: rows.map(toFeeStructure),
      totalCount: countRows[0]?.count ?? 0,
    };
  }

  async findFeeStructureById(
    schoolSubdomain: string,
    structureId: string
  ): Promise<SchoolFeeStructure | null> {
    try {
      const rows = await this.db
        .select()
        .from(feeStructures)
        .where(
          and(
            eq(feeStructures.id, structureId),
            eq(feeStructures.schoolSubdomain, normalizeSubdomain(schoolSubdomain))
          )
        )
        .limit(1);
      return rows[0] ? toFeeStructure(rows[0]) : null;
    } catch (error) {
      if (isInvalidTextRepresentation(error)) return null;
      throw error;
    }
  }

  async updateFeeStructure(
    schoolSubdomain: string,
    structureId: string,
    updates: {
      title?: string;
      className?: string;
      amountPaise?: number;
      frequency?: FeeFrequency;
      academicYear?: string;
      dueDate?: string | null;
      active?: boolean;
      notes?: string;
      updatedAt: string;
      expectedVersion?: number;
    }
  ): Promise<SchoolFeeStructure | null> {
    const target = normalizeSubdomain(schoolSubdomain);
    try {
      const rows = await this.db
        .update(feeStructures)
        .set({
          ...(updates.title !== undefined ? { title: updates.title } : {}),
          ...(updates.className !== undefined ? { className: updates.className } : {}),
          ...(updates.amountPaise !== undefined ? { amountPaise: updates.amountPaise } : {}),
          ...(updates.frequency !== undefined ? { frequency: updates.frequency } : {}),
          ...(updates.academicYear !== undefined ? { academicYear: updates.academicYear } : {}),
          ...(updates.dueDate !== undefined ? { dueDate: updates.dueDate } : {}),
          ...(updates.active !== undefined ? { active: updates.active } : {}),
          ...(updates.notes !== undefined ? { notes: updates.notes } : {}),
          updatedAt: new Date(updates.updatedAt),
          version: sql`${feeStructures.version} + 1`,
        })
        .where(
          and(
            eq(feeStructures.id, structureId),
            eq(feeStructures.schoolSubdomain, target),
            ...(updates.expectedVersion !== undefined
              ? [eq(feeStructures.version, updates.expectedVersion)]
              : [])
          )
        )
        .returning();
      if (rows[0]) return toFeeStructure(rows[0]);

      if (updates.expectedVersion !== undefined) {
        const current = await this.db
          .select()
          .from(feeStructures)
          .where(
            and(eq(feeStructures.id, structureId), eq(feeStructures.schoolSubdomain, target))
          )
          .limit(1);
        if (current[0]) throw new FeeStructureConflictError(toFeeStructure(current[0]));
      }
      return null;
    } catch (error) {
      if (error instanceof FeeStructureConflictError) throw error;
      if (isInvalidTextRepresentation(error)) return null;
      if (isUniqueViolation(error)) throw new DuplicateFeeStructureError(updates.title ?? '');
      throw error;
    }
  }

  async createFeePayment(input: NewFeePaymentInput): Promise<SchoolFeePayment> {
    const target = normalizeSubdomain(input.schoolSubdomain);
    // Receipt sequence count+1 se banta hai; beech me koi aur entry ban jaye
    // to unique constraint takraav deta hai — agla number lekar retry karo.
    for (let attempt = 0; attempt < 5; attempt += 1) {
      const countRows = await this.db
        .select({ count: sql<number>`count(*)::int` })
        .from(feePayments)
        .where(eq(feePayments.schoolSubdomain, target));
      const receiptNo = formatReceiptNo((countRows[0]?.count ?? 0) + attempt + 1);
      try {
        const rows = await this.db
          .insert(feePayments)
          .values({
            id: input.id,
            schoolSubdomain: target,
            studentId: input.studentId,
            structureId: input.structureId,
            amountPaise: input.amountPaise,
            kind: input.kind,
            mode: input.mode,
            paidAt: input.paidAt,
            receiptNo,
            recordedBy: input.recordedBy,
            notes: input.notes,
            createdAt: new Date(input.createdAt),
          })
          .returning();
        return toFeePayment(rows[0]);
      } catch (error) {
        if (isUniqueViolation(error) && attempt < 4) continue;
        if (isUniqueViolation(error)) throw new DuplicateReceiptError(receiptNo);
        throw error;
      }
    }
    throw new DuplicateReceiptError(formatReceiptNo(0));
  }

  async listFeePaymentsByStudent(
    schoolSubdomain: string,
    studentId: string
  ): Promise<SchoolFeePayment[]> {
    try {
      const rows = await this.db
        .select()
        .from(feePayments)
        .where(
          and(
            eq(feePayments.schoolSubdomain, normalizeSubdomain(schoolSubdomain)),
            eq(feePayments.studentId, studentId)
          )
        )
        .orderBy(desc(feePayments.paidAt), desc(feePayments.createdAt));
      return rows.map(toFeePayment);
    } catch (error) {
      if (isInvalidTextRepresentation(error)) return [];
      throw error;
    }
  }

  async listFeeDues(
    schoolSubdomain: string,
    query: FeeDuesRepoQuery
  ): Promise<FeeDuesRow[]> {
    const target = normalizeSubdomain(schoolSubdomain);
    const startYear = academicYearStartYear(query.academicYear);
    const yearStart = `${startYear}-04-01`;

    const studentConditions = [
      eq(students.schoolSubdomain, target),
      eq(students.status, 'ACTIVE'),
    ];
    if (query.className && query.className !== 'ALL') {
      studentConditions.push(eq(students.className, query.className));
    }
    const studentRows = await this.db
      .select()
      .from(students)
      .where(and(...studentConditions))
      .orderBy(asc(students.className), asc(students.studentName));
    if (studentRows.length === 0) return [];

    const structureRows = await this.db
      .select()
      .from(feeStructures)
      .where(
        and(
          eq(feeStructures.schoolSubdomain, target),
          eq(feeStructures.academicYear, query.academicYear),
          eq(feeStructures.active, true)
        )
      );
    const paymentRows = await this.db
      .select()
      .from(feePayments)
      .where(
        and(
          eq(feePayments.schoolSubdomain, target),
          inArray(
            feePayments.studentId,
            studentRows.map((student) => student.id)
          ),
          gte(feePayments.paidAt, yearStart),
          lte(feePayments.paidAt, query.asOf)
        )
      );

    const structures = structureRows.map(toFeeStructure);
    const collectedByStudent = new Map<string, number>();
    for (const payment of paymentRows) {
      collectedByStudent.set(
        payment.studentId,
        (collectedByStudent.get(payment.studentId) ?? 0) + payment.amountPaise
      );
    }

    return studentRows.map((student) => {
      const expectedPaise = structures
        .filter((structure) => structure.className === student.className)
        .reduce(
          (sum, structure) =>
            sum +
            structure.amountPaise *
              feePeriodsElapsed(structure.frequency, query.academicYear, query.asOf),
          0
        );
      const collectedPaise = collectedByStudent.get(student.id) ?? 0;
      return {
        studentId: student.id,
        studentName: student.studentName,
        admissionNo: student.admissionNo,
        className: student.className,
        expectedPaise,
        collectedPaise,
        balancePaise: expectedPaise - collectedPaise,
      };
    });
  }

  async createLesson(lesson: SchoolLesson): Promise<SchoolLesson> {
    const rows = await this.db
      .insert(lessons)
      .values({
        schoolSubdomain: normalizeSubdomain(lesson.schoolSubdomain),
        className: lesson.className,
        subject: lesson.subject,
        teacherId: lesson.teacherId,
        day: lesson.day,
        startTime: lesson.startTime,
        endTime: lesson.endTime,
        period: lesson.period,
        room: lesson.room,
        notes: lesson.notes,
        createdAt: new Date(lesson.createdAt),
        updatedAt: new Date(lesson.updatedAt),
      })
      .returning();
    return toLesson(rows[0]);
  }

  async listLessonsPage(
    schoolSubdomain: string,
    query: LessonPageQuery
  ): Promise<LessonPage> {
    const target = normalizeSubdomain(schoolSubdomain);
    const conditions = [eq(lessons.schoolSubdomain, target)];

    if (query.className && query.className !== 'ALL') {
      conditions.push(eq(lessons.className, query.className));
    }
    if (query.day && query.day !== 'ALL') {
      conditions.push(eq(lessons.day, query.day));
    }
    const needle = (query.searchQuery ?? '').trim().toLowerCase();
    const whereClause = needle
      ? and(
          ...conditions,
          sql`lower(${lessons.subject}) like ${`%${needle.replace(/[%_\\]/g, '\\$&')}%`} escape '\\'`
        )
      : and(...conditions);

    const dayOrder = sql<number>`case ${lessons.day} when 'MONDAY' then 1 when 'TUESDAY' then 2 when 'WEDNESDAY' then 3 when 'THURSDAY' then 4 when 'FRIDAY' then 5 when 'SATURDAY' then 6 else 7 end`;
    const [countRows, rows] = await Promise.all([
      this.db
        .select({ count: sql<number>`count(*)::int` })
        .from(lessons)
        .where(whereClause),
      this.db
        .select()
        .from(lessons)
        .where(whereClause)
        .orderBy(dayOrder, asc(lessons.startTime))
        .limit(Math.max(1, Math.min(query.limit, 500)))
        .offset(Math.max(0, query.offset)),
    ]);

    return {
      lessons: rows.map(toLesson),
      totalCount: countRows[0]?.count ?? 0,
    };
  }

  async findLessonById(
    schoolSubdomain: string,
    lessonId: string
  ): Promise<SchoolLesson | null> {
    try {
      const rows = await this.db
        .select()
        .from(lessons)
        .where(
          and(
            eq(lessons.id, lessonId),
            eq(lessons.schoolSubdomain, normalizeSubdomain(schoolSubdomain))
          )
        )
        .limit(1);
      return rows[0] ? toLesson(rows[0]) : null;
    } catch (error) {
      if (isInvalidTextRepresentation(error)) return null;
      throw error;
    }
  }

  async updateLesson(
    schoolSubdomain: string,
    lessonId: string,
    updates: {
      className?: string;
      subject?: string;
      teacherId?: string | null;
      day?: LessonDay;
      startTime?: string;
      endTime?: string;
      period?: number | null;
      room?: string;
      notes?: string;
      updatedAt: string;
      expectedVersion?: number;
    }
  ): Promise<SchoolLesson | null> {
    const target = normalizeSubdomain(schoolSubdomain);
    try {
      const rows = await this.db
        .update(lessons)
        .set({
          ...(updates.className !== undefined ? { className: updates.className } : {}),
          ...(updates.subject !== undefined ? { subject: updates.subject } : {}),
          ...(updates.teacherId !== undefined ? { teacherId: updates.teacherId } : {}),
          ...(updates.day !== undefined ? { day: updates.day } : {}),
          ...(updates.startTime !== undefined ? { startTime: updates.startTime } : {}),
          ...(updates.endTime !== undefined ? { endTime: updates.endTime } : {}),
          ...(updates.period !== undefined ? { period: updates.period } : {}),
          ...(updates.room !== undefined ? { room: updates.room } : {}),
          ...(updates.notes !== undefined ? { notes: updates.notes } : {}),
          updatedAt: new Date(updates.updatedAt),
          version: sql`${lessons.version} + 1`,
        })
        .where(
          and(
            eq(lessons.id, lessonId),
            eq(lessons.schoolSubdomain, target),
            ...(updates.expectedVersion !== undefined
              ? [eq(lessons.version, updates.expectedVersion)]
              : [])
          )
        )
        .returning();
      if (rows[0]) return toLesson(rows[0]);

      if (updates.expectedVersion !== undefined) {
        const current = await this.db
          .select()
          .from(lessons)
          .where(and(eq(lessons.id, lessonId), eq(lessons.schoolSubdomain, target)))
          .limit(1);
        if (current[0]) throw new LessonConflictError(toLesson(current[0]));
      }
      return null;
    } catch (error) {
      if (isInvalidTextRepresentation(error)) return null;
      throw error;
    }
  }

  async deleteLesson(schoolSubdomain: string, lessonId: string): Promise<boolean> {
    try {
      const rows = await this.db
        .delete(lessons)
        .where(
          and(
            eq(lessons.id, lessonId),
            eq(lessons.schoolSubdomain, normalizeSubdomain(schoolSubdomain))
          )
        )
        .returning({ id: lessons.id });
      return rows.length > 0;
    } catch (error) {
      if (isInvalidTextRepresentation(error)) return false;
      throw error;
    }
  }

  async createParent(parent: SchoolParent): Promise<SchoolParent> {
    try {
      const rows = await this.db
        .insert(parents)
        .values({
          schoolSubdomain: normalizeSubdomain(parent.schoolSubdomain),
          fullName: parent.fullName,
          relation: parent.relation,
          phone: parent.phone,
          email: parent.email,
          address: parent.address,
          notes: parent.notes,
          createdAt: new Date(parent.createdAt),
          updatedAt: new Date(parent.updatedAt),
        })
        .returning();
      return toParent(rows[0]);
    } catch (error) {
      if (isUniqueViolation(error)) throw new DuplicatePhoneError(parent.phone);
      throw error;
    }
  }

  async findParentById(
    schoolSubdomain: string,
    parentId: string
  ): Promise<SchoolParent | null> {
    try {
      const rows = await this.db
        .select()
        .from(parents)
        .where(
          and(
            eq(parents.id, parentId),
            eq(parents.schoolSubdomain, normalizeSubdomain(schoolSubdomain))
          )
        )
        .limit(1);
      return rows[0] ? toParent(rows[0]) : null;
    } catch (error) {
      if (isInvalidTextRepresentation(error)) return null;
      throw error;
    }
  }

  async listParentsPage(
    schoolSubdomain: string,
    query: ParentPageQuery
  ): Promise<ParentPage> {
    const target = normalizeSubdomain(schoolSubdomain);
    const conditions = [eq(parents.schoolSubdomain, target)];
    const needle = (query.searchQuery ?? '').trim().toLowerCase();
    const escaped = `%${needle.replace(/[%_\\]/g, '\\$&')}%`;
    const whereClause = needle
      ? and(
          ...conditions,
          sql`(
            lower(${parents.fullName}) like ${escaped} escape '\\'
            or lower(${parents.phone}) like ${escaped} escape '\\'
            or lower(coalesce(${parents.email}, '')) like ${escaped} escape '\\'
          )`
        )
      : and(...conditions);

    const [countRows, rows] = await Promise.all([
      this.db
        .select({ count: sql<number>`count(*)::int` })
        .from(parents)
        .where(whereClause),
      this.db
        .select()
        .from(parents)
        .where(whereClause)
        .orderBy(desc(parents.createdAt))
        .limit(Math.max(1, Math.min(query.limit, 500)))
        .offset(Math.max(0, query.offset)),
    ]);

    return {
      parents: rows.map(toParent),
      totalCount: countRows[0]?.count ?? 0,
    };
  }

  async updateParent(
    schoolSubdomain: string,
    parentId: string,
    updates: {
      fullName?: string;
      relation?: string;
      phone?: string;
      email?: string | null;
      address?: string;
      notes?: string;
      updatedAt: string;
      expectedVersion?: number;
    }
  ): Promise<SchoolParent | null> {
    const target = normalizeSubdomain(schoolSubdomain);
    try {
      const rows = await this.db
        .update(parents)
        .set({
          ...(updates.fullName !== undefined ? { fullName: updates.fullName } : {}),
          ...(updates.relation !== undefined ? { relation: updates.relation } : {}),
          ...(updates.phone !== undefined ? { phone: updates.phone } : {}),
          ...(updates.email !== undefined ? { email: updates.email } : {}),
          ...(updates.address !== undefined ? { address: updates.address } : {}),
          ...(updates.notes !== undefined ? { notes: updates.notes } : {}),
          updatedAt: new Date(updates.updatedAt),
          version: sql`${parents.version} + 1`,
        })
        .where(
          and(
            eq(parents.id, parentId),
            eq(parents.schoolSubdomain, target),
            ...(updates.expectedVersion !== undefined
              ? [eq(parents.version, updates.expectedVersion)]
              : [])
          )
        )
        .returning();
      if (rows[0]) return toParent(rows[0]);

      if (updates.expectedVersion !== undefined) {
        const current = await this.db
          .select()
          .from(parents)
          .where(and(eq(parents.id, parentId), eq(parents.schoolSubdomain, target)))
          .limit(1);
        if (current[0]) throw new ParentConflictError(toParent(current[0]));
      }
      return null;
    } catch (error) {
      if (isUniqueViolation(error)) throw new DuplicatePhoneError(updates.phone ?? '');
      if (isInvalidTextRepresentation(error)) return null;
      throw error;
    }
  }

  async deleteParent(schoolSubdomain: string, parentId: string): Promise<boolean> {
    try {
      const rows = await this.db
        .delete(parents)
        .where(
          and(
            eq(parents.id, parentId),
            eq(parents.schoolSubdomain, normalizeSubdomain(schoolSubdomain))
          )
        )
        .returning({ id: parents.id });
      return rows.length > 0;
    } catch (error) {
      if (isInvalidTextRepresentation(error)) return false;
      throw error;
    }
  }

  async linkStudentParent(
    schoolSubdomain: string,
    studentId: string,
    parentId: string
  ): Promise<boolean> {
    try {
      await this.db.insert(studentParents).values({
        schoolSubdomain: normalizeSubdomain(schoolSubdomain),
        studentId,
        parentId,
      });
      return true;
    } catch (error) {
      // Composite-PK violation = pehle se linked.
      if (isUniqueViolation(error)) return false;
      throw error;
    }
  }

  async unlinkStudentParent(
    schoolSubdomain: string,
    studentId: string,
    parentId: string
  ): Promise<boolean> {
    try {
      const rows = await this.db
        .delete(studentParents)
        .where(
          and(
            eq(studentParents.schoolSubdomain, normalizeSubdomain(schoolSubdomain)),
            eq(studentParents.studentId, studentId),
            eq(studentParents.parentId, parentId)
          )
        )
        .returning({ studentId: studentParents.studentId });
      return rows.length > 0;
    } catch (error) {
      if (isInvalidTextRepresentation(error)) return false;
      throw error;
    }
  }

  async listParentsByStudent(
    schoolSubdomain: string,
    studentId: string
  ): Promise<SchoolParent[]> {
    try {
      const target = normalizeSubdomain(schoolSubdomain);
      const rows = await this.db
        .select({ parent: parents })
        .from(studentParents)
        .innerJoin(parents, eq(parents.id, studentParents.parentId))
        .where(
          and(
            eq(studentParents.schoolSubdomain, target),
            eq(studentParents.studentId, studentId)
          )
        )
        .orderBy(asc(studentParents.createdAt));
      return rows.map((row) => toParent(row.parent));
    } catch (error) {
      if (isInvalidTextRepresentation(error)) return [];
      throw error;
    }
  }

  async listStudentsByParent(
    schoolSubdomain: string,
    parentId: string
  ): Promise<SchoolStudent[]> {
    try {
      const target = normalizeSubdomain(schoolSubdomain);
      const rows = await this.db
        .select({ student: students })
        .from(studentParents)
        .innerJoin(students, eq(students.id, studentParents.studentId))
        .where(
          and(
            eq(studentParents.schoolSubdomain, target),
            eq(studentParents.parentId, parentId)
          )
        )
        .orderBy(asc(students.createdAt));
      return rows.map((row) => toStudent(row.student));
    } catch (error) {
      if (isInvalidTextRepresentation(error)) return [];
      throw error;
    }
  }

  async recordLoginFailure(
    subdomain: string,
    maxAttempts: number,
    lockMs: number
  ): Promise<{ attempts: number; lockedUntil: string | null }> {
    const normalized = normalizeSubdomain(subdomain);
    const now = new Date();
    // Ek hi atomic UPDATE me increment (+ lock) — SELECT-then-UPDATE wala
    // read-modify-write concurrent failed logins par counter skip kar deta tha.
    // Postgres me saare SET expressions purani row values par evaluate hote
    // hain, isliye `failedLoginAttempts + 1` dono CASEs me consistent hai.
    const rows = await this.db
      .update(schools)
      .set({
        // Lock hone par counter reset, taaki lock khatam hone par poore attempts milein.
        failedLoginAttempts: sql`case when ${schools.failedLoginAttempts} + 1 >= ${maxAttempts} then 0 else ${schools.failedLoginAttempts} + 1 end`,
        lockedUntil: sql`case when ${schools.failedLoginAttempts} + 1 >= ${maxAttempts} then now() + (${lockMs} * interval '1 millisecond') else ${schools.lockedUntil} end`,
        updatedAt: sql`now()`,
      })
      .where(eq(schools.subdomain, normalized))
      .returning({
        attempts: schools.failedLoginAttempts,
        lockedUntil: schools.lockedUntil,
      });
    const row = rows[0];
    if (!row) return { attempts: 0, lockedUntil: null };

    // Lock expire hone ke baad purani locked_until DB me past date ke roop me
    // reh sakti hai — use lock mat samjho, sirf future wali date lock hai.
    const lockedUntil =
      row.lockedUntil && new Date(row.lockedUntil).getTime() > now.getTime()
        ? new Date(row.lockedUntil).toISOString()
        : null;
    return {
      attempts: lockedUntil ? maxAttempts : row.attempts,
      lockedUntil,
    };
  }

  async resetLoginFailures(subdomain: string): Promise<void> {
    await this.db
      .update(schools)
      .set({ failedLoginAttempts: 0, lockedUntil: null, updatedAt: new Date() })
      .where(eq(schools.subdomain, normalizeSubdomain(subdomain)));
  }

  async ping(): Promise<boolean> {
    try {
      await this.db.execute(sql`select 1`);
      return true;
    } catch (error) {
      console.error('Database health check failed', error);
      return false;
    }
  }

  async markWhatsAppNotified(
    schoolSubdomain: string,
    leadId: string,
    notified: boolean
  ): Promise<AdmissionLead | null> {
    const rows = await this.db
      .update(leads)
      .set({ whatsappNotified: notified, updatedAt: new Date() })
      .where(
        and(
          eq(leads.schoolSubdomain, normalizeSubdomain(schoolSubdomain)),
          eq(leads.id, leadId)
        )
      )
      .returning();
    return rows[0] ? toLead(rows[0]) : null;
  }

  async recordAudit(entry: NewAuditEntry): Promise<void> {
    await this.db.insert(auditLogs).values({
      schoolSubdomain: normalizeSubdomain(entry.schoolSubdomain),
      actor: entry.actor,
      action: entry.action,
      entityType: entry.entityType,
      entityId: entry.entityId,
      details: entry.details ?? {},
    });
  }

  async listAudit(schoolSubdomain: string, limit: number): Promise<AuditEntry[]> {
    const rows = await this.db
      .select()
      .from(auditLogs)
      .where(eq(auditLogs.schoolSubdomain, normalizeSubdomain(schoolSubdomain)))
      .orderBy(desc(auditLogs.createdAt))
      .limit(Math.max(1, Math.min(limit, 200)));

    return rows.map((row) => ({
      id: row.id,
      schoolSubdomain: row.schoolSubdomain,
      actor: row.actor,
      action: row.action,
      entityType: row.entityType,
      entityId: row.entityId,
      details: row.details,
      createdAt: row.createdAt.toISOString(),
    }));
  }

  async updateAdminPin(subdomain: string, adminPinHash: string): Promise<boolean> {
    const rows = await this.db
      .update(schools)
      .set({ adminPinHash, updatedAt: new Date() })
      .where(eq(schools.subdomain, normalizeSubdomain(subdomain)))
      .returning({ id: schools.id });
    return rows.length > 0;
  }

  async getSchoolByEmail(email: string): Promise<SchoolRecord | null> {
    const normalized = email.trim().toLowerCase();
    const rows = await this.db
      .select()
      .from(schools)
      .where(sql`lower(${schools.adminEmail}) = ${normalized}`)
      .limit(1);
    return rows[0] ? toSchoolRecord(rows[0]) : null;
  }

  async updateAdminPassword(subdomain: string, adminPasswordHash: string): Promise<boolean> {
    const rows = await this.db
      .update(schools)
      .set({ adminPasswordHash, updatedAt: new Date() })
      .where(eq(schools.subdomain, normalizeSubdomain(subdomain)))
      .returning({ id: schools.id });
    return rows.length > 0;
  }

  async createPasswordReset(subdomain: string, tokenHash: string, expiresAt: Date): Promise<void> {
    const target = normalizeSubdomain(subdomain);
    // Purane pending tokens invalidate karo taaki sirf latest link chale.
    await this.db
      .update(passwordResets)
      .set({ usedAt: new Date() })
      .where(
        and(
          eq(passwordResets.schoolSubdomain, target),
          sql`${passwordResets.usedAt} is null`
        )
      );
    await this.db.insert(passwordResets).values({
      schoolSubdomain: target,
      tokenHash,
      expiresAt,
    });
  }

  async findPasswordReset(
    tokenHash: string
  ): Promise<{ subdomain: string; expiresAt: string; usedAt: string | null } | null> {
    const rows = await this.db
      .select()
      .from(passwordResets)
      .where(eq(passwordResets.tokenHash, tokenHash))
      .limit(1);
    const row = rows[0];
    if (!row) return null;
    return {
      subdomain: row.schoolSubdomain,
      expiresAt: row.expiresAt.toISOString(),
      usedAt: row.usedAt ? row.usedAt.toISOString() : null,
    };
  }

  async consumePasswordReset(tokenHash: string): Promise<boolean> {
    const rows = await this.db
      .update(passwordResets)
      .set({ usedAt: new Date() })
      .where(and(eq(passwordResets.tokenHash, tokenHash), sql`${passwordResets.usedAt} is null`))
      .returning({ id: passwordResets.id });
    return rows.length > 0;
  }

  async invalidatePasswordResets(subdomain: string): Promise<void> {
    await this.db
      .update(passwordResets)
      .set({ usedAt: new Date() })
      .where(
        and(
          eq(passwordResets.schoolSubdomain, normalizeSubdomain(subdomain)),
          sql`${passwordResets.usedAt} is null`
        )
      );
  }

  async createSession(input: {
    id: string;
    schoolSubdomain: string;
    expiresAt: Date;
  }): Promise<void> {
    const target = normalizeSubdomain(input.schoolSubdomain);
    // Opportunistic cleanup: is school ke expired rows hata do taaki table
    // unlimited na bade (logout/password-change rows short-lived hain).
    await this.db
      .delete(sessions)
      .where(and(eq(sessions.schoolSubdomain, target), lt(sessions.expiresAt, new Date())));
    await this.db.insert(sessions).values({
      id: input.id,
      schoolSubdomain: target,
      expiresAt: input.expiresAt,
    });
  }

  async findSession(id: string): Promise<SessionRecord | null> {
    try {
      const rows = await this.db
        .select()
        .from(sessions)
        .where(eq(sessions.id, id))
        .limit(1);
      return rows[0] ? toSessionRecord(rows[0]) : null;
    } catch (error) {
      // jti UUID hona chahiye; koi malformed value aaye to 401 path chale,
      // 500 nahi (token signature valid ho tab bhi DB cast fail ho sakta hai).
      if (isInvalidTextRepresentation(error)) return null;
      throw error;
    }
  }

  async revokeSession(id: string): Promise<boolean> {
    try {
      const rows = await this.db
        .update(sessions)
        .set({ revokedAt: new Date() })
        .where(and(eq(sessions.id, id), sql`${sessions.revokedAt} is null`))
        .returning({ id: sessions.id });
      return rows.length > 0;
    } catch (error) {
      if (isInvalidTextRepresentation(error)) return false;
      throw error;
    }
  }

  async revokeSchoolSessions(subdomain: string): Promise<void> {
    await this.db
      .update(sessions)
      .set({ revokedAt: new Date() })
      .where(
        and(
          eq(sessions.schoolSubdomain, normalizeSubdomain(subdomain)),
          sql`${sessions.revokedAt} is null`
        )
      );
  }
}

export function isUniqueViolation(error: unknown): boolean {
  return postgresErrorCode(error) === '23505';
}

/**
 * Drizzle apni query errors ko `DrizzleQueryError` me wrap karta hai — asli
 * Postgres error (`code: '23505'` etc.) `error.cause` ke andar hota hai, top
 * level par nahi. Isliye cause chain walk karna zaroori hai, warna retry/404
 * mapping production me chupchaap fail ho jati hai.
 */
function postgresErrorCode(error: unknown): string | undefined {
  let current: unknown = error;
  for (let depth = 0; depth < 5 && current && typeof current === 'object'; depth += 1) {
    const code = (current as { code?: unknown }).code;
    if (typeof code === 'string') return code;
    current = (current as { cause?: unknown }).cause;
  }
  return undefined;
}

function isInvalidTextRepresentation(error: unknown): boolean {
  return postgresErrorCode(error) === '22P02';
}
