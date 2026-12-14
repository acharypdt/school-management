import { sql } from 'drizzle-orm';
import {
  boolean,
  check,
  date,
  index,
  integer,
  jsonb,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';
import {
  ANNOUNCEMENT_AUDIENCE_ORDER,
  ATTENDANCE_STATUS_ORDER,
  EXAM_TYPE_ORDER,
  FEE_FREQUENCY_ORDER,
  FEE_PAYMENT_KIND_ORDER,
  FEE_PAYMENT_MODE_ORDER,
  LEAD_STATUS_ORDER,
  LESSON_DAY_ORDER,
  STAFF_STATUS_ORDER,
  STAFF_TYPE_ORDER,
  STUDENT_STATUS_ORDER,
  type AnnouncementAudience,
  type AttendanceStatus,
  type ExamType,
  type FeeFrequency,
  type FeePaymentKind,
  type FeePaymentMode,
  type FormFieldsConfig,
  type LessonDay,
  type LeadStatus,
  type SchoolFeatureFlags,
  type StaffStatus,
  type StaffType,
  type StudentGender,
  type StudentStatus,
} from '@pragya/shared';

export const schools = pgTable(
  'schools',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    subdomain: text('subdomain').notNull(),
    displayNameHi: text('display_name_hi').notNull(),
    displayNameEn: text('display_name_en').notNull(),
    cityHi: text('city_hi').notNull(),
    cityEn: text('city_en').notNull(),
    whatsappNumber: text('whatsapp_number').notNull(),
    // Legacy PIN hash (kept for migration window; new logins use password).
    adminPinHash: text('admin_pin_hash'),
    // Email + password auth (primary). Null = password not set yet
    // (e.g. schools created before this migration — they set it via the
    // forgot-password email link).
    adminPasswordHash: text('admin_password_hash'),
    adminEmail: text('admin_email').notNull(),
    classes: jsonb('classes').$type<string[]>().notNull(),
    visibleFields: jsonb('visible_fields').$type<FormFieldsConfig>().notNull(),
    features: jsonb('features').$type<SchoolFeatureFlags>().notNull(),
    // Brute-force protection: consecutive wrong PIN attempts aur lock expiry.
    failedLoginAttempts: integer('failed_login_attempts').notNull().default(0),
    lockedUntil: timestamp('locked_until', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('schools_subdomain_key').on(table.subdomain),
    uniqueIndex('schools_admin_email_key').on(table.adminEmail),
  ]
);

/**
 * Password reset tokens: sirf SHA-256 hash DB me rehta hai, plaintext token
 * sirf email me jata hai. Single-use, 1 ghante expiry.
 */
export const passwordResets = pgTable(
  'password_resets',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    schoolSubdomain: text('school_subdomain')
      .notNull()
      .references(() => schools.subdomain, { onDelete: 'cascade', onUpdate: 'cascade' }),
    tokenHash: text('token_hash').notNull(),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    usedAt: timestamp('used_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('password_resets_token_hash_key').on(table.tokenHash),
    index('password_resets_school_created_idx').on(table.schoolSubdomain, table.createdAt),
  ]
);

export type PasswordResetRow = typeof passwordResets.$inferSelect;

/**
 * Server-side session registry (JWT `jti` yahan primary key hai).
 *
 * Token khud stateless rehta hai, lekin har request par yahan row check hoti
 * hai — isliye logout sirf usi device ka session band karta hai, aur password
 * change/reset school ke saare sessions revoke kar dete hain. Cookie chori ho
 * jaye to revoke ke baad bhi uska koi use nahi.
 */
export const sessions = pgTable(
  'sessions',
  {
    id: uuid('id').primaryKey(),
    schoolSubdomain: text('school_subdomain')
      .notNull()
      .references(() => schools.subdomain, { onDelete: 'cascade', onUpdate: 'cascade' }),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    revokedAt: timestamp('revoked_at', { withTimezone: true }),
  },
  (table) => [
    index('sessions_school_created_idx').on(table.schoolSubdomain, table.createdAt),
    index('sessions_expires_idx').on(table.expiresAt),
  ]
);

export type SessionRow = typeof sessions.$inferSelect;

export const leads = pgTable(
  'leads',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    referenceNumber: text('reference_number').notNull(),
    schoolSubdomain: text('school_subdomain')
      .notNull()
      .references(() => schools.subdomain, { onDelete: 'cascade', onUpdate: 'cascade' }),
    studentName: text('student_name').notNull(),
    parentName: text('parent_name').notNull().default(''),
    phone: text('phone').notNull(),
    className: text('class_name').notNull(),
    message: text('message').notNull().default(''),
    status: text('status').$type<LeadStatus>().notNull().default('NEW'),
    notes: text('notes').notNull().default(''),
    whatsappNotified: boolean('whatsapp_notified').notNull().default(false),
    whatsappMessageText: text('whatsapp_message_text').notNull().default(''),
    whatsappUrl: text('whatsapp_url').notNull().default(''),
    /** DPDP consent ka waqt; null = purana record (consent record nahi hua). */
    consentAt: timestamp('consent_at', { withTimezone: true }),
    /**
     * Optimistic-locking revision. Sirf admin edits (status/notes) badhate
     * hain; WhatsApp delivery flag isse bahar hai taaki background update se
     * admin ka note save spurious 409 na de.
     */
    version: integer('version').notNull().default(0),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('leads_reference_number_key').on(table.referenceNumber),
    index('leads_school_created_idx').on(table.schoolSubdomain, table.createdAt),
    index('leads_school_status_idx').on(table.schoolSubdomain, table.status),
    check(
      'leads_status_check',
      sql`${table.status} in (${sql.join(
        LEAD_STATUS_ORDER.map((status) => sql.raw(`'${status.replace(/'/g, "''")}'`)),
        sql`, `
      )})`
    ),
  ]
);

/**
 * Enrolled students: admission lead ke baad ka asal school record.
 * `leadId` set-null hai taaki lead delete ho to student record na ude;
 * admission number school ke andar unique hai (DB constraint bhi).
 */
export const students = pgTable(
  'students',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    schoolSubdomain: text('school_subdomain')
      .notNull()
      .references(() => schools.subdomain, { onDelete: 'cascade', onUpdate: 'cascade' }),
    admissionNo: text('admission_no').notNull(),
    leadId: uuid('lead_id').references(() => leads.id, { onDelete: 'set null' }),
    referenceNumber: text('reference_number'),
    studentName: text('student_name').notNull(),
    parentName: text('parent_name').notNull().default(''),
    phone: text('phone').notNull(),
    className: text('class_name').notNull(),
    status: text('status').$type<StudentStatus>().notNull().default('ACTIVE'),
    dateOfBirth: date('date_of_birth', { mode: 'string' }),
    gender: text('gender').$type<StudentGender>(),
    address: text('address').notNull().default(''),
    bloodGroup: text('blood_group'),
    notes: text('notes').notNull().default(''),
    /** Optimistic-locking revision (leads jaisa hi). */
    version: integer('version').notNull().default(0),
    enrolledAt: timestamp('enrolled_at', { withTimezone: true }).defaultNow().notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('students_school_admission_key').on(table.schoolSubdomain, table.admissionNo),
    index('students_school_created_idx').on(table.schoolSubdomain, table.createdAt),
    index('students_school_status_idx').on(table.schoolSubdomain, table.status),
    index('students_lead_idx').on(table.leadId),
    check(
      'students_status_check',
      sql`${table.status} in (${sql.join(
        STUDENT_STATUS_ORDER.map((status) => sql.raw(`'${status.replace(/'/g, "''")}'`)),
        sql`, `
      )})`
    ),
    check(
      'students_gender_check',
      sql`${table.gender} is null or ${table.gender} in ('MALE', 'FEMALE')`
    ),
  ]
);

/**
 * Student results: ek exam/subject ke marks. Percentage aur grade band
 * marks se derived hain (computeGradeBand), isliye store nahi hote.
 * DB check marks range enforce karta hai (0 ≤ obtained ≤ max).
 */
export const studentResults = pgTable(
  'student_results',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    schoolSubdomain: text('school_subdomain')
      .notNull()
      .references(() => schools.subdomain, { onDelete: 'cascade', onUpdate: 'cascade' }),
    studentId: uuid('student_id')
      .notNull()
      .references(() => students.id, { onDelete: 'cascade' }),
    /** Exam entity se link (optional); exam delete par null ho jata hai. */
    examId: uuid('exam_id').references(() => exams.id, { onDelete: 'set null' }),
    subject: text('subject').notNull(),
    examName: text('exam_name').notNull(),
    term: text('term').notNull().default(''),
    marksObtained: integer('marks_obtained').notNull(),
    maxMarks: integer('max_marks').notNull(),
    notes: text('notes').notNull().default(''),
    recordedAt: timestamp('recorded_at', { withTimezone: true }).defaultNow().notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index('student_results_school_student_idx').on(table.schoolSubdomain, table.studentId),
    index('student_results_school_exam_idx').on(table.schoolSubdomain, table.examName),
    check(
      'student_results_marks_check',
      sql`${table.marksObtained} >= 0 and ${table.maxMarks} > 0 and ${table.marksObtained} <= ${table.maxMarks}`
    ),
  ]
);

/**
 * Daily attendance: ek student × ek din = ek record (unique constraint).
 * Re-mark karne par upsert hota hai — register correction aam baat hai.
 */
export const attendanceRecords = pgTable(
  'attendance_records',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    schoolSubdomain: text('school_subdomain')
      .notNull()
      .references(() => schools.subdomain, { onDelete: 'cascade', onUpdate: 'cascade' }),
    studentId: uuid('student_id')
      .notNull()
      .references(() => students.id, { onDelete: 'cascade' }),
    date: date('date', { mode: 'string' }).notNull(),
    status: text('status').$type<AttendanceStatus>().notNull(),
    notes: text('notes').notNull().default(''),
    recordedBy: text('recorded_by').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('attendance_student_date_key').on(
      table.schoolSubdomain,
      table.studentId,
      table.date
    ),
    index('attendance_school_date_idx').on(table.schoolSubdomain, table.date),
    check(
      'attendance_status_check',
      sql`${table.status} in (${sql.join(
        ATTENDANCE_STATUS_ORDER.map((status) => sql.raw(`'${status.replace(/'/g, "''")}'`)),
        sql`, `
      )})`
    ),
  ]
);

/**
 * School announcements: admin likhta hai, parent/student public listing par
 * padhte hain (sirf active wali — published aur expiry ke andar).
 * `pinned` announcements sabse upar aati hain.
 */
export const announcements = pgTable(
  'announcements',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    schoolSubdomain: text('school_subdomain')
      .notNull()
      .references(() => schools.subdomain, { onDelete: 'cascade', onUpdate: 'cascade' }),
    title: text('title').notNull(),
    body: text('body').notNull(),
    audience: text('audience').$type<AnnouncementAudience>().notNull().default('ALL'),
    className: text('class_name'),
    pinned: boolean('pinned').notNull().default(false),
    publishedAt: timestamp('published_at', { withTimezone: true }).defaultNow().notNull(),
    expiresAt: timestamp('expires_at', { withTimezone: true }),
    createdBy: text('created_by').notNull(),
    /** Optimistic-locking revision (students/leads jaisa hi). */
    version: integer('version').notNull().default(0),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index('announcements_school_published_idx').on(table.schoolSubdomain, table.pinned, table.publishedAt),
    check(
      'announcements_audience_check',
      sql`${table.audience} in (${sql.join(
        ANNOUNCEMENT_AUDIENCE_ORDER.map((audience) =>
          sql.raw(`'${audience.replace(/'/g, "''")}'`)
        ),
        sql`, `
      )})`
    ),
  ]
);

/**
 * Staff/teacher records. Staff code school ke andar unique hai;
 * subjectsTaught/classesAssigned string arrays hain (classes school
 * config ki classes se validate hote hain app layer par).
 */
export const staffMembers = pgTable(
  'staff_members',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    schoolSubdomain: text('school_subdomain')
      .notNull()
      .references(() => schools.subdomain, { onDelete: 'cascade', onUpdate: 'cascade' }),
    staffCode: text('staff_code').notNull(),
    fullName: text('full_name').notNull(),
    designation: text('designation').notNull(),
    staffType: text('staff_type').$type<StaffType>().notNull().default('TEACHING'),
    phone: text('phone').notNull(),
    email: text('email'),
    qualification: text('qualification'),
    subjectsTaught: jsonb('subjects_taught').$type<string[]>().notNull(),
    classesAssigned: jsonb('classes_assigned').$type<string[]>().notNull(),
    dateOfBirth: date('date_of_birth', { mode: 'string' }),
    joinedAt: date('joined_at', { mode: 'string' }),
    status: text('status').$type<StaffStatus>().notNull().default('ACTIVE'),
    notes: text('notes').notNull().default(''),
    /** Optimistic-locking revision. */
    version: integer('version').notNull().default(0),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('staff_school_code_key').on(table.schoolSubdomain, table.staffCode),
    index('staff_school_created_idx').on(table.schoolSubdomain, table.createdAt),
    index('staff_school_type_idx').on(table.schoolSubdomain, table.staffType),
    check(
      'staff_type_check',
      sql`${table.staffType} in (${sql.join(
        STAFF_TYPE_ORDER.map((t) => sql.raw(`'${t.replace(/'/g, "''")}'`)),
        sql`, `
      )})`
    ),
    check(
      'staff_status_check',
      sql`${table.status} in (${sql.join(
        STAFF_STATUS_ORDER.map((s) => sql.raw(`'${s.replace(/'/g, "''")}'`)),
        sql`, `
      )})`
    ),
  ]
);

/**
 * Exams & assignments: results in entities se link ho sakte hain.
 * `className` null = saari kakshaon ke liye; exam delete par results
 * ka examId null ho jata hai (examName free-text barkarar rehta hai).
 */
export const exams = pgTable(
  'exams',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    schoolSubdomain: text('school_subdomain')
      .notNull()
      .references(() => schools.subdomain, { onDelete: 'cascade', onUpdate: 'cascade' }),
    title: text('title').notNull(),
    examType: text('exam_type').$type<ExamType>().notNull().default('EXAM'),
    className: text('class_name'),
    term: text('term').notNull().default(''),
    examDate: date('exam_date', { mode: 'string' }),
    maxMarks: integer('max_marks').notNull().default(100),
    notes: text('notes').notNull().default(''),
    /** Optimistic-locking revision. */
    version: integer('version').notNull().default(0),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index('exams_school_created_idx').on(table.schoolSubdomain, table.createdAt),
    index('exams_school_type_idx').on(table.schoolSubdomain, table.examType),
    check(
      'exams_type_check',
      sql`${table.examType} in (${sql.join(
        EXAM_TYPE_ORDER.map((t) => sql.raw(`'${t.replace(/'/g, "''")}'`)),
        sql`, `
      )})`
    ),
    check('exams_max_marks_check', sql`${table.maxMarks} > 0`),
  ]
);

/**
 * Timetable lessons: ek class ka ek period (din × samay × vishay × teacher).
 * Teacher delete par link null ho jata hai (lesson rehta hai).
 * Samay HH:MM text hai — DB check end > start enforce karta hai.
 */
export const lessons = pgTable(
  'lessons',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    schoolSubdomain: text('school_subdomain')
      .notNull()
      .references(() => schools.subdomain, { onDelete: 'cascade', onUpdate: 'cascade' }),
    className: text('class_name').notNull(),
    subject: text('subject').notNull(),
    teacherId: uuid('teacher_id').references(() => staffMembers.id, { onDelete: 'set null' }),
    day: text('day').$type<LessonDay>().notNull(),
    startTime: text('start_time').notNull(),
    endTime: text('end_time').notNull(),
    period: integer('period'),
    room: text('room').notNull().default(''),
    notes: text('notes').notNull().default(''),
    /** Optimistic-locking revision. */
    version: integer('version').notNull().default(0),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index('lessons_school_class_day_idx').on(
      table.schoolSubdomain,
      table.className,
      table.day
    ),
    index('lessons_school_day_idx').on(table.schoolSubdomain, table.day),
    check(
      'lessons_day_check',
      sql`${table.day} in (${sql.join(
        LESSON_DAY_ORDER.map((day) => sql.raw(`'${day.replace(/'/g, "''")}'`)),
        sql`, `
      )})`
    ),
    check('lessons_time_check', sql`${table.endTime} > ${table.startTime}`),
  ]
);

/**
 * Guardians: ek parent kai bachchon ka, ek bachche ke kai parents ho sakte
 * hain (link neeche student_parents me). Phone school ke andar unique hai.
 */
export const parents = pgTable(
  'parents',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    schoolSubdomain: text('school_subdomain')
      .notNull()
      .references(() => schools.subdomain, { onDelete: 'cascade', onUpdate: 'cascade' }),
    fullName: text('full_name').notNull(),
    relation: text('relation').notNull().default(''),
    phone: text('phone').notNull(),
    email: text('email'),
    address: text('address').notNull().default(''),
    notes: text('notes').notNull().default(''),
    /** Optimistic-locking revision. */
    version: integer('version').notNull().default(0),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('parents_school_phone_key').on(table.schoolSubdomain, table.phone),
    index('parents_school_created_idx').on(table.schoolSubdomain, table.createdAt),
  ]
);

/** Student × parent many-to-many link. Composite PK dobara link rokta hai. */
export const studentParents = pgTable(
  'student_parents',
  {
    schoolSubdomain: text('school_subdomain')
      .notNull()
      .references(() => schools.subdomain, { onDelete: 'cascade', onUpdate: 'cascade' }),
    studentId: uuid('student_id')
      .notNull()
      .references(() => students.id, { onDelete: 'cascade' }),
    parentId: uuid('parent_id')
      .notNull()
      .references(() => parents.id, { onDelete: 'cascade' }),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.studentId, table.parentId] }),
    index('student_parents_parent_idx').on(table.parentId),
    index('student_parents_school_idx').on(table.schoolSubdomain, table.studentId),
  ]
);

/**
 * Fee structures: ek kaksha ke liye shulk sir (udaa. "मासिक शुल्क 2026-27").
 * Amount paisa me (integer, > 0). `active=false` matlab sir band (dues me
 * shamil nahi) — delete isliye nahi ki purane bhugtan usse jude hain.
 */
export const feeStructures = pgTable(
  'fee_structures',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    schoolSubdomain: text('school_subdomain')
      .notNull()
      .references(() => schools.subdomain, { onDelete: 'cascade', onUpdate: 'cascade' }),
    title: text('title').notNull(),
    className: text('class_name').notNull(),
    amountPaise: integer('amount_paise').notNull(),
    frequency: text('frequency').$type<FeeFrequency>().notNull().default('MONTHLY'),
    academicYear: text('academic_year').notNull(),
    dueDate: date('due_date', { mode: 'string' }),
    active: boolean('active').notNull().default(true),
    notes: text('notes').notNull().default(''),
    /** Optimistic-locking revision. */
    version: integer('version').notNull().default(0),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('fee_structures_school_class_title_year_key').on(
      table.schoolSubdomain,
      table.className,
      table.title,
      table.academicYear
    ),
    index('fee_structures_school_year_class_idx').on(
      table.schoolSubdomain,
      table.academicYear,
      table.className
    ),
    check('fee_structures_amount_check', sql`${table.amountPaise} > 0`),
    check('fee_structures_year_check', sql`${table.academicYear} ~ '^[0-9]{4}-[0-9]{2}$'`),
    check(
      'fee_structures_frequency_check',
      sql`${table.frequency} in (${sql.join(
        FEE_FREQUENCY_ORDER.map((frequency) => sql.raw(`'${frequency.replace(/'/g, "''")}'`)),
        sql`, `
      )})`
    ),
  ]
);

/**
 * Fee payments: insert-only ledger. Amount signed hai — PAYMENT dhanatmak,
 * REFUND rinaatmak, ADJUSTMENT dono dishaon me (kabhi shunya nahi). Galat
 * entry yahan edit/delete nahi hoti; ulta entry (refund/adjustment) banti hai,
 * taaki paiso ka poora itihaas barkarar rahe. Receipt number school ke andar
 * unique hai aur INSERT ke waqt server banata hai.
 */
export const feePayments = pgTable(
  'fee_payments',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    schoolSubdomain: text('school_subdomain')
      .notNull()
      .references(() => schools.subdomain, { onDelete: 'cascade', onUpdate: 'cascade' }),
    studentId: uuid('student_id')
      .notNull()
      .references(() => students.id, { onDelete: 'cascade' }),
    structureId: uuid('structure_id').references(() => feeStructures.id, { onDelete: 'set null' }),
    amountPaise: integer('amount_paise').notNull(),
    kind: text('kind').$type<FeePaymentKind>().notNull().default('PAYMENT'),
    mode: text('mode').$type<FeePaymentMode>().notNull().default('CASH'),
    paidAt: date('paid_at', { mode: 'string' }).notNull(),
    receiptNo: text('receipt_no').notNull(),
    recordedBy: text('recorded_by').notNull(),
    notes: text('notes').notNull().default(''),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('fee_payments_school_receipt_key').on(table.schoolSubdomain, table.receiptNo),
    index('fee_payments_school_student_idx').on(
      table.schoolSubdomain,
      table.studentId,
      table.paidAt
    ),
    index('fee_payments_school_paid_idx').on(table.schoolSubdomain, table.paidAt),
    check('fee_payments_amount_check', sql`${table.amountPaise} <> 0`),
    check(
      'fee_payments_kind_check',
      sql`${table.kind} in (${sql.join(
        FEE_PAYMENT_KIND_ORDER.map((kind) => sql.raw(`'${kind.replace(/'/g, "''")}'`)),
        sql`, `
      )})`
    ),
    check(
      'fee_payments_mode_check',
      sql`${table.mode} in (${sql.join(
        FEE_PAYMENT_MODE_ORDER.map((mode) => sql.raw(`'${mode.replace(/'/g, "''")}'`)),
        sql`, `
      )})`
    ),
  ]
);

export type SchoolRow = typeof schools.$inferSelect;
export type NewSchoolRow = typeof schools.$inferInsert;
export type LeadRow = typeof leads.$inferSelect;
export type NewLeadRow = typeof leads.$inferInsert;
export type StudentRow = typeof students.$inferSelect;
export type NewStudentRow = typeof students.$inferInsert;
export type StudentResultRow = typeof studentResults.$inferSelect;
export type NewStudentResultRow = typeof studentResults.$inferInsert;
export type AttendanceRow = typeof attendanceRecords.$inferSelect;
export type NewAttendanceRow = typeof attendanceRecords.$inferInsert;
export type AnnouncementRow = typeof announcements.$inferSelect;
export type NewAnnouncementRow = typeof announcements.$inferInsert;
export type StaffRow = typeof staffMembers.$inferSelect;
export type NewStaffRow = typeof staffMembers.$inferInsert;
export type ExamRow = typeof exams.$inferSelect;
export type NewExamRow = typeof exams.$inferInsert;
export type LessonRow = typeof lessons.$inferSelect;
export type NewLessonRow = typeof lessons.$inferInsert;
export type ParentRow = typeof parents.$inferSelect;
export type NewParentRow = typeof parents.$inferInsert;
export type StudentParentRow = typeof studentParents.$inferSelect;
export type FeeStructureRow = typeof feeStructures.$inferSelect;
export type NewFeeStructureRow = typeof feeStructures.$inferInsert;
export type FeePaymentRow = typeof feePayments.$inferSelect;
export type NewFeePaymentRow = typeof feePayments.$inferInsert;

/**
 * Audit trail: kaun sa lead ya setting kab badla. School-scoped, sirf admin
 * session se padha ja sakta hai.
 */
export const auditLogs = pgTable(
  'audit_logs',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    schoolSubdomain: text('school_subdomain')
      .notNull()
      .references(() => schools.subdomain, { onDelete: 'cascade', onUpdate: 'cascade' }),
    actor: text('actor').notNull(),
    action: text('action').notNull(),
    entityType: text('entity_type').notNull(),
    entityId: text('entity_id').notNull(),
    details: jsonb('details').$type<Record<string, unknown>>().notNull().default({}),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index('audit_logs_school_created_idx').on(table.schoolSubdomain, table.createdAt)]
);

export type AuditLogRow = typeof auditLogs.$inferSelect;
