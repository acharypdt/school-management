import { z } from 'zod';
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
  isValidPhone,
  isValidSubdomain,
} from './tenant-rules';

export const subdomainSchema = z
  .string()
  .trim()
  .min(2, 'कृपया कम से कम 2 अक्षरों का सबडोमेन दर्ज करें।')
  .max(32)
  .refine((value) => isValidSubdomain(value), {
    message: 'कृपया मान्य सबडोमेन दर्ज करें (केवल a-z, 0-9 और -)।',
  });

export const phoneSchema = z.string().refine((value) => isValidPhone(value), {
  message: 'कृपया 10 अंकों का मान्य फ़ोन नंबर दर्ज करें।',
});

export const emailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .max(254)
  .refine((value) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value), {
    message: 'कृपया मान्य ईमेल दर्ज करें।',
  });

const passwordField = (label: string) =>
  z
    .string()
    .min(8, `${label} कम से कम 8 अक्षरों का होना चाहिए।`)
    .max(128, `${label} 128 अक्षरों से ज़्यादा नहीं हो सकता।`)
    .refine((value) => /[A-Za-z]/.test(value) && /\d/.test(value), {
      message: `${label} में कम से कम एक अक्षर (A-Z) और एक अंक (0-9) होना चाहिए।`,
    });

export const loginSchema = z.object({
  email: emailSchema,
  password: z.string().min(1, 'कृपया पासवर्ड दर्ज करें।').max(128),
});

// Legacy PIN login (ab band): schema rakha hai taaki purane clients ko
// clear 410/400 mile, asal verify email+password se hota hai.
export const loginPinSchema = z.object({
  subdomain: subdomainSchema,
  pin: z.string().trim().min(4).max(32),
});

export const forgotPasswordSchema = z.object({
  email: emailSchema,
});

export const resetPasswordSchema = z
  .object({
    token: z.string().trim().min(20).max(200),
    newPassword: passwordField('नया पासवर्ड'),
  })
  .strict();

export const changePasswordSchema = z
  .object({
    currentPassword: z.string().min(1).max(128),
    newPassword: passwordField('नया पासवर्ड'),
  })
  .refine((value) => value.currentPassword !== value.newPassword, {
    message: 'नया पासवर्ड वर्तमान पासवर्ड से अलग होना चाहिए।',
    path: ['newPassword'],
  });

export const createLeadSchema = z.object({
  schoolSubdomain: subdomainSchema,
  studentName: z.string().trim().min(2, 'कृपया छात्र का पूरा नाम दर्ज करें।').max(120),
  parentName: z.string().trim().max(120).optional().default(''),
  phone: phoneSchema,
  className: z.string().trim().min(1, 'कृपया मान्य कक्षा चुनें।').max(120),
  message: z.string().trim().max(1000).optional().default(''),
  /** DPDP: abhibhavak ki explicit consent ke bina lead nahi banti. */
  consent: z.literal(true, { message: 'कृपया डेटा उपयोग की सहमति दें।' }),
});

export const updateLeadSchema = z
  .object({
    status: z.enum(LEAD_STATUS_ORDER).optional(),
    notes: z.string().max(4000).optional(),
    /**
     * Client ne jis revision par edit shuru kiya. Provided hone par stale write
     * 409 (`LEAD_CONFLICT`) deta hai; optional hai taaki purane clients chalein.
     */
    expectedVersion: z.number().int().min(0).optional(),
  })
  .refine((value) => value.status !== undefined || value.notes !== undefined, {
    message: 'कम से एक फ़ील्ड (status या notes) आवश्यक है।',
  });

/**
 * Sirf format + asli calendar date check (future allowed) — exam schedule aur
 * shulk ki due-date aage ki hoti hai, isliye `isoDateSchema` (no-future) yahan nahi chalega.
 */
export const calendarDateSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, { message: 'तिथि YYYY-MM-DD प्रारूप में दर्ज करें।' })
  .refine((value) => {
    const date = new Date(`${value}T00:00:00.000Z`);
    return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
  }, { message: 'कृपया मान्य तिथि दर्ज करें।' });

