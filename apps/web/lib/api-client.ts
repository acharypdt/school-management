import type {
  AdmissionLead,
  AdminAnnouncementsResponse,
  AdminExamsResponse,
  AdminLessonsResponse,
  AdminParentsResponse,
  AdminStaffResponse,
  AdminStudentsResponse,
  AttendanceRecord,
  AttendanceStatus,
  AttendanceSummary,
  AuditEntry,
  AdminLeadsResponse,
  BulkAttendanceApiInput,
  CreateAnnouncementApiInput,
  CreateAttendanceApiInput,
  AdminFeePaymentsResponse,
  AdminFeeStructuresResponse,
  CreateExamApiInput,
  CreateFeePaymentApiInput,
  CreateFeeStructureApiInput,
  CreateLeadInput,
  CreateLessonApiInput,
  CreateParentApiInput,
  CreateResultApiInput,
  CreateStaffApiInput,
  FeeDuesResponse,
  CreateStudentApiInput,
  LeadQueryInput,
  PublicReferenceStatus,
  PublicSchool,
  RegisterSchoolApiInput,
  ResultSummary,
  SchoolAnnouncement,
  SchoolExam,
  SchoolFeePayment,
  SchoolFeeStructure,
  SchoolLesson,
  SchoolParent,
  SchoolStaffMember,
  SchoolStudent,
  SignupApiInput,
  StudentResult,
  UpdateAnnouncementApiInput,
  UpdateAttendanceApiInput,
  UpdateExamApiInput,
  UpdateFeeStructureApiInput,
  UpdateLeadApiInput,
  UpdateLessonApiInput,
  UpdateParentApiInput,
  UpdateResultApiInput,
  UpdateSchoolApiInput,
  UpdateStaffApiInput,
  UpdateStudentApiInput,
} from '@pragya/shared';

const configuredBase = process.env.NEXT_PUBLIC_API_URL?.trim() ?? '';
const API_ROOT = configuredBase
  ? `${configuredBase.replace(/\/+$/, '')}/api`
  : '/api';

export class ApiError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: string,
    message: string
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

const REQUEST_TIMEOUT_MS = 12_000;

async function fetchOnce(path: string, init: RequestInit, timeoutMs: number = REQUEST_TIMEOUT_MS): Promise<Response> {
  const timeoutSignal = AbortSignal.timeout(timeoutMs);
  const signal = init.signal && 'any' in AbortSignal ? AbortSignal.any([init.signal, timeoutSignal]) : (init.signal ?? timeoutSignal);
  return fetch(`${API_ROOT}${path}`, {
    ...init,
    signal,
    credentials: 'include',
    headers: {
      ...(init.body ? { 'Content-Type': 'application/json' } : {}),
      ...(init.headers ?? {}),
    },
  });
}

async function request<T>(path: string, init: RequestInit = {}, options?: { timeoutMs?: number }): Promise<T> {
  const method = (init.method ?? 'GET').toUpperCase();
  // Idempotent GETs par ek halka retry — Neon cold start / transient network
  // par pehli call aksar slow-fail hoti hai; dusra attempt turant succeed karta hai.
  const attempts = method === 'GET' ? 2 : 1;
  let lastError: unknown;
  for (let attempt = 0; attempt < attempts; attempt += 1) {
    try {
      const response = await fetchOnce(path, init, options?.timeoutMs);
      const payload = await readPayload(response);
      if (!response.ok) {
        const error = (payload as { error?: { code?: string; message?: string } } | null)?.error;
        throw new ApiError(
          response.status,
          error?.code ?? 'REQUEST_FAILED',
          error?.message ?? 'अनुरोध पूरा नहीं हो सका। कृपया पुनः प्रयास करें।'
        );
      }
      return payload as T;
    } catch (error) {
      lastError = error;
      const isTimeout = error instanceof DOMException && error.name === 'TimeoutError';
      const isAbort = error instanceof DOMException && error.name === 'AbortError';
      const retryable = isTimeout || isAbort || !(error instanceof ApiError);
      if (attempt + 1 >= attempts || !retryable) throw error;
      await new Promise((resolve) => setTimeout(resolve, 350));
    }
  }
  throw lastError instanceof Error ? lastError : new Error('अनुरोध पूरा नहीं हो सका।');
}

async function readPayload(response: Response): Promise<unknown> {
  const text = await response.text();
  if (!text) return null;
  try {
    return JSON.parse(text) as unknown;
  } catch {
    return { error: { code: 'INVALID_RESPONSE', message: text.slice(0, 200) } };
  }
}

