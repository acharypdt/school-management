import type {
  AdmissionLead,
  AnnouncementAudience,
  AttendanceRecord,
  AttendanceStatus,
  AuditEntry,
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
import {
  LESSON_DAY_ORDER,
  academicYearStartYear,
  computeDashboardCounts,
  computeGradeBand,
  computePercentage,
  feePeriodsElapsed,
  filterSchoolLeads,
  normalizeSubdomain,
} from '@pragya/shared';
import type { DashboardCounts } from '@pragya/shared';
import type {
  AnnouncementPage,
  AnnouncementPageQuery,
  AttendanceListQuery,
  CreateSchoolRecordInput,
  ExamPage,
  ExamPageQuery,
  FeeDuesRepoQuery,
  FeeStructurePage,
  FeeStructurePageQuery,
  LeadPage,
  LeadPageQuery,
  LessonPage,
  LessonPageQuery,
  NewAuditEntry,
  NewFeePaymentInput,
  ParentPage,
  ParentPageQuery,
  Repository,
  ResultListQuery,
  SchoolRecord,
  StaffPage,
  StaffPageQuery,
  StudentPage,
  StudentPageQuery,
  UpdateSchoolPatch,
} from '../db/repository';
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
  formatReceiptNo,
  StaffConflictError,
  StudentConflictError,
} from '../db/repository';

export class FakeRepository implements Repository {
  schools: SchoolRecord[] = [];
  leads: AdmissionLead[] = [];
  students: SchoolStudent[] = [];
  results: Array<Omit<StudentResult, 'percentage' | 'grade'>> = [];
  attendance: AttendanceRecord[] = [];
  announcements: SchoolAnnouncement[] = [];
  staff: SchoolStaffMember[] = [];
  exams: SchoolExam[] = [];
  lessons: SchoolLesson[] = [];
  parents: SchoolParent[] = [];
  studentParents: Array<{ schoolSubdomain: string; studentId: string; parentId: string }> = [];
  feeStructures: SchoolFeeStructure[] = [];
  feePayments: SchoolFeePayment[] = [];
  audit: AuditEntry[] = [];
  passwordResets: Array<{
    subdomain: string;
    tokenHash: string;
    expiresAt: string;
    usedAt: string | null;
  }> = [];
  sessions: Array<{
    id: string;
    schoolSubdomain: string;
    createdAt: string;
    expiresAt: string;
    revokedAt: string | null;
  }> = [];

  async listSchools(): Promise<SchoolRecord[]> {
    return [...this.schools].sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  }

  async getSchool(subdomain: string): Promise<SchoolRecord | null> {
    const target = normalizeSubdomain(subdomain);
    return this.schools.find((school) => school.subdomain === target) ?? null;
  }

  async createSchool(input: CreateSchoolRecordInput): Promise<SchoolRecord> {
    const record: SchoolRecord = {
      id: crypto.randomUUID(),
      ...input,
      subdomain: normalizeSubdomain(input.subdomain),
      adminPinHash: input.adminPinHash ?? null,
      adminPasswordHash: input.adminPasswordHash ?? null,
      adminEmail: input.adminEmail.trim().toLowerCase(),
      failedLoginAttempts: 0,
      lockedUntil: null,
    };
    this.schools.push(record);
    return record;
  }

  async updateSchool(
    subdomain: string,
    patch: UpdateSchoolPatch
  ): Promise<SchoolRecord | null> {
    const target = normalizeSubdomain(subdomain);
    const index = this.schools.findIndex((school) => school.subdomain === target);
    if (index === -1) return null;
    const updated: SchoolRecord = {
      ...this.schools[index],
      displayNameHi: patch.displayNameHi,
      displayNameEn: patch.displayNameEn,
      cityHi: patch.cityHi,
      cityEn: patch.cityEn,
      whatsappNumber: patch.whatsappNumber,
      classes: patch.classes,
      visibleFields: patch.visibleFields,
      features: patch.features,
    };
    this.schools[index] = updated;
    return updated;
  }