/** YYYY-MM-DD format + asli calendar date, aur future date nahi (aaj tak hi valid). */
export const isoDateSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, { message: 'तिथि YYYY-MM-DD प्रारूप में दर्ज करें।' })
  .refine((value) => {
    const date = new Date(`${value}T00:00:00.000Z`);
    if (Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== value) return false;
    return value <= new Date().toISOString().slice(0, 10);
  }, { message: 'कृपया मान्य तिथि दर्ज करें (भविष्य की तिथि नहीं चलती)।' });

const dateOfBirthSchema = isoDateSchema;

export const createStudentSchema = z.object({
  /** Diya ho to wahi admission number use hoga; warna server unique banayega. */
  admissionNo: z.string().trim().min(3, 'एडमिशन नंबर कम से कम 3 अक्षरों का हो।').max(40).optional(),
  studentName: z.string().trim().min(2, 'कृपया छात्र का पूरा नाम दर्ज करें।').max(120),
  parentName: z.string().trim().max(120).optional().default(''),
  phone: phoneSchema,
  className: z.string().trim().min(1, 'कृपया मान्य कक्षा चुनें।').max(120),
  status: z.enum(STUDENT_STATUS_ORDER).optional().default('ACTIVE'),
  dateOfBirth: dateOfBirthSchema.optional().nullable(),
  gender: z.enum(['MALE', 'FEMALE']).optional().nullable(),
  address: z.string().trim().max(500).optional().default(''),
  bloodGroup: z.string().trim().min(1).max(10).optional().nullable(),
  notes: z.string().max(4000).optional().default(''),
});

export const updateStudentSchema = z
  .object({
    studentName: z.string().trim().min(2, 'कृपया छात्र का पूरा नाम दर्ज करें।').max(120).optional(),
    parentName: z.string().trim().max(120).optional(),
    phone: phoneSchema.optional(),
    className: z.string().trim().min(1, 'कृपया मान्य कक्षा चुनें।').max(120).optional(),
    status: z.enum(STUDENT_STATUS_ORDER).optional(),
    dateOfBirth: dateOfBirthSchema.optional().nullable(),
    gender: z.enum(['MALE', 'FEMALE']).optional().nullable(),
    address: z.string().trim().max(500).optional(),
    bloodGroup: z.string().trim().min(1).max(10).optional().nullable(),
    notes: z.string().max(4000).optional(),
    expectedVersion: z.number().int().min(0).optional(),
  })
  .refine(
    (value) =>
      value.studentName !== undefined ||
      value.parentName !== undefined ||
      value.phone !== undefined ||
      value.className !== undefined ||
      value.status !== undefined ||
      value.dateOfBirth !== undefined ||
      value.gender !== undefined ||
      value.address !== undefined ||
      value.bloodGroup !== undefined ||
      value.notes !== undefined,
    { message: 'कम से एक फ़ील्ड बदलना आवश्यक है।' }
  );

export const studentQuerySchema = z.object({
  className: z.string().trim().max(120).optional(),
  status: z.union([z.enum(STUDENT_STATUS_ORDER), z.literal('ALL')]).optional(),
  searchQuery: z.string().trim().max(200).optional(),
});

export const createResultSchema = z
  .object({
    subject: z.string().trim().min(1, 'कृपया विषय दर्ज करें।').max(80),
    /** Exam entity chuni ho to naam wahan se aata hai; free-text bhi chalega. */
    examName: z.string().trim().max(120).optional().default(''),
    examId: z.string().trim().min(1).max(64).optional().nullable(),
    term: z.string().trim().max(60).optional().default(''),
    marksObtained: z.number().int().min(0, 'प्राप्त अंक ऋणात्मक नहीं हो सकते।'),
    maxMarks: z.number().int().min(1, 'पूर्णांक कम से कम 1 होना चाहिए।').max(10000),
    notes: z.string().max(2000).optional().default(''),
  })
  .refine((value) => value.marksObtained <= value.maxMarks, {
    message: 'प्राप्त अंक पूर्णांक से ज़्यादा नहीं हो सकते।',
    path: ['marksObtained'],
  })
  .refine((value) => Boolean(value.examId || value.examName), {
    message: 'परीक्षा चुनें या परीक्षा का नाम लिखें।',
    path: ['examName'],
  });