let schoolsCache: { at: number; schools: PublicSchool[] } | null = null;
const SCHOOLS_CACHE_MS = 30_000;

export async function listSchools(): Promise<PublicSchool[]> {
  if (schoolsCache && Date.now() - schoolsCache.at < SCHOOLS_CACHE_MS) {
    return schoolsCache.schools;
  }
  const data = await request<{ schools: PublicSchool[] }>('/schools');
  schoolsCache = { at: Date.now(), schools: data.schools };
  return data.schools;
}

/** Signup/create ke baad cache invalid karo taaki naya school turant dikhe. */
export function invalidateSchoolsCache(): void {
  schoolsCache = null;
}

export async function login(email: string, password: string): Promise<PublicSchool> {
  const data = await request<{ school: PublicSchool }>('/auth/login', {
    method: 'POST',
    body: JSON.stringify({ email: email.trim().toLowerCase(), password }),
  });
  return data.school;
}

export async function forgotPassword(email: string): Promise<void> {
  await request<{ ok: true }>('/auth/forgot-password', {
    method: 'POST',
    body: JSON.stringify({ email: email.trim().toLowerCase() }),
  });
}

export async function resetPassword(token: string, newPassword: string): Promise<void> {
  await request<{ ok: true }>('/auth/reset-password', {
    method: 'POST',
    body: JSON.stringify({ token, newPassword }),
  });
}

export async function changePassword(currentPassword: string, newPassword: string): Promise<void> {
  await request<{ ok: true }>('/auth/change-password', {
    method: 'POST',
    body: JSON.stringify({ currentPassword, newPassword }),
  });
}

export async function logout(): Promise<void> {
  await request<{ ok: true }>('/auth/logout', { method: 'POST' });
}

export async function currentSession(): Promise<PublicSchool | null> {
  try {
    const data = await request<{ school: PublicSchool }>('/auth/me');
    return data.school;
  } catch (error) {
    if (error instanceof ApiError && (error.status === 401 || error.status === 403)) return null;
    throw error;
  }
}

export async function createInquiry(
  input: Omit<CreateLeadInput, 'now'>
): Promise<AdmissionLead> {
  const data = await request<{ lead: AdmissionLead }>('/inquiries', {
    method: 'POST',
    body: JSON.stringify(input),
  });
  return data.lead;
}