  async listLeads(schoolSubdomain: string): Promise<AdmissionLead[]> {
    const target = normalizeSubdomain(schoolSubdomain);
    return this.leads
      .filter((lead) => lead.schoolSubdomain === target)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  async listLeadsPage(
    schoolSubdomain: string,
    query: LeadPageQuery
  ): Promise<LeadPage> {
    const all = await this.listLeads(schoolSubdomain);
    const filtered = filterSchoolLeads(all, {
      className: query.className,
      status: query.status,
      dateRange: query.dateRange,
      searchQuery: query.searchQuery,
      now: query.now,
    });
    const limit = Math.max(1, Math.min(query.limit, 500));
    const offset = Math.max(0, query.offset);
    return {
      leads: filtered.slice(offset, offset + limit),
      totalCount: filtered.length,
    };
  }

  async getDashboardCounts(
    schoolSubdomain: string,
    schoolClasses: string[],
    now: Date = new Date()
  ): Promise<DashboardCounts> {
    return computeDashboardCounts(await this.listLeads(schoolSubdomain), schoolClasses, now);
  }

  async createLead(lead: AdmissionLead): Promise<AdmissionLead> {
    if (this.leads.some((existing) => existing.referenceNumber === lead.referenceNumber)) {
      throw new DuplicateReferenceError(lead.referenceNumber);
    }
    this.leads.push(lead);
    return lead;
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
    const index = this.leads.findIndex(
      (lead) => lead.id === leadId && lead.schoolSubdomain === target
    );
    if (index === -1) return null;
    const existing = this.leads[index];
    if (
      updates.expectedVersion !== undefined &&
      existing.version !== updates.expectedVersion
    ) {
      throw new LeadConflictError(existing);
    }
    const updated: AdmissionLead = {
      ...existing,
      ...(updates.status !== undefined ? { status: updates.status } : {}),
      ...(updates.notes !== undefined ? { notes: updates.notes } : {}),
      version: existing.version + 1,
      updatedAt: updates.updatedAt,
    };
    this.leads[index] = updated;
    return updated;
  }

  async findLeadByReference(
    schoolSubdomain: string,
    referenceNumber: string
  ): Promise<AdmissionLead | null> {
    const target = normalizeSubdomain(schoolSubdomain);
    return (
      this.leads.find(
        (lead) =>
          lead.schoolSubdomain === target &&
          lead.referenceNumber === referenceNumber.trim().toUpperCase()
      ) ?? null
    );
  }

  async findLeadById(
    schoolSubdomain: string,
    leadId: string
  ): Promise<AdmissionLead | null> {
    const target = normalizeSubdomain(schoolSubdomain);
    return (
      this.leads.find(
        (lead) => lead.id === leadId && lead.schoolSubdomain === target
      ) ?? null
    );
  }

  async createStudent(student: SchoolStudent): Promise<SchoolStudent> {
    const target = normalizeSubdomain(student.schoolSubdomain);
    if (
      this.students.some(
        (existing) =>
          existing.schoolSubdomain === target && existing.admissionNo === student.admissionNo
      )
    ) {
      throw new DuplicateAdmissionError(student.admissionNo);
    }
    this.students.push(student);
    return student;
  }

  async findStudentById(
    schoolSubdomain: string,
    studentId: string
  ): Promise<SchoolStudent | null> {
    const target = normalizeSubdomain(schoolSubdomain);
    return (
      this.students.find(
        (student) => student.id === studentId && student.schoolSubdomain === target
      ) ?? null
    );
  }

  async listStudentsByIds(
    schoolSubdomain: string,
    studentIds: string[]
  ): Promise<SchoolStudent[]> {
    const target = normalizeSubdomain(schoolSubdomain);
    const wanted = new Set(studentIds);
    return this.students.filter(
      (student) => student.schoolSubdomain === target && wanted.has(student.id)
    );
  }

  async findStudentByAdmissionNo(
    schoolSubdomain: string,
    admissionNo: string
  ): Promise<SchoolStudent | null> {
    const target = normalizeSubdomain(schoolSubdomain);
    const needle = admissionNo.trim().toUpperCase();
    return (
      this.students.find(
        (student) => student.schoolSubdomain === target && student.admissionNo === needle
      ) ?? null
    );
  }

  async findStudentByLeadId(
    schoolSubdomain: string,
    leadId: string
  ): Promise<SchoolStudent | null> {
    const target = normalizeSubdomain(schoolSubdomain);
    return (
      this.students.find(
        (student) => student.leadId === leadId && student.schoolSubdomain === target
      ) ?? null
    );
  }

  async listStudentsPage(
    schoolSubdomain: string,
    query: StudentPageQuery
  ): Promise<StudentPage> {
    const target = normalizeSubdomain(schoolSubdomain);
    let filtered = this.students
      .filter((student) => student.schoolSubdomain === target)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));

    if (query.className && query.className !== 'ALL') {
      filtered = filtered.filter((student) => student.className === query.className);
    }
    if (query.status && query.status !== 'ALL') {
      filtered = filtered.filter((student) => student.status === query.status);
    }
    const needle = (query.searchQuery ?? '').trim().toLowerCase();
    if (needle) {
      filtered = filtered.filter((student) =>
        [student.studentName, student.parentName, student.phone, student.admissionNo, student.referenceNumber ?? '']
          .join(' ')
          .toLowerCase()
          .includes(needle)
      );
    }

    const limit = Math.max(1, Math.min(query.limit, 500));
    const offset = Math.max(0, query.offset);
    return {
      students: filtered.slice(offset, offset + limit),
      totalCount: filtered.length,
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
    const index = this.students.findIndex(
      (student) => student.id === studentId && student.schoolSubdomain === target
    );
    if (index === -1) return null;
    const existing = this.students[index];
    if (
      updates.expectedVersion !== undefined &&
      existing.version !== updates.expectedVersion
    ) {
      throw new StudentConflictError(existing);
    }
    const updated: SchoolStudent = {
      ...existing,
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
      version: existing.version + 1,
      updatedAt: updates.updatedAt,
    };
    this.students[index] = updated;
    return updated;
  }

  private withComputed(result: Omit<StudentResult, 'percentage' | 'grade'>): StudentResult {
    const percentage = computePercentage(result.marksObtained, result.maxMarks);
    return { ...result, percentage, grade: computeGradeBand(percentage) };
  }

  async createResult(
    result: Omit<StudentResult, 'percentage' | 'grade'>
  ): Promise<StudentResult> {
    this.results.push(result);
    return this.withComputed(result);
  }

  async listResultsByStudent(
    schoolSubdomain: string,
    studentId: string,
    query: ResultListQuery = {}
  ): Promise<StudentResult[]> {
    const target = normalizeSubdomain(schoolSubdomain);
    let filtered = this.results.filter(
      (result) => result.schoolSubdomain === target && result.studentId === studentId
    );
    if (query.examName) {
      filtered = filtered.filter((result) => result.examName === query.examName);
    }
    if (query.term) {
      filtered = filtered.filter((result) => result.term === query.term);
    }
    const needle = (query.searchQuery ?? '').trim().toLowerCase();
    if (needle) {
      filtered = filtered.filter((result) =>
        `${result.subject} ${result.examName}`.toLowerCase().includes(needle)
      );
    }
    return filtered
      .map((result) => this.withComputed(result))
      .sort(
        (a, b) =>
          a.examName.localeCompare(b.examName) || a.subject.localeCompare(b.subject)
      );
  }