export const updateResultSchema = z
  .object({
    subject: z.string().trim().min(1, 'कृपया विषय दर्ज करें।').max(80).optional(),
    examName: z.string().trim().min(1, 'कृपया परीक्षा का नाम दर्ज करें।').max(120).optional(),
    examId: z.string().trim().min(1).max(64).optional().nullable(),
    term: z.string().trim().max(60).optional(),
    marksObtained: z.number().int().min(0, 'प्राप्त अंक ऋणात्मक नहीं हो सकते।').optional(),
    maxMarks: z.number().int().min(1, 'पूर्णांक कम से कम 1 होना चाहिए।').max(10000).optional(),
    notes: z.string().max(2000).optional(),
  })
  .refine(
    (value) =>
      value.subject !== undefined ||
      value.examName !== undefined ||
      value.examId !== undefined ||
      value.term !== undefined ||
      value.marksObtained !== undefined ||
      value.maxMarks !== undefined ||
      value.notes !== undefined,
    { message: 'कम से एक फ़ील्ड बदलना आवश्यक है।' }
  );

export const publicResultLookupSchema = z.object({
  schoolSubdomain: subdomainSchema,
  admissionNo: z.string().trim().min(3).max(40),
  phone: phoneSchema,
});

export const createAttendanceSchema = z.object({
  date: isoDateSchema,
  status: z.enum(ATTENDANCE_STATUS_ORDER),
  notes: z.string().max(1000).optional().default(''),
});

/** Poori class ka register ek saath — har entry ek student ki us din ki sthiti. */
export const bulkAttendanceSchema = z.object({
  date: isoDateSchema,
  entries: z
    .array(
      z.object({
        studentId: z.string().trim().min(1).max(64),
        status: z.enum(ATTENDANCE_STATUS_ORDER),
        notes: z.string().max(1000).optional().default(''),
      })
    )
    .min(1, 'कम से कम एक छात्र की उपस्थिति दर्ज करें।')
    .max(500, 'एक बार में अधिकतम 500 छात्रों की उपस्थिति दर्ज हो सकती है।'),
});

export const updateAttendanceSchema = z
  .object({
    status: z.enum(ATTENDANCE_STATUS_ORDER).optional(),
    notes: z.string().max(1000).optional(),
  })
  .refine((value) => value.status !== undefined || value.notes !== undefined, {
    message: 'कम से एक फ़ील्ड बदलना आवश्यक है।',
  });

export const attendanceQuerySchema = z
  .object({
    from: isoDateSchema.optional(),
    to: isoDateSchema.optional(),
    status: z.union([z.enum(ATTENDANCE_STATUS_ORDER), z.literal('ALL')]).optional(),
  })
  .refine((value) => value.from === undefined || value.to === undefined || value.from <= value.to, {
    message: 'शुरुआती तिथि आखिरी तिथि से बाद में नहीं हो सकती।',
  });

const isoDateTimeSchema = z
  .string()
  .trim()
  .min(10)
  .max(40)
  .refine((value) => !Number.isNaN(Date.parse(value)), {
    message: 'कृपया मान्य तिथि-समय दर्ज करें।',
  });

export const createAnnouncementSchema = z.object({
  title: z.string().trim().min(1, 'कृपया शीर्षक दर्ज करें।').max(200),
  body: z.string().trim().min(1, 'कृपया सूचना का विवरण लिखें।').max(5000),
  audience: z.enum(ANNOUNCEMENT_AUDIENCE_ORDER).optional().default('ALL'),
  className: z.string().trim().min(1).max(120).optional().nullable(),
  pinned: z.boolean().optional().default(false),
  expiresAt: isoDateTimeSchema.optional().nullable(),
});

export const updateAnnouncementSchema = z
  .object({
    title: z.string().trim().min(1, 'कृपया शीर्षक दर्ज करें।').max(200).optional(),
    body: z.string().trim().min(1, 'कृपया सूचना का विवरण लिखें।').max(5000).optional(),
    audience: z.enum(ANNOUNCEMENT_AUDIENCE_ORDER).optional(),
    className: z.string().trim().min(1).max(120).optional().nullable(),
    pinned: z.boolean().optional(),
    expiresAt: isoDateTimeSchema.optional().nullable(),
    expectedVersion: z.number().int().min(0).optional(),
  })
  .refine(
    (value) =>
      value.title !== undefined ||
      value.body !== undefined ||
      value.audience !== undefined ||
      value.className !== undefined ||
      value.pinned !== undefined ||
      value.expiresAt !== undefined,
    { message: 'कम से एक फ़ील्ड बदलना आवश्यक है।' }
  );