export async function lookupReference(input: {
  schoolSubdomain: string;
  referenceNumber: string;
  phone: string;
}): Promise<PublicReferenceStatus> {
  return request<PublicReferenceStatus>('/reference-lookup', {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export interface PublicResultsResponse {
  admissionNo: string;
  studentName: string;
  className: string;
  results: StudentResult[];
  summary: ResultSummary;
}

export async function lookupPublicResults(input: {
  schoolSubdomain: string;
  admissionNo: string;
  phone: string;
}): Promise<PublicResultsResponse> {
  return request<PublicResultsResponse>('/public-results', {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export async function listLeads(query: LeadQueryInput = {}): Promise<AdminLeadsResponse> {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) {
    if (value !== undefined && value !== '' && value !== 'ALL') params.set(key, String(value));
  }
  const suffix = params.toString() ? `?${params.toString()}` : '';
  return request<AdminLeadsResponse>(`/admin/leads${suffix}`);
}

export async function updateLead(
  leadId: string,
  updates: UpdateLeadApiInput
): Promise<AdmissionLead> {
  const data = await request<{ lead: AdmissionLead }>(`/admin/leads/${leadId}`, {
    method: 'PATCH',
    body: JSON.stringify(updates),
  });
  return data.lead;
}

export async function saveSchoolSettings(
  subdomain: string,
  input: UpdateSchoolApiInput
): Promise<PublicSchool> {
  const data = await request<{ school: PublicSchool }>(`/schools/${subdomain}`, {
    method: 'PATCH',
    body: JSON.stringify(input),
  });
  return data.school;
}

export async function createSchool(
  input: RegisterSchoolApiInput,
  platformToken: string
): Promise<PublicSchool> {
  const data = await request<{ school: PublicSchool }>('/schools', {
    method: 'POST',
    headers: { 'X-Platform-Admin-Token': platformToken },
    body: JSON.stringify(input),
  });
  return data.school;
}

export async function listAudit(limit = 50): Promise<AuditEntry[]> {
  const data = await request<{ entries: AuditEntry[] }>(`/admin/audit?limit=${limit}`);
  return data.entries;
}

export async function signupSchool(input: SignupApiInput): Promise<PublicSchool> {
  const data = await request<{ school: PublicSchool }>('/schools/signup', {
    method: 'POST',
    body: JSON.stringify(input),
  });
  return data.school;
}

/** DPDP: school ka saara data JSON me export karta hai (blob caller download karta hai). */
export async function exportSchoolJson(): Promise<Blob> {
  const response = await fetch(`${API_ROOT}/admin/export.json`, {
    credentials: 'include',
  });
  if (!response.ok) {
    const payload = await readPayload(response);
    const error = (payload as { error?: { message?: string } } | null)?.error;
    throw new ApiError(
      response.status,
      'EXPORT_FAILED',
      error?.message ?? 'डेटा निर्यात नहीं हो सका।'
    );
  }
  return response.blob();
}

export async function exportLeadsCsv(
  query: LeadQueryInput = {},
  lang: 'hi' | 'en' = 'hi'
): Promise<void> {
  const params = new URLSearchParams({ lang });
  for (const [key, value] of Object.entries(query)) {
    if (value !== undefined && value !== '' && value !== 'ALL') params.set(key, String(value));
  }
  const response = await fetch(`${API_ROOT}/admin/leads/export.csv?${params.toString()}`, {
    credentials: 'include',
  });
  if (!response.ok) {
    const payload = await readPayload(response);
    const error = (payload as { error?: { message?: string } } | null)?.error;
    throw new ApiError(
      response.status,
      'EXPORT_FAILED',
      error?.message ?? 'CSV एक्सपोर्ट नहीं हो सका।'
    );
  }
  const blob = await response.blob();
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `admission-leads-${new Date().toISOString().slice(0, 10)}.csv`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

// ─── Enrolled students ───

export interface StudentListQuery {
  className?: string;
  status?: string;
  searchQuery?: string;
  limit?: number;
  offset?: number;
}

export async function listStudents(
  query: StudentListQuery = {}
): Promise<AdminStudentsResponse> {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) {
    if (value !== undefined && value !== '' && value !== 'ALL') params.set(key, String(value));
  }
  const suffix = params.toString() ? `?${params.toString()}` : '';
  return request<AdminStudentsResponse>(`/admin/students${suffix}`);
}

export async function createStudent(input: CreateStudentApiInput): Promise<SchoolStudent> {
  const data = await request<{ student: SchoolStudent }>('/admin/students', {
    method: 'POST',
    body: JSON.stringify(input),
  });
  return data.student;
}

export async function getStudent(studentId: string): Promise<SchoolStudent> {
  const data = await request<{ student: SchoolStudent }>(`/admin/students/${studentId}`);
  return data.student;
}

export async function updateStudent(
  studentId: string,
  input: UpdateStudentApiInput
): Promise<SchoolStudent> {
  const data = await request<{ student: SchoolStudent }>(`/admin/students/${studentId}`, {
    method: 'PATCH',
    body: JSON.stringify(input),
  });
  return data.student;
}

/** Admission lead ko enrolled student me badlo (ek lead = ek student). */
export async function convertLeadToStudent(leadId: string): Promise<SchoolStudent> {
  const data = await request<{ student: SchoolStudent }>(
    `/admin/leads/${leadId}/convert-to-student`,
    { method: 'POST', body: JSON.stringify({}) }
  );
  return data.student;
}

// ─── Student results ───

export async function listStudentResults(
  studentId: string
): Promise<{ results: StudentResult[]; summary: ResultSummary }> {
  return request<{ results: StudentResult[]; summary: ResultSummary }>(
    `/admin/students/${studentId}/results`
  );
}

export async function createStudentResult(
  studentId: string,
  input: CreateResultApiInput
): Promise<StudentResult> {
  const data = await request<{ result: StudentResult }>(
    `/admin/students/${studentId}/results`,
    { method: 'POST', body: JSON.stringify(input) }
  );
  return data.result;
}

export async function updateStudentResult(
  resultId: string,
  input: UpdateResultApiInput
): Promise<StudentResult> {
  const data = await request<{ result: StudentResult }>(`/admin/results/${resultId}`, {
    method: 'PATCH',
    body: JSON.stringify(input),
  });
  return data.result;
}

export async function deleteStudentResult(resultId: string): Promise<void> {
  await request<{ ok: boolean }>(`/admin/results/${resultId}`, { method: 'DELETE' });
}

// ─── Attendance ───

export interface AttendanceRegisterEntry {
  student: SchoolStudent;
  record: AttendanceRecord | null;
  status: AttendanceStatus | null;
}

export interface AttendanceRegisterResponse {
  date: string;
  className: string | null;
  totalStudents: number;
  markedCount: number;
  entries: AttendanceRegisterEntry[];
}

export async function markAttendance(
  studentId: string,
  input: CreateAttendanceApiInput
): Promise<{ record: AttendanceRecord; created: boolean }> {
  return request<{ record: AttendanceRecord; created: boolean }>(
    `/admin/students/${studentId}/attendance`,
    { method: 'POST', body: JSON.stringify(input) }
  );
}

export async function bulkAttendance(
  input: BulkAttendanceApiInput
): Promise<{ records: AttendanceRecord[]; created: number; updated: number }> {
  return request<{ records: AttendanceRecord[]; created: number; updated: number }>(
    '/admin/attendance/bulk',
    { method: 'POST', body: JSON.stringify(input) },
    // Poori class ka bulk server par sequential upserts karta hai (500 entries
    // tak) — default 12s timeout par client pehle ruk sakta hai jabki worker
    // commit karta rehta hai. Isliye lamba window.
    { timeoutMs: 60_000 }
  );
}

export async function getStudentAttendance(
  studentId: string,
  query: { from?: string; to?: string; status?: string } = {}
): Promise<{ records: AttendanceRecord[]; summary: AttendanceSummary }> {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) {
    if (value) params.set(key, value);
  }
  const suffix = params.toString() ? `?${params.toString()}` : '';
  return request<{ records: AttendanceRecord[]; summary: AttendanceSummary }>(
    `/admin/students/${studentId}/attendance${suffix}`
  );
}

export async function getAttendanceRegister(
  date: string,
  className?: string
): Promise<AttendanceRegisterResponse> {
  const params = new URLSearchParams({ date });
  if (className && className !== 'ALL') params.set('className', className);
  return request<AttendanceRegisterResponse>(`/admin/attendance/register?${params.toString()}`);
}

export async function updateAttendance(
  attendanceId: string,
  input: UpdateAttendanceApiInput
): Promise<AttendanceRecord> {
  const data = await request<{ record: AttendanceRecord }>(
    `/admin/attendance/${attendanceId}`,
    { method: 'PATCH', body: JSON.stringify(input) }
  );
  return data.record;
}

export async function deleteAttendance(attendanceId: string): Promise<void> {
  await request<{ ok: boolean }>(`/admin/attendance/${attendanceId}`, { method: 'DELETE' });
}

// ─── Announcements ───

export interface AnnouncementListQuery {
  audience?: string;
  className?: string;
  searchQuery?: string;
  active?: boolean;
  limit?: number;
  offset?: number;
}

export async function listAnnouncements(
  query: AnnouncementListQuery = {}
): Promise<AdminAnnouncementsResponse> {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) {
    if (value !== undefined && value !== '' && value !== 'ALL' && value !== false) {
      params.set(key, String(value));
    }
  }
  const suffix = params.toString() ? `?${params.toString()}` : '';
  return request<AdminAnnouncementsResponse>(`/admin/announcements${suffix}`);
}

export async function createAnnouncement(
  input: CreateAnnouncementApiInput
): Promise<SchoolAnnouncement> {
  const data = await request<{ announcement: SchoolAnnouncement }>('/admin/announcements', {
    method: 'POST',
    body: JSON.stringify(input),
  });
  return data.announcement;
}

export async function updateAnnouncement(
  announcementId: string,
  input: UpdateAnnouncementApiInput
): Promise<SchoolAnnouncement> {
  const data = await request<{ announcement: SchoolAnnouncement }>(
    `/admin/announcements/${announcementId}`,
    { method: 'PATCH', body: JSON.stringify(input) }
  );
  return data.announcement;
}

export async function deleteAnnouncement(announcementId: string): Promise<void> {
  await request<{ ok: boolean }>(`/admin/announcements/${announcementId}`, {
    method: 'DELETE',
  });
}

export async function listPublicAnnouncements(
  schoolSubdomain: string,
  audience: 'PARENTS' | 'STUDENTS' = 'PARENTS'
): Promise<SchoolAnnouncement[]> {
  const params = new URLSearchParams({ schoolSubdomain, audience });
  const data = await request<{ announcements: SchoolAnnouncement[] }>(
    `/public/announcements?${params.toString()}`
  );
  return data.announcements;
}

// ─── Staff ───

export interface StaffListQuery {
  staffType?: string;
  status?: string;
  searchQuery?: string;
  limit?: number;
  offset?: number;
}

export async function listStaff(query: StaffListQuery = {}): Promise<AdminStaffResponse> {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) {
    if (value !== undefined && value !== '' && value !== 'ALL') params.set(key, String(value));
  }
  const suffix = params.toString() ? `?${params.toString()}` : '';
  return request<AdminStaffResponse>(`/admin/staff${suffix}`);
}

export async function createStaff(input: CreateStaffApiInput): Promise<SchoolStaffMember> {
  const data = await request<{ staff: SchoolStaffMember }>('/admin/staff', {
    method: 'POST',
    body: JSON.stringify(input),
  });
  return data.staff;
}

export async function getStaff(staffId: string): Promise<SchoolStaffMember> {
  const data = await request<{ staff: SchoolStaffMember }>(`/admin/staff/${staffId}`);
  return data.staff;
}

export async function updateStaff(
  staffId: string,
  input: UpdateStaffApiInput
): Promise<SchoolStaffMember> {
  const data = await request<{ staff: SchoolStaffMember }>(`/admin/staff/${staffId}`, {
    method: 'PATCH',
    body: JSON.stringify(input),
  });
  return data.staff;
}

// ─── Exams ───

export interface ExamListQuery {
  examType?: string;
  className?: string;
  searchQuery?: string;
  limit?: number;
  offset?: number;
}

export async function listExams(query: ExamListQuery = {}): Promise<AdminExamsResponse> {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) {
    if (value !== undefined && value !== '' && value !== 'ALL') params.set(key, String(value));
  }
  const suffix = params.toString() ? `?${params.toString()}` : '';
  return request<AdminExamsResponse>(`/admin/exams${suffix}`);
}

export async function createExam(input: CreateExamApiInput): Promise<SchoolExam> {
  const data = await request<{ exam: SchoolExam }>('/admin/exams', {
    method: 'POST',
    body: JSON.stringify(input),
  });
  return data.exam;
}

export async function updateExam(examId: string, input: UpdateExamApiInput): Promise<SchoolExam> {
  const data = await request<{ exam: SchoolExam }>(`/admin/exams/${examId}`, {
    method: 'PATCH',
    body: JSON.stringify(input),
  });
  return data.exam;
}

export async function deleteExam(examId: string): Promise<void> {
  await request<{ ok: boolean }>(`/admin/exams/${examId}`, { method: 'DELETE' });
}

// ─── Fees ───

export interface FeeStructureListQuery {
  className?: string;
  academicYear?: string;
  active?: string;
  searchQuery?: string;
  limit?: number;
  offset?: number;
}

export async function listFeeStructures(
  query: FeeStructureListQuery = {}
): Promise<AdminFeeStructuresResponse> {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) {
    if (value !== undefined && value !== '' && value !== 'ALL') params.set(key, String(value));
  }
  const suffix = params.toString() ? `?${params.toString()}` : '';
  return request<AdminFeeStructuresResponse>(`/admin/fee-structures${suffix}`);
}