  async findResultById(
    schoolSubdomain: string,
    resultId: string
  ): Promise<StudentResult | null> {
    const target = normalizeSubdomain(schoolSubdomain);
    const found = this.results.find(
      (result) => result.id === resultId && result.schoolSubdomain === target
    );
    return found ? this.withComputed(found) : null;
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
    const target = normalizeSubdomain(schoolSubdomain);
    const index = this.results.findIndex(
      (result) => result.id === resultId && result.schoolSubdomain === target
    );
    if (index === -1) return null;
    const updated: Omit<StudentResult, 'percentage' | 'grade'> = {
      ...this.results[index],
      ...(updates.subject !== undefined ? { subject: updates.subject } : {}),
      ...(updates.examName !== undefined ? { examName: updates.examName } : {}),
      ...(updates.examId !== undefined ? { examId: updates.examId } : {}),
      ...(updates.term !== undefined ? { term: updates.term } : {}),
      ...(updates.marksObtained !== undefined
        ? { marksObtained: updates.marksObtained }
        : {}),
      ...(updates.maxMarks !== undefined ? { maxMarks: updates.maxMarks } : {}),
      ...(updates.notes !== undefined ? { notes: updates.notes } : {}),
      updatedAt: updates.updatedAt,
    };
    this.results[index] = updated;
    return this.withComputed(updated);
  }

  async deleteResult(schoolSubdomain: string, resultId: string): Promise<boolean> {
    const target = normalizeSubdomain(schoolSubdomain);
    const index = this.results.findIndex(
      (result) => result.id === resultId && result.schoolSubdomain === target
    );
    if (index === -1) return false;
    this.results.splice(index, 1);
    return true;
  }

  async upsertAttendance(
    record: AttendanceRecord
  ): Promise<{ record: AttendanceRecord; created: boolean }> {
    const target = normalizeSubdomain(record.schoolSubdomain);
    const index = this.attendance.findIndex(
      (existing) =>
        existing.schoolSubdomain === target &&
        existing.studentId === record.studentId &&
        existing.date === record.date
    );
    if (index !== -1) {
      const updated: AttendanceRecord = {
        ...this.attendance[index],
        status: record.status,
        notes: record.notes,
        recordedBy: record.recordedBy,
        updatedAt: record.updatedAt,
      };
      this.attendance[index] = updated;
      return { record: updated, created: false };
    }
    this.attendance.push(record);
    return { record, created: true };
  }

  async listAttendanceByStudent(
    schoolSubdomain: string,
    studentId: string,
    query: AttendanceListQuery = {}
  ): Promise<AttendanceRecord[]> {
    const target = normalizeSubdomain(schoolSubdomain);
    return this.attendance
      .filter(
        (record) =>
          record.schoolSubdomain === target &&
          record.studentId === studentId &&
          (query.from === undefined || record.date >= query.from) &&
          (query.to === undefined || record.date <= query.to) &&
          (query.status === undefined || query.status === 'ALL' || record.status === query.status)
      )
      .sort((a, b) => b.date.localeCompare(a.date));
  }

  async listAttendanceByDate(
    schoolSubdomain: string,
    date: string
  ): Promise<AttendanceRecord[]> {
    const target = normalizeSubdomain(schoolSubdomain);
    return this.attendance
      .filter((record) => record.schoolSubdomain === target && record.date === date)
      .sort((a, b) => a.studentId.localeCompare(b.studentId));
  }

  async findAttendanceById(
    schoolSubdomain: string,
    attendanceId: string
  ): Promise<AttendanceRecord | null> {
    const target = normalizeSubdomain(schoolSubdomain);
    return (
      this.attendance.find(
        (record) => record.id === attendanceId && record.schoolSubdomain === target
      ) ?? null
    );
  }

  async updateAttendance(
    schoolSubdomain: string,
    attendanceId: string,
    updates: { status?: AttendanceStatus; notes?: string; updatedAt: string }
  ): Promise<AttendanceRecord | null> {
    const target = normalizeSubdomain(schoolSubdomain);
    const index = this.attendance.findIndex(
      (record) => record.id === attendanceId && record.schoolSubdomain === target
    );
    if (index === -1) return null;
    const updated: AttendanceRecord = {
      ...this.attendance[index],
      ...(updates.status !== undefined ? { status: updates.status } : {}),
      ...(updates.notes !== undefined ? { notes: updates.notes } : {}),
      updatedAt: updates.updatedAt,
    };
    this.attendance[index] = updated;
    return updated;
  }

  async deleteAttendance(schoolSubdomain: string, attendanceId: string): Promise<boolean> {
    const target = normalizeSubdomain(schoolSubdomain);
    const index = this.attendance.findIndex(
      (record) => record.id === attendanceId && record.schoolSubdomain === target
    );
    if (index === -1) return false;
    this.attendance.splice(index, 1);
    return true;
  }

  async createAnnouncement(announcement: SchoolAnnouncement): Promise<SchoolAnnouncement> {
    this.announcements.push(announcement);
    return announcement;
  }

  async listAnnouncementsPage(
    schoolSubdomain: string,
    query: AnnouncementPageQuery
  ): Promise<AnnouncementPage> {
    const target = normalizeSubdomain(schoolSubdomain);
    const now = query.now ?? new Date();
    let filtered = this.announcements
      .filter((item) => item.schoolSubdomain === target)
      .sort((a, b) => {
        if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
        return b.publishedAt.localeCompare(a.publishedAt);
      });

    if (query.publicAudience) {
      filtered = filtered.filter(
        (item) => item.audience === 'ALL' || item.audience === query.publicAudience
      );
    } else if (query.audience && query.audience !== 'ALL') {
      filtered = filtered.filter((item) => item.audience === query.audience);
    }
    if (query.className && query.className !== 'ALL') {
      filtered = filtered.filter((item) => item.className === query.className);
    }
    if (query.activeOnly) {
      filtered = filtered.filter((item) => {
        const published = new Date(item.publishedAt).getTime() <= now.getTime();
        const notExpired =
          item.expiresAt === null || new Date(item.expiresAt).getTime() > now.getTime();
        return published && notExpired;
      });
    }
    const needle = (query.searchQuery ?? '').trim().toLowerCase();
    if (needle) {
      filtered = filtered.filter((item) =>
        `${item.title} ${item.body}`.toLowerCase().includes(needle)
      );
    }

    const limit = Math.max(1, Math.min(query.limit, 500));
    const offset = Math.max(0, query.offset);
    return {
      announcements: filtered.slice(offset, offset + limit),
      totalCount: filtered.length,
    };
  }