export const announcementQuerySchema = z.object({
  audience: z.union([z.enum(ANNOUNCEMENT_AUDIENCE_ORDER), z.literal('ALL')]).optional(),
  className: z.string().trim().max(120).optional(),
  searchQuery: z.string().trim().max(200).optional(),
});

const stringListSchema = z.array(z.string().trim().min(1).max(120)).max(80);

export const createStaffSchema = z.object({
  /** Diya ho to wahi code use hoga; warna server unique banayega. */
  staffCode: z.string().trim().min(3, 'स्टाफ कोड कम से कम 3 अक्षरों का हो।').max(40).optional(),
  fullName: z.string().trim().min(2, 'कृपया पूरा नाम दर्ज करें।').max(120),
  designation: z.string().trim().min(1, 'कृपया पद (designation) दर्ज करें।').max(120),
  staffType: z.enum(STAFF_TYPE_ORDER).optional().default('TEACHING'),
  phone: phoneSchema,
  email: emailSchema.optional().nullable(),
  qualification: z.string().trim().max(200).optional().nullable(),
  subjectsTaught: stringListSchema.optional().default([]),
  classesAssigned: stringListSchema.optional().default([]),
  dateOfBirth: isoDateSchema.optional().nullable(),
  joinedAt: isoDateSchema.optional().nullable(),
  status: z.enum(STAFF_STATUS_ORDER).optional().default('ACTIVE'),
  notes: z.string().max(4000).optional().default(''),
});

export const updateStaffSchema = z
  .object({
    fullName: z.string().trim().min(2, 'कृपया पूरा नाम दर्ज करें।').max(120).optional(),
    designation: z.string().trim().min(1, 'कृपया पद (designation) दर्ज करें।').max(120).optional(),
    staffType: z.enum(STAFF_TYPE_ORDER).optional(),
    phone: phoneSchema.optional(),
    email: emailSchema.optional().nullable(),
    qualification: z.string().trim().max(200).optional().nullable(),
    subjectsTaught: stringListSchema.optional(),
    classesAssigned: stringListSchema.optional(),
    dateOfBirth: isoDateSchema.optional().nullable(),
    joinedAt: isoDateSchema.optional().nullable(),
    status: z.enum(STAFF_STATUS_ORDER).optional(),
    notes: z.string().max(4000).optional(),
    expectedVersion: z.number().int().min(0).optional(),
  })
  .refine(
    (value) =>
      value.fullName !== undefined ||
      value.designation !== undefined ||
      value.staffType !== undefined ||
      value.phone !== undefined ||
      value.email !== undefined ||
      value.qualification !== undefined ||
      value.subjectsTaught !== undefined ||
      value.classesAssigned !== undefined ||
      value.dateOfBirth !== undefined ||
      value.joinedAt !== undefined ||
      value.status !== undefined ||
      value.notes !== undefined,
    { message: 'कम से एक फ़ील्ड बदलना आवश्यक है।' }
  );

export const staffQuerySchema = z.object({
  staffType: z.union([z.enum(STAFF_TYPE_ORDER), z.literal('ALL')]).optional(),
  status: z.union([z.enum(STAFF_STATUS_ORDER), z.literal('ALL')]).optional(),
  searchQuery: z.string().trim().max(200).optional(),
});

export const createExamSchema = z.object({
  title: z.string().trim().min(1, 'कृपया परीक्षा का शीर्षक दर्ज करें।').max(200),
  examType: z.enum(EXAM_TYPE_ORDER).optional().default('EXAM'),
  className: z.string().trim().min(1).max(120).optional().nullable(),
  term: z.string().trim().max(60).optional().default(''),
  examDate: calendarDateSchema.optional().nullable(),
  maxMarks: z.number().int().min(1, 'पूर्णांक कम से कम 1 होना चाहिए।').max(10000).optional().default(100),
  notes: z.string().max(2000).optional().default(''),
});