export async function createFeeStructure(
  input: CreateFeeStructureApiInput
): Promise<SchoolFeeStructure> {
  const data = await request<{ structure: SchoolFeeStructure }>('/admin/fee-structures', {
    method: 'POST',
    body: JSON.stringify(input),
  });
  return data.structure;
}

export async function updateFeeStructure(
  structureId: string,
  input: UpdateFeeStructureApiInput
): Promise<SchoolFeeStructure> {
  const data = await request<{ structure: SchoolFeeStructure }>(
    `/admin/fee-structures/${structureId}`,
    {
      method: 'PATCH',
      body: JSON.stringify(input),
    }
  );
  return data.structure;
}

export async function listStudentFeePayments(
  studentId: string
): Promise<AdminFeePaymentsResponse> {
  return request<AdminFeePaymentsResponse>(`/admin/students/${studentId}/fee-payments`);
}

export async function createFeePayment(
  studentId: string,
  input: CreateFeePaymentApiInput
): Promise<SchoolFeePayment> {
  const data = await request<{ payment: SchoolFeePayment }>(
    `/admin/students/${studentId}/fee-payments`,
    {
      method: 'POST',
      body: JSON.stringify(input),
    }
  );
  return data.payment;
}

export interface FeeDuesApiQuery {
  className?: string;
  academicYear?: string;
  asOf?: string;
}