  async findAnnouncementById(
    schoolSubdomain: string,
    announcementId: string
  ): Promise<SchoolAnnouncement | null> {
    const target = normalizeSubdomain(schoolSubdomain);
    return (
      this.announcements.find(
        (item) => item.id === announcementId && item.schoolSubdomain === target
      ) ?? null
    );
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
    const index = this.announcements.findIndex(
      (item) => item.id === announcementId && item.schoolSubdomain === target
    );
    if (index === -1) return null;
    const existing = this.announcements[index];
    if (
      updates.expectedVersion !== undefined &&
      existing.version !== updates.expectedVersion
    ) {
      throw new AnnouncementConflictError(existing);
    }
    const updated: SchoolAnnouncement = {
      ...existing,
      ...(updates.title !== undefined ? { title: updates.title } : {}),
      ...(updates.body !== undefined ? { body: updates.body } : {}),
      ...(updates.audience !== undefined ? { audience: updates.audience } : {}),
      ...(updates.className !== undefined ? { className: updates.className } : {}),
      ...(updates.pinned !== undefined ? { pinned: updates.pinned } : {}),
      ...(updates.expiresAt !== undefined ? { expiresAt: updates.expiresAt } : {}),
      version: existing.version + 1,
      updatedAt: updates.updatedAt,
    };
    this.announcements[index] = updated;
    return updated;
  }

  async deleteAnnouncement(schoolSubdomain: string, announcementId: string): Promise<boolean> {
    const target = normalizeSubdomain(schoolSubdomain);
    const index = this.announcements.findIndex(
      (item) => item.id === announcementId && item.schoolSubdomain === target
    );
    if (index === -1) return false;
    this.announcements.splice(index, 1);
    return true;
  }

  async createStaffMember(member: SchoolStaffMember): Promise<SchoolStaffMember> {
    const target = normalizeSubdomain(member.schoolSubdomain);
    if (
      this.staff.some(
        (existing) =>
          existing.schoolSubdomain === target && existing.staffCode === member.staffCode
      )
    ) {
      throw new DuplicateStaffCodeError(member.staffCode);
    }
    this.staff.push(member);
    return member;
  }

  async findStaffById(
    schoolSubdomain: string,
    staffId: string
  ): Promise<SchoolStaffMember | null> {
    const target = normalizeSubdomain(schoolSubdomain);
    return (
      this.staff.find(
        (member) => member.id === staffId && member.schoolSubdomain === target
      ) ?? null
    );
  }

  async findStaffByCode(
    schoolSubdomain: string,
    staffCode: string
  ): Promise<SchoolStaffMember | null> {
    const target = normalizeSubdomain(schoolSubdomain);
    const needle = staffCode.trim().toUpperCase();
    return (
      this.staff.find(
        (member) => member.schoolSubdomain === target && member.staffCode === needle
      ) ?? null
    );
  }