export const updateExamSchema = z
  .object({
    title: z.string().trim().min(1, 'कृपया परीक्षा का शीर्षक दर्ज करें।').max(200).optional(),
    examType: z.enum(EXAM_TYPE_ORDER).optional(),
    className: z.string().trim().min(1).max(120).optional().nullable(),
    term: z.string().trim().max(60).optional(),
    examDate: calendarDateSchema.optional().nullable(),
    maxMarks: z.number().int().min(1, 'पूर्णांक कम से कम 1 होना चाहिए।').max(10000).optional(),
    notes: z.string().max(2000).optional(),
    expectedVersion: z.number().int().min(0).optional(),
  })
  .refine(
    (value) =>
      value.title !== undefined ||
      value.examType !== undefined ||
      value.className !== undefined ||
      value.term !== undefined ||
      value.examDate !== undefined ||
      value.maxMarks !== undefined ||
      value.notes !== undefined,
    { message: 'कम से एक फ़ील्ड बदलना आवश्यक है।' }
  );

export const examQuerySchema = z.object({
  examType: z.union([z.enum(EXAM_TYPE_ORDER), z.literal('ALL')]).optional(),
  className: z.string().trim().max(120).optional(),
  searchQuery: z.string().trim().max(200).optional(),
});

const lessonTimeSchema = z
  .string()
  .regex(/^([01]\d|2[0-3]):[0-5]\d$/, { message: 'समय HH:MM प्रारूप में दर्ज करें (उदा. 09:30)।' });

export const createLessonSchema = z
  .object({
    className: z.string().trim().min(1, 'कृपया कक्षा चुनें।').max(120),
    subject: z.string().trim().min(1, 'कृपया विषय दर्ज करें।').max(120),
    teacherId: z.string().trim().min(1).max(64).optional().nullable(),
    day: z.enum(LESSON_DAY_ORDER),
    startTime: lessonTimeSchema,
    endTime: lessonTimeSchema,
    period: z.number().int().min(1).max(20).optional().nullable(),
    room: z.string().trim().max(60).optional().default(''),
    notes: z.string().max(2000).optional().default(''),
  })
  .refine((value) => value.endTime > value.startTime, {
    message: 'समाप्ति समय शुरुआत के बाद होना चाहिए।',
    path: ['endTime'],
  });

export const updateLessonSchema = z
  .object({
    className: z.string().trim().min(1, 'कृपया कक्षा चुनें।').max(120).optional(),
    subject: z.string().trim().min(1, 'कृपया विषय दर्ज करें।').max(120).optional(),
    teacherId: z.string().trim().min(1).max(64).optional().nullable(),
    day: z.enum(LESSON_DAY_ORDER).optional(),
    startTime: lessonTimeSchema.optional(),
    endTime: lessonTimeSchema.optional(),
    period: z.number().int().min(1).max(20).optional().nullable(),
    room: z.string().trim().max(60).optional(),
    notes: z.string().max(2000).optional(),
    expectedVersion: z.number().int().min(0).optional(),
  })
  .refine(
    (value) =>
      value.className !== undefined ||
      value.subject !== undefined ||
      value.teacherId !== undefined ||
      value.day !== undefined ||
      value.startTime !== undefined ||
      value.endTime !== undefined ||
      value.period !== undefined ||
      value.room !== undefined ||
      value.notes !== undefined,
    { message: 'कम से एक फ़ील्ड बदलना आवश्यक है।' }
  );

export const lessonQuerySchema = z.object({
  className: z.string().trim().max(120).optional(),
  day: z.union([z.enum(LESSON_DAY_ORDER), z.literal('ALL')]).optional(),
  searchQuery: z.string().trim().max(200).optional(),
});

export const createParentSchema = z.object({
  fullName: z.string().trim().min(2, 'कृपया अभिभावक का पूरा नाम दर्ज करें।').max(120),
  relation: z.string().trim().max(40).optional().default(''),
  phone: phoneSchema,
  email: emailSchema.optional().nullable(),
  address: z.string().trim().max(500).optional().default(''),
  notes: z.string().max(4000).optional().default(''),
});