export async function getFeeDues(query: FeeDuesApiQuery = {}): Promise<FeeDuesResponse> {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) {
    if (value !== undefined && value !== '') params.set(key, String(value));
  }
  const suffix = params.toString() ? `?${params.toString()}` : '';
  return request<FeeDuesResponse>(`/admin/fees/dues${suffix}`);
}

// ─── Timetable (lessons) ───

export interface LessonListQuery {
  className?: string;
  day?: string;
  searchQuery?: string;
  limit?: number;
  offset?: number;
}

export async function listLessons(query: LessonListQuery = {}): Promise<AdminLessonsResponse> {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) {
    if (value !== undefined && value !== '' && value !== 'ALL') params.set(key, String(value));
  }
  const suffix = params.toString() ? `?${params.toString()}` : '';
  return request<AdminLessonsResponse>(`/admin/lessons${suffix}`);
}

export async function createLesson(input: CreateLessonApiInput): Promise<SchoolLesson> {
  const data = await request<{ lesson: SchoolLesson }>('/admin/lessons', {
    method: 'POST',
    body: JSON.stringify(input),
  });
  return data.lesson;
}

export async function updateLesson(
  lessonId: string,
  input: UpdateLessonApiInput
): Promise<SchoolLesson> {
  const data = await request<{ lesson: SchoolLesson }>(`/admin/lessons/${lessonId}`, {
    method: 'PATCH',
    body: JSON.stringify(input),
  });
  return data.lesson;
}