  async listStaffPage(
    schoolSubdomain: string,
    query: StaffPageQuery
  ): Promise<StaffPage> {
    const target = normalizeSubdomain(schoolSubdomain);
    let filtered = this.staff
      .filter((member) => member.schoolSubdomain === target)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));

    if (query.staffType && query.staffType !== 'ALL') {
      filtered = filtered.filter((member) => member.staffType === query.staffType);
    }
    if (query.status && query.status !== 'ALL') {
      filtered = filtered.filter((member) => member.status === query.status);
    }
    const needle = (query.searchQuery ?? '').trim().toLowerCase();
    if (needle) {
      filtered = filtered.filter((member) =>
        [
          member.fullName,
          member.designation,
          member.phone,
          member.email ?? '',
          member.staffCode,
          ...member.subjectsTaught,
        ]
          .join(' ')
          .toLowerCase()
          .includes(needle)
      );
    }

    const limit = Math.max(1, Math.min(query.limit, 500));
    const offset = Math.max(0, query.offset);
    return {
      staff: filtered.slice(offset, offset + limit),
      totalCount: filtered.length,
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
    const index = this.staff.findIndex(
      (member) => member.id === staffId && member.schoolSubdomain === target
    );
    if (index === -1) return null;
    const existing = this.staff[index];
    if (
      updates.expectedVersion !== undefined &&
      existing.version !== updates.expectedVersion
    ) {
      throw new StaffConflictError(existing);
    }
    const updated: SchoolStaffMember = {
      ...existing,
      ...(updates.fullName !== undefined ? { fullName: updates.fullName } : {}),
      ...(updates.designation !== undefined ? { designation: updates.designation } : {}),
      ...(updates.staffType !== undefined ? { staffType: updates.staffType } : {}),
      ...(updates.phone !== undefined ? { phone: updates.phone } : {}),
      ...(updates.email !== undefined ? { email: updates.email } : {}),
      ...(updates.qualification !== undefined ? { qualification: updates.qualification } : {}),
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
      version: existing.version + 1,
      updatedAt: updates.updatedAt,
    };
    this.staff[index] = updated;
    return updated;
  }

  async createExam(exam: SchoolExam): Promise<SchoolExam> {
    this.exams.push(exam);
    return exam;
  }

  async listExamsPage(
    schoolSubdomain: string,
    query: ExamPageQuery
  ): Promise<ExamPage> {
    const target = normalizeSubdomain(schoolSubdomain);
    let filtered = this.exams
      .filter((exam) => exam.schoolSubdomain === target)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));

    if (query.examType && query.examType !== 'ALL') {
      filtered = filtered.filter((exam) => exam.examType === query.examType);
    }
    if (query.className && query.className !== 'ALL') {
      filtered = filtered.filter((exam) => exam.className === query.className);
    }
    const needle = (query.searchQuery ?? '').trim().toLowerCase();
    if (needle) {
      filtered = filtered.filter((exam) => exam.title.toLowerCase().includes(needle));
    }

    const limit = Math.max(1, Math.min(query.limit, 500));
    const offset = Math.max(0, query.offset);
    return {
      exams: filtered.slice(offset, offset + limit),
      totalCount: filtered.length,
    };
  }

  async findExamById(
    schoolSubdomain: string,
    examId: string
  ): Promise<SchoolExam | null> {
    const target = normalizeSubdomain(schoolSubdomain);
    return (
      this.exams.find((exam) => exam.id === examId && exam.schoolSubdomain === target) ?? null
    );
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
    const index = this.exams.findIndex(
      (exam) => exam.id === examId && exam.schoolSubdomain === target
    );
    if (index === -1) return null;
    const existing = this.exams[index];
    if (
      updates.expectedVersion !== undefined &&
      existing.version !== updates.expectedVersion
    ) {
      throw new ExamConflictError(existing);
    }
    const updated: SchoolExam = {
      ...existing,
      ...(updates.title !== undefined ? { title: updates.title } : {}),
      ...(updates.examType !== undefined ? { examType: updates.examType } : {}),
      ...(updates.className !== undefined ? { className: updates.className } : {}),
      ...(updates.term !== undefined ? { term: updates.term } : {}),
      ...(updates.examDate !== undefined ? { examDate: updates.examDate } : {}),
      ...(updates.maxMarks !== undefined ? { maxMarks: updates.maxMarks } : {}),
      ...(updates.notes !== undefined ? { notes: updates.notes } : {}),
      version: existing.version + 1,
      updatedAt: updates.updatedAt,
    };
    this.exams[index] = updated;
    return updated;
  }

  async deleteExam(schoolSubdomain: string, examId: string): Promise<boolean> {
    const target = normalizeSubdomain(schoolSubdomain);
    const index = this.exams.findIndex(
      (exam) => exam.id === examId && exam.schoolSubdomain === target
    );
    if (index === -1) return false;
    this.exams.splice(index, 1);
    // Exam delete par results ka link null (DB FK set-null jaisa hi).
    this.results = this.results.map((result) =>
      result.examId === examId ? { ...result, examId: null } : result
    );
    return true;
  }

  async createFeeStructure(structure: SchoolFeeStructure): Promise<SchoolFeeStructure> {
    const target = normalizeSubdomain(structure.schoolSubdomain);
    const duplicate = this.feeStructures.some(
      (existing) =>
        existing.schoolSubdomain === target &&
        existing.className === structure.className &&
        existing.title === structure.title &&
        existing.academicYear === structure.academicYear
    );
    if (duplicate) throw new DuplicateFeeStructureError(structure.title);
    const saved = { ...structure, schoolSubdomain: target };
    this.feeStructures.push(saved);
    return saved;
  }

  async listFeeStructuresPage(
    schoolSubdomain: string,
    query: FeeStructurePageQuery
  ): Promise<FeeStructurePage> {
    const target = normalizeSubdomain(schoolSubdomain);
    let filtered = this.feeStructures
      .filter((structure) => structure.schoolSubdomain === target)
      .sort(
        (a, b) =>
          b.academicYear.localeCompare(a.academicYear) || b.createdAt.localeCompare(a.createdAt)
      );

    if (query.className && query.className !== 'ALL') {
      filtered = filtered.filter((structure) => structure.className === query.className);
    }
    if (query.academicYear) {
      filtered = filtered.filter((structure) => structure.academicYear === query.academicYear);
    }
    if (query.active === true || query.active === false) {
      filtered = filtered.filter((structure) => structure.active === query.active);
    }
    const needle = (query.searchQuery ?? '').trim().toLowerCase();
    if (needle) {
      filtered = filtered.filter((structure) => structure.title.toLowerCase().includes(needle));
    }

    const limit = Math.max(1, Math.min(query.limit, 500));
    const offset = Math.max(0, query.offset);
    return {
      structures: filtered.slice(offset, offset + limit),
      totalCount: filtered.length,
    };
  }

  async findFeeStructureById(
    schoolSubdomain: string,
    structureId: string
  ): Promise<SchoolFeeStructure | null> {
    const target = normalizeSubdomain(schoolSubdomain);
    return (
      this.feeStructures.find(
        (structure) => structure.id === structureId && structure.schoolSubdomain === target
      ) ?? null
    );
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
    const index = this.feeStructures.findIndex(
      (structure) => structure.id === structureId && structure.schoolSubdomain === target
    );
    if (index === -1) return null;
    const existing = this.feeStructures[index];
    if (
      updates.expectedVersion !== undefined &&
      existing.version !== updates.expectedVersion
    ) {
      throw new FeeStructureConflictError(existing);
    }
    const updated: SchoolFeeStructure = {
      ...existing,
      ...(updates.title !== undefined ? { title: updates.title } : {}),
      ...(updates.className !== undefined ? { className: updates.className } : {}),
      ...(updates.amountPaise !== undefined ? { amountPaise: updates.amountPaise } : {}),
      ...(updates.frequency !== undefined ? { frequency: updates.frequency } : {}),
      ...(updates.academicYear !== undefined ? { academicYear: updates.academicYear } : {}),
      ...(updates.dueDate !== undefined ? { dueDate: updates.dueDate } : {}),
      ...(updates.active !== undefined ? { active: updates.active } : {}),
      ...(updates.notes !== undefined ? { notes: updates.notes } : {}),
      version: existing.version + 1,
      updatedAt: updates.updatedAt,
    };
    this.feeStructures[index] = updated;
    return updated;
  }

  async createFeePayment(input: NewFeePaymentInput): Promise<SchoolFeePayment> {
    const target = normalizeSubdomain(input.schoolSubdomain);
    const count = this.feePayments.filter(
      (payment) => payment.schoolSubdomain === target
    ).length;
    const payment: SchoolFeePayment = {
      ...input,
      schoolSubdomain: target,
      receiptNo: formatReceiptNo(count + 1),
    };
    this.feePayments.push(payment);
    return payment;
  }

  async listFeePaymentsByStudent(
    schoolSubdomain: string,
    studentId: string
  ): Promise<SchoolFeePayment[]> {
    const target = normalizeSubdomain(schoolSubdomain);
    return this.feePayments
      .filter(
        (payment) => payment.schoolSubdomain === target && payment.studentId === studentId
      )
      .sort(
        (a, b) => b.paidAt.localeCompare(a.paidAt) || b.createdAt.localeCompare(a.createdAt)
      );
  }

  async listFeeDues(
    schoolSubdomain: string,
    query: FeeDuesRepoQuery
  ): Promise<FeeDuesRow[]> {
    const target = normalizeSubdomain(schoolSubdomain);
    const yearStart = `${academicYearStartYear(query.academicYear)}-04-01`;
    const classNames = new Set<string>();
    const activeStudents = this.students.filter(
      (student) =>
        student.schoolSubdomain === target &&
        student.status === 'ACTIVE' &&
        (!query.className || query.className === 'ALL' || student.className === query.className)
    );
    for (const student of activeStudents) classNames.add(student.className);

    const structures = this.feeStructures.filter(
      (structure) =>
        structure.schoolSubdomain === target &&
        structure.academicYear === query.academicYear &&
        structure.active &&
        classNames.has(structure.className)
    );

    return activeStudents
      .sort((a, b) => a.className.localeCompare(b.className) || a.studentName.localeCompare(b.studentName))
      .map((student) => {
        const expectedPaise = structures
          .filter((structure) => structure.className === student.className)
          .reduce(
            (sum, structure) =>
              sum +
              structure.amountPaise *
                feePeriodsElapsed(structure.frequency, query.academicYear, query.asOf),
            0
          );
        const collectedPaise = this.feePayments
          .filter(
            (payment) =>
              payment.schoolSubdomain === target &&
              payment.studentId === student.id &&
              payment.paidAt >= yearStart &&
              payment.paidAt <= query.asOf
          )
          .reduce((sum, payment) => sum + payment.amountPaise, 0);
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
    this.lessons.push(lesson);
    return lesson;
  }

  async listLessonsPage(
    schoolSubdomain: string,
    query: LessonPageQuery
  ): Promise<LessonPage> {
    const target = normalizeSubdomain(schoolSubdomain);
    const dayIndex = (day: LessonDay) => LESSON_DAY_ORDER.indexOf(day);
    let filtered = this.lessons
      .filter((lesson) => lesson.schoolSubdomain === target)
      .sort(
        (a, b) =>
          dayIndex(a.day) - dayIndex(b.day) ||
          a.startTime.localeCompare(b.startTime)
      );

    if (query.className && query.className !== 'ALL') {
      filtered = filtered.filter((lesson) => lesson.className === query.className);
    }
    if (query.day && query.day !== 'ALL') {
      filtered = filtered.filter((lesson) => lesson.day === query.day);
    }
    const needle = (query.searchQuery ?? '').trim().toLowerCase();
    if (needle) {
      filtered = filtered.filter((lesson) =>
        lesson.subject.toLowerCase().includes(needle)
      );
    }

    const limit = Math.max(1, Math.min(query.limit, 500));
    const offset = Math.max(0, query.offset);
    return {
      lessons: filtered.slice(offset, offset + limit),
      totalCount: filtered.length,
    };
  }

  async findLessonById(
    schoolSubdomain: string,
    lessonId: string
  ): Promise<SchoolLesson | null> {
    const target = normalizeSubdomain(schoolSubdomain);
    return (
      this.lessons.find(
        (lesson) => lesson.id === lessonId && lesson.schoolSubdomain === target
      ) ?? null
    );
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
    const index = this.lessons.findIndex(
      (lesson) => lesson.id === lessonId && lesson.schoolSubdomain === target
    );
    if (index === -1) return null;
    const existing = this.lessons[index];
    if (
      updates.expectedVersion !== undefined &&
      existing.version !== updates.expectedVersion
    ) {
      throw new LessonConflictError(existing);
    }
    const updated: SchoolLesson = {
      ...existing,
      ...(updates.className !== undefined ? { className: updates.className } : {}),
      ...(updates.subject !== undefined ? { subject: updates.subject } : {}),
      ...(updates.teacherId !== undefined ? { teacherId: updates.teacherId } : {}),
      ...(updates.day !== undefined ? { day: updates.day } : {}),
      ...(updates.startTime !== undefined ? { startTime: updates.startTime } : {}),
      ...(updates.endTime !== undefined ? { endTime: updates.endTime } : {}),
      ...(updates.period !== undefined ? { period: updates.period } : {}),
      ...(updates.room !== undefined ? { room: updates.room } : {}),
      ...(updates.notes !== undefined ? { notes: updates.notes } : {}),
      version: existing.version + 1,
      updatedAt: updates.updatedAt,
    };
    this.lessons[index] = updated;
    return updated;
  }

  async deleteLesson(schoolSubdomain: string, lessonId: string): Promise<boolean> {
    const target = normalizeSubdomain(schoolSubdomain);
    const index = this.lessons.findIndex(
      (lesson) => lesson.id === lessonId && lesson.schoolSubdomain === target
    );
    if (index === -1) return false;
    this.lessons.splice(index, 1);
    return true;
  }

  async createParent(parent: SchoolParent): Promise<SchoolParent> {
    const target = normalizeSubdomain(parent.schoolSubdomain);
    if (
      this.parents.some(
        (existing) =>
          existing.schoolSubdomain === target && existing.phone === parent.phone
      )
    ) {
      throw new DuplicatePhoneError(parent.phone);
    }
    this.parents.push(parent);
    return parent;
  }

  async findParentById(
    schoolSubdomain: string,
    parentId: string
  ): Promise<SchoolParent | null> {
    const target = normalizeSubdomain(schoolSubdomain);
    return (
      this.parents.find(
        (parent) => parent.id === parentId && parent.schoolSubdomain === target
      ) ?? null
    );
  }

  async listParentsPage(
    schoolSubdomain: string,
    query: ParentPageQuery
  ): Promise<ParentPage> {
    const target = normalizeSubdomain(schoolSubdomain);
    let filtered = this.parents
      .filter((parent) => parent.schoolSubdomain === target)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));

    const needle = (query.searchQuery ?? '').trim().toLowerCase();
    if (needle) {
      filtered = filtered.filter((parent) =>
        [parent.fullName, parent.phone, parent.email ?? '']
          .join(' ')
          .toLowerCase()
          .includes(needle)
      );
    }

    const limit = Math.max(1, Math.min(query.limit, 500));
    const offset = Math.max(0, query.offset);
    return {
      parents: filtered.slice(offset, offset + limit),
      totalCount: filtered.length,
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
    const index = this.parents.findIndex(
      (parent) => parent.id === parentId && parent.schoolSubdomain === target
    );
    if (index === -1) return null;
    const existing = this.parents[index];
    if (
      updates.expectedVersion !== undefined &&
      existing.version !== updates.expectedVersion
    ) {
      throw new ParentConflictError(existing);
    }
    if (
      updates.phone !== undefined &&
      this.parents.some(
        (other) =>
          other.id !== parentId &&
          other.schoolSubdomain === target &&
          other.phone === updates.phone
      )
    ) {
      throw new DuplicatePhoneError(updates.phone);
    }
    const updated: SchoolParent = {
      ...existing,
      ...(updates.fullName !== undefined ? { fullName: updates.fullName } : {}),
      ...(updates.relation !== undefined ? { relation: updates.relation } : {}),
      ...(updates.phone !== undefined ? { phone: updates.phone } : {}),
      ...(updates.email !== undefined ? { email: updates.email } : {}),
      ...(updates.address !== undefined ? { address: updates.address } : {}),
      ...(updates.notes !== undefined ? { notes: updates.notes } : {}),
      version: existing.version + 1,
      updatedAt: updates.updatedAt,
    };
    this.parents[index] = updated;
    return updated;
  }

  async deleteParent(schoolSubdomain: string, parentId: string): Promise<boolean> {
    const target = normalizeSubdomain(schoolSubdomain);
    const index = this.parents.findIndex(
      (parent) => parent.id === parentId && parent.schoolSubdomain === target
    );
    if (index === -1) return false;
    this.parents.splice(index, 1);
    this.studentParents = this.studentParents.filter((link) => link.parentId !== parentId);
    return true;
  }

  async linkStudentParent(
    schoolSubdomain: string,
    studentId: string,
    parentId: string
  ): Promise<boolean> {
    const target = normalizeSubdomain(schoolSubdomain);
    const already = this.studentParents.some(
      (link) =>
        link.schoolSubdomain === target &&
        link.studentId === studentId &&
        link.parentId === parentId
    );
    if (already) return false;
    this.studentParents.push({ schoolSubdomain: target, studentId, parentId });
    return true;
  }

  async unlinkStudentParent(
    schoolSubdomain: string,
    studentId: string,
    parentId: string
  ): Promise<boolean> {
    const target = normalizeSubdomain(schoolSubdomain);
    const index = this.studentParents.findIndex(
      (link) =>
        link.schoolSubdomain === target &&
        link.studentId === studentId &&
        link.parentId === parentId
    );
    if (index === -1) return false;
    this.studentParents.splice(index, 1);
    return true;
  }

  async listParentsByStudent(
    schoolSubdomain: string,
    studentId: string
  ): Promise<SchoolParent[]> {
    const target = normalizeSubdomain(schoolSubdomain);
    const ids = this.studentParents
      .filter((link) => link.schoolSubdomain === target && link.studentId === studentId)
      .map((link) => link.parentId);
    return this.parents.filter((parent) => ids.includes(parent.id));
  }

  async listStudentsByParent(
    schoolSubdomain: string,
    parentId: string
  ): Promise<SchoolStudent[]> {
    const target = normalizeSubdomain(schoolSubdomain);
    const ids = this.studentParents
      .filter((link) => link.schoolSubdomain === target && link.parentId === parentId)
      .map((link) => link.studentId);
    return this.students.filter((student) => ids.includes(student.id));
  }

  async recordLoginFailure(
    subdomain: string,
    maxAttempts: number,
    lockMs: number
  ): Promise<{ attempts: number; lockedUntil: string | null }> {
    const target = normalizeSubdomain(subdomain);
    const index = this.schools.findIndex((school) => school.subdomain === target);
    if (index === -1) return { attempts: 0, lockedUntil: null };

    const school = this.schools[index];
    const attempts = school.failedLoginAttempts + 1;
    const shouldLock = attempts >= maxAttempts;
    const lockedUntil = shouldLock
      ? new Date(Date.now() + lockMs).toISOString()
      : null;

    this.schools[index] = {
      ...school,
      failedLoginAttempts: shouldLock ? 0 : attempts,
      lockedUntil,
    };

    return { attempts: shouldLock ? maxAttempts : attempts, lockedUntil };
  }

  async resetLoginFailures(subdomain: string): Promise<void> {
    const target = normalizeSubdomain(subdomain);
    const index = this.schools.findIndex((school) => school.subdomain === target);
    if (index === -1) return;
    this.schools[index] = {
      ...this.schools[index],
      failedLoginAttempts: 0,
      lockedUntil: null,
    };
  }

  async ping(): Promise<boolean> {
    return true;
  }

  async recordAudit(entry: NewAuditEntry): Promise<void> {
    this.audit.push({
      id: crypto.randomUUID(),
      schoolSubdomain: normalizeSubdomain(entry.schoolSubdomain),
      actor: entry.actor,
      action: entry.action,
      entityType: entry.entityType,
      entityId: entry.entityId,
      details: entry.details ?? {},
      createdAt: new Date().toISOString(),
    });
  }

  async listAudit(schoolSubdomain: string, limit: number): Promise<AuditEntry[]> {
    const target = normalizeSubdomain(schoolSubdomain);
    return this.audit
      .filter((entry) => entry.schoolSubdomain === target)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .slice(0, Math.max(1, Math.min(limit, 200)));
  }

  async markWhatsAppNotified(
    schoolSubdomain: string,
    leadId: string,
    notified: boolean
  ): Promise<AdmissionLead | null> {
    const target = normalizeSubdomain(schoolSubdomain);
    const index = this.leads.findIndex(
      (lead) => lead.id === leadId && lead.schoolSubdomain === target
    );
    if (index === -1) return null;
    const updated: AdmissionLead = {
      ...this.leads[index],
      whatsappNotified: notified,
      updatedAt: new Date().toISOString(),
    };
    this.leads[index] = updated;
    return updated;
  }

  async updateAdminPin(subdomain: string, adminPinHash: string): Promise<boolean> {
    const target = normalizeSubdomain(subdomain);
    const index = this.schools.findIndex((school) => school.subdomain === target);
    if (index === -1) return false;
    this.schools[index] = { ...this.schools[index], adminPinHash };
    return true;
  }

  async getSchoolByEmail(email: string): Promise<SchoolRecord | null> {
    const normalized = email.trim().toLowerCase();
    return this.schools.find((s) => s.adminEmail.toLowerCase() === normalized) ?? null;
  }

  async updateAdminPassword(subdomain: string, adminPasswordHash: string): Promise<boolean> {
    const target = normalizeSubdomain(subdomain);
    const index = this.schools.findIndex((school) => school.subdomain === target);
    if (index === -1) return false;
    this.schools[index] = { ...this.schools[index], adminPasswordHash };
    return true;
  }

  async createPasswordReset(subdomain: string, tokenHash: string, expiresAt: Date): Promise<void> {
    const target = normalizeSubdomain(subdomain);
    for (const row of this.passwordResets) {
      if (row.subdomain === target && row.usedAt === null) row.usedAt = new Date().toISOString();
    }
    this.passwordResets.push({
      subdomain: target,
      tokenHash,
      expiresAt: expiresAt.toISOString(),
      usedAt: null,
    });
  }

  async findPasswordReset(
    tokenHash: string
  ): Promise<{ subdomain: string; expiresAt: string; usedAt: string | null } | null> {
    const row = this.passwordResets.find((r) => r.tokenHash === tokenHash);
    return row ? { subdomain: row.subdomain, expiresAt: row.expiresAt, usedAt: row.usedAt } : null;
  }

  async consumePasswordReset(tokenHash: string): Promise<boolean> {
    const row = this.passwordResets.find((r) => r.tokenHash === tokenHash && r.usedAt === null);
    if (!row) return false;
    row.usedAt = new Date().toISOString();
    return true;
  }

  async invalidatePasswordResets(subdomain: string): Promise<void> {
    const target = normalizeSubdomain(subdomain);
    for (const row of this.passwordResets) {
      if (row.subdomain === target && row.usedAt === null) row.usedAt = new Date().toISOString();
    }
  }

  async createSession(input: {
    id: string;
    schoolSubdomain: string;
    expiresAt: Date;
  }): Promise<void> {
    const target = normalizeSubdomain(input.schoolSubdomain);
    const now = Date.now();
    this.sessions = this.sessions.filter(
      (row) => !(row.schoolSubdomain === target && new Date(row.expiresAt).getTime() <= now)
    );
    this.sessions.push({
      id: input.id,
      schoolSubdomain: target,
      createdAt: new Date().toISOString(),
      expiresAt: input.expiresAt.toISOString(),
      revokedAt: null,
    });
  }

  async findSession(id: string): Promise<{
    id: string;
    schoolSubdomain: string;
    createdAt: string;
    expiresAt: string;
    revokedAt: string | null;
  } | null> {
    const row = this.sessions.find((candidate) => candidate.id === id);
    return row ? { ...row } : null;
  }

  async revokeSession(id: string): Promise<boolean> {
    const row = this.sessions.find((candidate) => candidate.id === id && candidate.revokedAt === null);
    if (!row) return false;
    row.revokedAt = new Date().toISOString();
    return true;
  }

  async revokeSchoolSessions(subdomain: string): Promise<void> {
    const target = normalizeSubdomain(subdomain);
    const now = new Date().toISOString();
    for (const row of this.sessions) {
      if (row.schoolSubdomain === target && row.revokedAt === null) row.revokedAt = now;
    }
  }
}

export function makeSchoolRecord(
  config: SchoolConfig,
  id: string,
  adminPasswordHash: string | null,
  adminPinHash: string | null = null
): SchoolRecord {
  return {
    id,
    subdomain: config.subdomain,
    displayNameHi: config.displayNameHi,
    displayNameEn: config.displayNameEn,
    cityHi: config.cityHi,
    cityEn: config.cityEn,
    whatsappNumber: config.whatsappNumber,
    adminPinHash,
    adminPasswordHash,
    adminEmail: config.adminEmail,
    classes: config.classes,
    visibleFields: config.visibleFields as FormFieldsConfig,
    features: config.features as SchoolFeatureFlags,
    createdAt: config.createdAt,
    failedLoginAttempts: 0,
    lockedUntil: null,
  };
}