export const updateParentSchema = z
  .object({
    fullName: z.string().trim().min(2, 'कृपया अभिभावक का पूरा नाम दर्ज करें।').max(120).optional(),
    relation: z.string().trim().max(40).optional(),
    phone: phoneSchema.optional(),
    email: emailSchema.optional().nullable(),
    address: z.string().trim().max(500).optional(),
    notes: z.string().max(4000).optional(),
    expectedVersion: z.number().int().min(0).optional(),
  })
  .refine(
    (value) =>
      value.fullName !== undefined ||
      value.relation !== undefined ||
      value.phone !== undefined ||
      value.email !== undefined ||
      value.address !== undefined ||
      value.notes !== undefined,
    { message: 'कम से एक फ़ील्ड बदलना आवश्यक है।' }
  );

export const parentQuerySchema = z.object({
  searchQuery: z.string().trim().max(200).optional(),
});

export const linkParentSchema = z.object({
  parentId: z.string().trim().min(1).max(64),
});

/** "2026-27" — dusra hissa pehle saal + 1 ka 2-ankiya roop hona chahiye. */
export const academicYearSchema = z
  .string()
  .trim()
  .regex(/^\d{4}-\d{2}$/, { message: 'शैक्षणिक वर्ष YYYY-YY प्रारूप में दर्ज करें (उदा. 2026-27)।' })
  .refine((value) => Number(value.slice(5, 7)) === (Number(value.slice(0, 4)) + 1) % 100, {
    message: 'शैक्षणिक वर्ष अमान्य है (उदा. 2026-27)।',
  });

export const createFeeStructureSchema = z.object({
  title: z.string().trim().min(1, 'कृपया शुल्क का नाम दर्ज करें।').max(200),
  className: z.string().trim().min(1, 'कृपया मान्य कक्षा चुनें।').max(120),
  /** Paisa me, hamesha dhanatmak (₹1 = 100). */
  amountPaise: z
    .number()
    .int('शुल्क की राशि पूर्ण संख्या में दर्ज करें।')
    .min(1, 'शुल्क की राशि कम से कम 1 पैसा होनी चाहिए।')
    .max(1_000_000_000, 'शुल्क की राशि बहुत अधिक है।'),
  frequency: z.enum(FEE_FREQUENCY_ORDER).optional().default('MONTHLY'),
  academicYear: academicYearSchema,
  dueDate: calendarDateSchema.optional().nullable(),
  active: z.boolean().optional().default(true),
  notes: z.string().max(2000).optional().default(''),
});

export const updateFeeStructureSchema = z
  .object({
    title: z.string().trim().min(1, 'कृपया शुल्क का नाम दर्ज करें।').max(200).optional(),
    className: z.string().trim().min(1, 'कृपया मान्य कक्षा चुनें।').max(120).optional(),
    amountPaise: z
      .number()
      .int('शुल्क की राशि पूर्ण संख्या में दर्ज करें।')
      .min(1, 'शुल्क की राशि कम से कम 1 पैसा होनी चाहिए।')
      .max(1_000_000_000, 'शुल्क की राशि बहुत अधिक है।')
      .optional(),
    frequency: z.enum(FEE_FREQUENCY_ORDER).optional(),
    academicYear: academicYearSchema.optional(),
    dueDate: calendarDateSchema.optional().nullable(),
    active: z.boolean().optional(),
    notes: z.string().max(2000).optional(),
    expectedVersion: z.number().int().min(0).optional(),
  })
  .refine(
    (value) =>
      value.title !== undefined ||
      value.className !== undefined ||
      value.amountPaise !== undefined ||
      value.frequency !== undefined ||
      value.academicYear !== undefined ||
      value.dueDate !== undefined ||
      value.active !== undefined ||
      value.notes !== undefined,
    { message: 'कम से एक फ़ील्ड बदलना आवश्यक है।' }
  );

export const feeStructureQuerySchema = z.object({
  className: z.string().trim().max(120).optional(),
  academicYear: academicYearSchema.optional(),
  active: z.union([z.enum(['true', 'false']), z.literal('ALL')]).optional(),
  searchQuery: z.string().trim().max(200).optional(),
});

/**
 * Bhugtan entry. Amount signed hai ledger me: PAYMENT dhanatmak, REFUND
 * rinaatmak (UI positive daalkar kind se sign tay karti hai), ADJUSTMENT
 * kisi bhi disha me. Shunya amount kabhi valid nahi.
 */