export async function deleteLesson(lessonId: string): Promise<void> {
  await request<{ ok: boolean }>(`/admin/lessons/${lessonId}`, { method: 'DELETE' });
}

export interface PublicTimetableLesson extends SchoolLesson {
  teacherName: string | null;
}

export async function getPublicTimetable(
  schoolSubdomain: string,
  className: string
): Promise<PublicTimetableLesson[]> {
  const params = new URLSearchParams({ schoolSubdomain, className });
  const data = await request<{ className: string; lessons: PublicTimetableLesson[] }>(
    `/public/timetable?${params.toString()}`
  );
  return data.lessons;
}

// ─── Parents ───

export interface ParentListQuery {
  searchQuery?: string;
  limit?: number;
  offset?: number;
}

export async function listParents(query: ParentListQuery = {}): Promise<AdminParentsResponse> {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) {
    if (value !== undefined && value !== '' && value !== 'ALL') params.set(key, String(value));
  }
  const suffix = params.toString() ? `?${params.toString()}` : '';
  return request<AdminParentsResponse>(`/admin/parents${suffix}`);
}

export async function createParent(input: CreateParentApiInput): Promise<SchoolParent> {
  const data = await request<{ parent: SchoolParent }>('/admin/parents', {
    method: 'POST',
    body: JSON.stringify(input),
  });
  return data.parent;
}

export async function getParent(parentId: string): Promise<SchoolParent> {
  const data = await request<{ parent: SchoolParent }>(`/admin/parents/${parentId}`);
  return data.parent;
}

export async function updateParent(
  parentId: string,
  input: UpdateParentApiInput
): Promise<SchoolParent> {
  const data = await request<{ parent: SchoolParent }>(`/admin/parents/${parentId}`, {
    method: 'PATCH',
    body: JSON.stringify(input),
  });
  return data.parent;
}

export async function deleteParent(parentId: string): Promise<void> {
  await request<{ ok: boolean }>(`/admin/parents/${parentId}`, { method: 'DELETE' });
}

export async function listStudentParents(studentId: string): Promise<SchoolParent[]> {
  const data = await request<{ parents: SchoolParent[] }>(
    `/admin/students/${studentId}/parents`
  );
  return data.parents;
}

export async function linkStudentParent(
  studentId: string,
  parentId: string
): Promise<SchoolParent> {
  const data = await request<{ parent: SchoolParent }>(
    `/admin/students/${studentId}/parents`,
    { method: 'POST', body: JSON.stringify({ parentId }) }
  );
  return data.parent;
}

export async function unlinkStudentParent(studentId: string, parentId: string): Promise<void> {
  await request<{ ok: boolean }>(`/admin/students/${studentId}/parents/${parentId}`, {
    method: 'DELETE',
  });
}

export async function listParentStudents(parentId: string): Promise<SchoolStudent[]> {
  const data = await request<{ students: SchoolStudent[] }>(
    `/admin/parents/${parentId}/students`
  );
  return data.students;
}
