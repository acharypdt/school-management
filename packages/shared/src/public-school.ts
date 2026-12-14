import type { DashboardCounts } from './pragya-engine';
import type {
  AdmissionLead,
  FeeDuesRow,
  LeadStatus,
  ResultSummary,
  SchoolAnnouncement,
  SchoolConfig,
  SchoolExam,
  SchoolFeePayment,
  SchoolFeeStructure,
  SchoolLesson,
  SchoolParent,
  SchoolStaffMember,
  SchoolStudent,
  StudentResult,
} from './tenant-rules';

/**
 * School shape safe to send to a browser: never expose the admin PIN or PIN hash.
 */
export type PublicSchool = Omit<SchoolConfig, 'adminPin'>;

export function toPublicSchool(school: SchoolConfig): PublicSchool {
  const { adminPin: _adminPin, ...safe } = school;
  return safe;
}

/** Minimal, phone-verified data returned by the public reference lookup endpoint. */
export interface PublicReferenceStatus {
  referenceNumber: string;
  studentName: string;
  className: string;
  status: LeadStatus;
  notes: string;
  createdAt: string;
}

export interface AdminLeadsResponse {
  leads: AdmissionLead[];
  counts: DashboardCounts;
  /** Filter ke baad kitne leads hain (pagination se pehle). */
  totalCount: number;
  limit: number;
  offset: number;
  hasMore: boolean;
}

export interface AdminStudentsResponse {
  students: SchoolStudent[];
  totalCount: number;
  limit: number;
  offset: number;
  hasMore: boolean;
}

/** Parent ko phone-verified public result lookup par milne wala shape. */
export interface PublicStudentResult {
  admissionNo: string;
  studentName: string;
  className: string;
  results: StudentResult[];
  summary: ResultSummary;
}

export interface AdminAnnouncementsResponse {
  announcements: SchoolAnnouncement[];
  totalCount: number;
  limit: number;
  offset: number;
  hasMore: boolean;
}

export interface AdminStaffResponse {
  staff: SchoolStaffMember[];
  totalCount: number;
  limit: number;
  offset: number;
  hasMore: boolean;
}

export interface AdminExamsResponse {
  exams: SchoolExam[];
  totalCount: number;
  limit: number;
  offset: number;
  hasMore: boolean;
}

export interface AdminLessonsResponse {
  lessons: SchoolLesson[];
  totalCount: number;
  limit: number;
  offset: number;
  hasMore: boolean;
}

export interface AdminParentsResponse {
  parents: SchoolParent[];
  totalCount: number;
  limit: number;
  offset: number;
  hasMore: boolean;
}

export interface AdminFeeStructuresResponse {
  structures: SchoolFeeStructure[];
  totalCount: number;
  limit: number;
  offset: number;
  hasMore: boolean;
}

export interface AdminFeePaymentsResponse {
  payments: SchoolFeePayment[];
  /** Saari entries ka signed kul (paisa) — PAYMENT − REFUND ka asar. */
  totalCollectedPaise: number;
}

export interface FeeDuesResponse {
  academicYear: string;
  /** YYYY-MM-DD — is tithi tak ka expected hisab. */
  asOf: string;
  rows: FeeDuesRow[];
  totals: {
    expectedPaise: number;
    collectedPaise: number;
    balancePaise: number;
    studentCount: number;
  };
}

/** Ek audit entry — school-scoped activity log. */
export interface AuditEntry {
  id: string;
  schoolSubdomain: string;
  actor: string;
  action: string;
  entityType: string;
  entityId: string;
  details: Record<string, unknown>;
  createdAt: string;
}

export interface AdminAuditResponse {
  entries: AuditEntry[];
}