export const createFeePaymentSchema = z
  .object({
    structureId: z.string().trim().min(1).max(64).optional().nullable(),
    amountPaise: z
      .number()
      .int('राशि पूर्ण संख्या में दर्ज करें (पैसा)।')
      .max(1_000_000_000, 'राशि बहुत अधिक है।')
      .min(-1_000_000_000, 'राशि बहुत अधिक है।'),
    kind: z.enum(FEE_PAYMENT_KIND_ORDER).optional().default('PAYMENT'),
    mode: z.enum(FEE_PAYMENT_MODE_ORDER).optional().default('CASH'),
    paidAt: isoDateSchema,
    notes: z.string().max(1000).optional().default(''),
  })
  .refine((value) => value.amountPaise !== 0, {
    message: 'राशि शून्य नहीं हो सकती।',
    path: ['amountPaise'],
  })
  .refine((value) => value.kind !== 'PAYMENT' || value.amountPaise > 0, {
    message: 'भुगतान की राशि धनात्मक होनी चाहिए।',
    path: ['amountPaise'],
  })
  .refine((value) => value.kind !== 'REFUND' || value.amountPaise < 0, {
    message: 'वापसी की राशि ऋणात्मक होनी चाहिए (वापस दी गई रकम)।',
    path: ['amountPaise'],
  });

export const feeDuesQuerySchema = z.object({
  className: z.string().trim().max(120).optional(),
  academicYear: academicYearSchema.optional(),
  asOf: calendarDateSchema.optional(),
});

export const referenceLookupSchema = z.object({
  schoolSubdomain: subdomainSchema,
  referenceNumber: z.string().trim().min(6).max(40),
  phone: phoneSchema,
});

export const visibleFieldsSchema = z.object({
  studentName: z.boolean().optional(),
  parentName: z.boolean().optional(),
  phone: z.boolean().optional(),
  className: z.boolean().optional(),
  message: z.boolean().optional(),
});

export const featuresSchema = z.object({
  admissionInquiry: z.boolean().optional(),
  whatsappNotification: z.boolean().optional(),
  referenceStatusLookup: z.boolean().optional(),
});

export const registerSchoolSchema = z.object({
  subdomain: subdomainSchema,
  displayNameHi: z.string().trim().min(2).max(160),
  displayNameEn: z.string().trim().max(160).optional().default(''),
  cityHi: z.string().trim().max(120).optional().default(''),
  cityEn: z.string().trim().max(120).optional().default(''),
  whatsappNumber: phoneSchema,
  // Email + password is the primary identity now. PIN field removed.
  adminEmail: emailSchema,
  adminPassword: passwordField('पासवर्ड'),
  classes: z.array(z.string().trim().min(1).max(120)).min(1).max(80),
  visibleFields: visibleFieldsSchema.optional().default({}),
  features: featuresSchema.optional().default({}),
});

export const updateSchoolSchema = z.object({
  displayNameHi: z.string().trim().min(2).max(160),
  displayNameEn: z.string().trim().max(160),
  cityHi: z.string().trim().max(120),
  cityEn: z.string().trim().max(120).optional(),
  whatsappNumber: phoneSchema,
  classes: z.array(z.string().trim().min(1).max(120)).min(1).max(80),
  visibleFields: z.object({
    studentName: z.literal(true),
    parentName: z.boolean(),
    phone: z.literal(true),
    className: z.literal(true),
    message: z.boolean(),
  }),
  features: z.object({
    admissionInquiry: z.boolean(),
    whatsappNotification: z.boolean(),
    referenceStatusLookup: z.boolean(),
  }),
});

export const signupSchema = registerSchoolSchema.extend({
  inviteCode: z.string().trim().max(120).optional().default(''),
});

export const changePinSchema = z
  .object({
    currentPin: z.string().trim().min(4, 'कृपया वर्तमान पिन दर्ज करें।').max(64),
    newPin: z
      .string()
      .trim()
      .min(6, 'नया पिन कम से कम 6 अक्षरों का होना चाहिए।')
      .max(64, 'पिन 64 अक्षरों से ज़्यादा नहीं हो सकता।'),
  })
  .refine((value) => value.currentPin !== value.newPin, {
    message: 'नया पिन वर्तमान पिन से अलग होना चाहिए।',
    path: ['newPin'],
  });

export const leadQuerySchema = z.object({
  className: z.string().trim().max(120).optional(),
  status: z.enum(['NEW', 'CONTACTED', 'VISITED', 'ADMITTED', 'LOST', 'ALL']).optional(),
  dateRange: z
    .string()
    .trim()
    .max(10)
    .refine((value) => value === 'ALL' || value === 'TODAY' || value === 'THIS_WEEK' || /^\d{4}-\d{2}-\d{2}$/.test(value), {
      message: 'अमान्य तारीख फ़िल्टर।',
    })
    .optional(),
  searchQuery: z.string().trim().max(120).optional(),
  // Pagination passthrough (web "load more" ke liye). Server clamp karta hai.
  limit: z.coerce.number().int().min(1).max(500).optional(),
  offset: z.coerce.number().int().min(0).optional(),
});

export type LoginInput = z.infer<typeof loginSchema>;
export type ForgotPasswordInput = z.infer<typeof forgotPasswordSchema>;
export type ResetPasswordInput = z.infer<typeof resetPasswordSchema>;
export type ChangePasswordInput = z.infer<typeof changePasswordSchema>;
export type CreateLeadApiInput = z.infer<typeof createLeadSchema>;
export type UpdateLeadApiInput = z.infer<typeof updateLeadSchema>;
export type ReferenceLookupInput = z.infer<typeof referenceLookupSchema>;
export type RegisterSchoolApiInput = z.infer<typeof registerSchoolSchema>;
export type SignupApiInput = z.infer<typeof signupSchema>;
export type ChangePinApiInput = z.infer<typeof changePinSchema>;
export type UpdateSchoolApiInput = z.infer<typeof updateSchoolSchema>;
export type LeadQueryInput = z.infer<typeof leadQuerySchema>;
export type CreateStudentApiInput = z.infer<typeof createStudentSchema>;
export type UpdateStudentApiInput = z.infer<typeof updateStudentSchema>;
export type StudentQueryInput = z.infer<typeof studentQuerySchema>;
export type CreateResultApiInput = z.infer<typeof createResultSchema>;
export type UpdateResultApiInput = z.infer<typeof updateResultSchema>;
export type PublicResultLookupInput = z.infer<typeof publicResultLookupSchema>;
export type CreateAttendanceApiInput = z.infer<typeof createAttendanceSchema>;
export type BulkAttendanceApiInput = z.infer<typeof bulkAttendanceSchema>;
export type UpdateAttendanceApiInput = z.infer<typeof updateAttendanceSchema>;
export type AttendanceQueryInput = z.infer<typeof attendanceQuerySchema>;
export type CreateAnnouncementApiInput = z.infer<typeof createAnnouncementSchema>;
export type UpdateAnnouncementApiInput = z.infer<typeof updateAnnouncementSchema>;
export type AnnouncementQueryInput = z.infer<typeof announcementQuerySchema>;
export type CreateStaffApiInput = z.infer<typeof createStaffSchema>;
export type UpdateStaffApiInput = z.infer<typeof updateStaffSchema>;
export type StaffQueryInput = z.infer<typeof staffQuerySchema>;
export type CreateExamApiInput = z.infer<typeof createExamSchema>;
export type UpdateExamApiInput = z.infer<typeof updateExamSchema>;
export type ExamQueryInput = z.infer<typeof examQuerySchema>;
export type CreateLessonApiInput = z.infer<typeof createLessonSchema>;
export type UpdateLessonApiInput = z.infer<typeof updateLessonSchema>;
export type LessonQueryInput = z.infer<typeof lessonQuerySchema>;
export type CreateParentApiInput = z.infer<typeof createParentSchema>;
export type UpdateParentApiInput = z.infer<typeof updateParentSchema>;
export type ParentQueryInput = z.infer<typeof parentQuerySchema>;
export type LinkParentApiInput = z.infer<typeof linkParentSchema>;
export type CreateFeeStructureApiInput = z.infer<typeof createFeeStructureSchema>;
export type UpdateFeeStructureApiInput = z.infer<typeof updateFeeStructureSchema>;
export type FeeStructureQueryInput = z.infer<typeof feeStructureQuerySchema>;
export type CreateFeePaymentApiInput = z.infer<typeof createFeePaymentSchema>;
export type FeeDuesQueryInput = z.infer<typeof feeDuesQuerySchema>;
