// Shared types, plan definitions and empty (no-demo-data) fallback stores.
// Real data is read/written through getDB()/getDBFromEnv() in this file:
// Postgres (Neon) when DATABASE_URL is bound, legacy D1 otherwise.
import { createPgDatabase } from './lib/pg-d1';

export type UserRole = 'Director' | 'Principal' | 'Staff';
export type PlatformRole = 'SuperAdmin' | UserRole;

export interface SchoolProfile {
  id: string;
  schoolName: string;
  affiliationNumber: string;
  boardName: string;
  schoolCode: string;
  email: string;
  phone: string;
  alternatePhone: string;
  address: string;
  city: string;
  state: string;
  pincode: string;
  academicSession: string;
  directorName: string;
  principalName: string;
  logoUrl?: string;
  updatedAt: string;
}

export interface SystemUser {
  id: string;
  username: string;
  passwordHash?: string;
  fullName: string;
  email: string;
  phone: string;
  role: UserRole;
  designation: string;
  department: string;
  qualification: string;
  salary: number;
  status: 'Active' | 'Inactive';
  schoolId: string;
  lastLogin?: string;
  createdAt: string;
}

export interface PlatformAdmin {
  id: string;
  email: string;
  passwordHash: string;
  fullName: string;
  phone: string;
  status: 'Active' | 'Inactive';
  createdAt: string;
}

export interface PrincipalHistoryRecord {
  id: string;
  schoolId: string;
  fullName: string;
  email: string;
  phone: string;
  qualification: string;
  appointedDate: string;
  relievedDate?: string;
  status: 'Active' | 'Past';
  appointedBy: string;
  remarks?: string;
}

export interface StudentScholar {
  id: string;
  scholarNumber: string;
  rollNumber: string;
  fullName: string;
  fatherName: string;
  fatherOccupation: string;
  motherName: string;
  className: string;
  section: string;
  dob: string;
  gender: 'Male' | 'Female' | 'Other';
  category: 'General' | 'OBC' | 'SC' | 'ST' | 'EWS';
  religion: string;
  aadhaarNumber: string;
  samagraId: string;
  bloodGroup: string;
  parentPhone: string;
  whatsappNumber: string;
  email: string;
  currentAddress: string;
  permanentAddress: string;
  previousSchool: string;
  previousTcNo: string;
  admissionDate: string;
  bankAccountNo: string;
  bankName: string;
  ifscCode: string;
  status: 'Active' | 'TC_Issued' | 'Suspended' | 'Passed_Out' | 'Inactive';
  tcIssueDate?: string;
  remarks?: string;
}

export interface AttendanceRecord {
  id: string;
  studentId: string;
  studentName: string;
  scholarNumber: string;
  className: string;
  section: string;
  date: string;
  status: 'Present' | 'Absent' | 'Late' | 'Leave';
  remarks?: string;
  markedBy: string;
}

export interface FeeInvoice {
  id: string;
  invoiceNumber: string;
  studentId: string;
  studentName: string;
  scholarNumber: string;
  className: string;
  section: string;
  title: string;
  totalAmount: number;
  paidAmount: number;
  dueDate: string;
  status: 'Paid' | 'Partial' | 'Unpaid' | 'Overdue';
  paymentMethod?: string;
  transactionId?: string;
  paidAt?: string;
}

export interface ExamRecord {
  id: string;
  examName: string;
  studentId: string;
  scholarNumber: string;
  studentName: string;
  className: string;
  subject: string;
  marksObtained: number;
  maxMarks: number;
  grade: string;
  remarks?: string;
}

export interface Notice {
  id: string;
  title: string;
  content: string;
  category: 'General' | 'Academic' | 'Holiday' | 'Exam' | 'Sports' | 'Emergency';
  targetAudience: 'All' | 'Students' | 'Teachers' | 'Parents';
  publishedBy: string;
  publishedDate: string;
  priority: 'Low' | 'Normal' | 'High' | 'Urgent';
  alertSent: boolean;
}

export interface TeacherStaff {
  id: string;
  employeeCode: string;
  name: string;
  designation: string;
  department: string;
  subject: string;
  phone: string;
  email: string;
  qualification: string;
  salary: number;
  status: 'Active' | 'Inactive';
  joiningDate: string;
}

export interface SchoolTenant {
  id: string;
  schoolName: string;
  subdomain: string;
  customDomain?: string;
  contactEmail: string;
  contactPhone: string;
  status: 'Active' | 'Suspended' | 'Trial';
  registrationStatus?: 'Pending_Approval' | 'Approved' | 'Rejected' | 'Active' | 'Deleted';
  planId?: string;
  trialEndsAt?: string;
  approvedAt?: string;
  approvedBy?: string;
  deletedAt?: string;
  createdAt: string;
}

export type SubscriptionPlanId = string;
export type BillingCycle = 'monthly' | 'quarterly' | 'annual';

export interface PlanFeature {
  text: string;
  included: boolean;
}

export interface SubscriptionPlanDefinition {
  id: string;
  name: string;
  tagline: string;
  badge?: string;
  monthlyPrice: number;
  quarterlyPrice: number;
  annualPrice: number;
  maxStudents: string;
  features: string[];
  recommended?: boolean;
  modules?: string[];
  featureFlags?: Record<string, boolean>;
  maxStudentsLimit?: number | null;
  maxStaffLimit?: number | null;
  maxStaff?: number | null;
  emailQuotaLimit?: number | null;
  active?: boolean;
  isTrial?: boolean;
  sortOrder?: number;
}

export const SUBSCRIPTION_PLANS: SubscriptionPlanDefinition[] = [
  {
    id: 'trial',
    name: '7-दिन फ्री ट्रायल',
    tagline: 'नए स्कूल पंजीकरण हेतु निःशुल्क परीक्षण (Super Admin अप्रूवल के बाद 7 दिन)',
    badge: 'फ्री',
    monthlyPrice: 0,
    quarterlyPrice: 0,
    annualPrice: 0,
    maxStudents: '50 विद्यार्थी',
    maxStudentsLimit: 50,
    maxStaffLimit: 10,
    maxStaff: 10,
    emailQuotaLimit: 50,
    modules: ['dashboard', 'students', 'attendance', 'staff', 'notices', 'fees', 'settings', 'billing'],
    features: [
      'डैशबोर्ड व स्कूल प्रोफ़ाइल सेटअप',
      'स्कॉलर रजिस्टर (अधिकतम 50 छात्र)',
      'दैनिक छात्र उपस्थिति',
      'स्टाफ निर्देशिका (अधिकतम 10 सदस्य)',
      'नोटिस पट्ट व सूचना',
      'बुनियादी फीस चालान',
    ],
    featureFlags: { reportCards: false, principalHistory: false, autopay: false, domainEmail: false, multiSchool: false, prioritySupport: false, customDomainIncluded: false, dedicatedWorker: true },
    active: true,
    isTrial: true,
    sortOrder: 0,
  },
  {
    id: 'starter',
    name: 'स्टार्टर प्लान (Starter)',
    tagline: 'प्राथमिक विद्यालयों (500 छात्रों तक) के लिए उपयुक्त',
    monthlyPrice: 201,
    quarterlyPrice: 573,
    annualPrice: 1932,
    maxStudents: '500 विद्यार्थी',
    maxStudentsLimit: 500,
    maxStaffLimit: 25,
    maxStaff: 25,
    emailQuotaLimit: 500,
    modules: ['dashboard', 'students', 'attendance', 'staff', 'notices', 'fees', 'exams', 'settings', 'billing'],
    features: [
      'डिजिटल स्कॉलर रजिस्टर (दाखिला-खारिज)',
      'दैनिक छात्र उपस्थिति',
      'निदेशक, प्रधानाचार्य व शिक्षक 3-रोल व्यवस्था',
      'फीस रसीद व चालान निर्माण',
      'सामान्य ईमेल सूचना सेवा',
      'परीक्षा व अंक प्रविष्टि (बेसिक)',
    ],
    featureFlags: { reportCards: false, principalHistory: false, autopay: false, domainEmail: false, multiSchool: false, prioritySupport: false, customDomainIncluded: false, dedicatedWorker: true },
    active: true,
    isTrial: false,
    sortOrder: 1,
  },
  {
    id: 'pro',
    name: 'प्रोफेशनल प्लान (Professional)',
    tagline: 'सीनियर सेकेंडरी व तेजी से बढ़ते विद्यालयों (1500 छात्रों तक) के लिए',
    badge: 'सर्वाधिक लोकप्रिय',
    recommended: true,
    monthlyPrice: 501,
    quarterlyPrice: 1428,
    annualPrice: 4812,
    maxStudents: '1500 विद्यार्थी',
    maxStudentsLimit: 1500,
    maxStaffLimit: 100,
    maxStaff: 100,
    emailQuotaLimit: 2000,
    modules: ['dashboard', 'students', 'attendance', 'staff', 'notices', 'fees', 'exams', 'principal', 'settings', 'billing'],
    features: [
      'स्टार्टर की सभी सुविधाएं',
      'विस्तृत रिपोर्ट कार्ड व परीक्षा परिणाम',
      'प्रधानाचार्य नियुक्ति एवं इतिहास',
      'ऑटो-पे रिकरिंग बिलिंग (UPI/e-NACH)',
      'कस्टम डोमेन ईमेल ऐड-ऑन',
      'प्राथमिकता तकनीकी सहायता',
    ],
    featureFlags: { reportCards: true, principalHistory: true, autopay: true, domainEmail: true, multiSchool: false, prioritySupport: true, customDomainIncluded: false, dedicatedWorker: true },
    active: true,
    isTrial: false,
    sortOrder: 2,
  },
  {
    id: 'enterprise',
    name: 'एंटरप्राइज प्लान (Enterprise)',
    tagline: 'बड़े संस्थानों, ट्रस्ट व बहु-शाखा ग्रुप ऑफ स्कूल्स के लिए',
    badge: 'असीमित क्षमता',
    monthlyPrice: 1001,
    quarterlyPrice: 2853,
    annualPrice: 9612,
    maxStudents: 'असीमित विद्यार्थी',
    maxStudentsLimit: null,
    maxStaffLimit: null,
    maxStaff: null,
    emailQuotaLimit: null,
    modules: ['dashboard', 'students', 'attendance', 'staff', 'notices', 'fees', 'exams', 'principal', 'settings', 'billing'],
    features: [
      'प्रो की सभी सुविधाएं',
      'कस्टम डोमेन ऑफिशियल ईमेल (शामिल)',
      'मल्टी-स्कूल टेनेंसी मैनेजमेंट',
      'GST इनवॉइसिंग व ऑडिट रिपोर्ट्स',
      'डेडिकेटेड अकाउंट मैनेजर',
      '99.9% अपटाइम SLA',
    ],
    featureFlags: { reportCards: true, principalHistory: true, autopay: true, domainEmail: true, multiSchool: true, prioritySupport: true, customDomainIncluded: true, dedicatedWorker: true },
    active: true,
    isTrial: false,
    sortOrder: 3,
  },
];

function parseJson(value: any, fallback: any) {
  try { return JSON.parse(value); } catch (e) { return fallback; }
}

export function planRowToDefinition(row: any): SubscriptionPlanDefinition {
  const maxStudentsLimit = row.max_students === null || row.max_students === undefined ? null : Number(row.max_students);
  const maxStaffLimit = row.max_staff === null || row.max_staff === undefined ? null : Number(row.max_staff);
  return {
    id: row.id,
    name: row.name,
    tagline: row.tagline || '',
    badge: row.badge || undefined,
    monthlyPrice: Number(row.monthly_price) || 0,
    quarterlyPrice: Number(row.quarterly_price) || 0,
    annualPrice: Number(row.annual_price) || 0,
    maxStudents: row.max_students_label || (maxStudentsLimit === null ? 'असीमित विद्यार्थी' : maxStudentsLimit + ' विद्यार्थी'),
    features: parseJson(row.features, []),
    recommended: !!row.recommended,
    modules: parseJson(row.modules, []),
    featureFlags: parseJson(row.feature_flags, {}),
    maxStudentsLimit,
    maxStaffLimit,
    maxStaff: maxStaffLimit,
    emailQuotaLimit: row.email_quota_limit === null || row.email_quota_limit === undefined ? null : Number(row.email_quota_limit),
    active: row.active === undefined ? true : !!row.active,
    isTrial: !!row.is_trial,
    sortOrder: Number(row.sort_order) || 0,
  };
}

export async function loadSubscriptionPlans(db: any): Promise<SubscriptionPlanDefinition[]> {
  if (!db) return SUBSCRIPTION_PLANS;
  try {
    const res = await db.prepare('SELECT * FROM subscription_plans ORDER BY sort_order ASC, created_at ASC').all();
    const rows = (res && res.results) || [];
    if (!rows.length) return SUBSCRIPTION_PLANS;
    return rows.map(planRowToDefinition);
  } catch (e) {
    return SUBSCRIPTION_PLANS;
  }
}

export async function loadSubscriptionPlanById(db: any, id: any): Promise<SubscriptionPlanDefinition | undefined> {
  if (!db) return SUBSCRIPTION_PLANS.find((p) => p.id === id);
  try {
    const row = await db.prepare('SELECT * FROM subscription_plans WHERE id = ?').bind(id).first();
    if (!row) return SUBSCRIPTION_PLANS.find((p) => p.id === id);
    return planRowToDefinition(row);
  } catch (e) {
    return SUBSCRIPTION_PLANS.find((p) => p.id === id);
  }
}

export interface SchoolSubscription {
  id: string;
  schoolId: string;
  planId: SubscriptionPlanId;
  planName: string;
  billingCycle: BillingCycle;
  pricePerCycle: number;
  discountPercent: number;
  status: 'Active' | 'Past_Due' | 'Canceled' | 'Trial';
  autoPayEnabled: boolean;
  paymentMethod: string;
  mandateId: string;
  mandateBank: string;
  nextBillingDate: string;
  periodStart: string;
  periodEnd: string;
  trialEndsAt?: string;
  razorpayOrderId?: string;
  razorpayPaymentId?: string;
  razorpaySignature?: string;
  updatedAt: string;
  emailQuotaLimit?: number | null;
  emailQuotaUsed?: number;
  emailQuotaResetAt?: string;
}

export interface SubscriptionAddon {
  id: string;
  schoolId: string;
  addonType: 'custom_domain_email' | 'extra_storage' | 'sms_broadcast';
  addonName: string;
  quantity: number;
  unitPrice: number;
  billingCycle: BillingCycle;
  status: 'Active' | 'Inactive';
  createdAt: string;
}

export interface SchoolCustomDomain {
  id: string;
  schoolId: string;
  domainName: string;
  spfRecordStatus: 'Verified' | 'Pending' | 'Failed';
  dkimRecordStatus: 'Verified' | 'Pending' | 'Failed';
  mxRecordStatus: 'Verified' | 'Pending' | 'Failed';
  dmarcRecordStatus: 'Verified' | 'Pending' | 'Failed';
  isActive: boolean;
  monthlySendingQuota: number;
  monthlySentCount: number;
  configuredMailboxes: string[];
  createdAt: string;
}

export interface BillingInvoice {
  id: string;
  schoolId: string;
  invoiceNumber: string;
  description: string;
  planName: string;
  billingCycle: string;
  subtotal: number;
  gstPercent: number;
  gstAmount: number;
  totalAmount: number;
  paymentStatus: 'Paid' | 'Pending' | 'Failed' | 'Processing';
  paymentMethod: string;
  transactionId: string;
  invoiceDate: string;
  dueDate: string;
  paidAt: string;
  razorpayOrderId?: string;
  razorpayPaymentId?: string;
}

export interface SchoolFcmTopic {
  id: string;
  schoolId: string;
  topicKey: string;
  displayName: string;
  targetRole: string;
  subscriberCount: number;
  description: string;
}

export const generateSchoolTopics = (schoolId: string): SchoolFcmTopic[] => [
  { id: 'top-' + schoolId + '-all', schoolId, topicKey: 'school_' + schoolId + '_all', displayName: 'संपूर्ण विद्यालय (सभी)', targetRole: 'All', subscriberCount: 0, description: 'आपातकालीन सूचना, अवकाश व सामान्य परिपत्र' },
  { id: 'top-' + schoolId + '-parents', schoolId, topicKey: 'school_' + schoolId + '_parents', displayName: 'केवल अभिभावक', targetRole: 'Parents', subscriberCount: 0, description: 'पीटीएम व अभिभावक बैठक संदेश' },
  { id: 'top-' + schoolId + '-students', schoolId, topicKey: 'school_' + schoolId + '_students', displayName: 'केवल विद्यार्थी', targetRole: 'Students', subscriberCount: 0, description: 'परीक्षा सारणी व शैक्षणिक सूचना' },
  { id: 'top-' + schoolId + '-teachers', schoolId, topicKey: 'school_' + schoolId + '_teachers', displayName: 'शिक्षक एवं स्टाफ', targetRole: 'Teachers', subscriberCount: 0, description: 'स्टाफ बैठक व प्रशासनिक निर्देश' },
  { id: 'top-' + schoolId + '-fees-due', schoolId, topicKey: 'school_' + schoolId + '_fees_due', displayName: 'शुल्क अनुस्मारक', targetRole: 'Parents', subscriberCount: 0, description: 'फीस देय तिथि अलर्ट' },
];

// Empty in-memory placeholders. Real routes use D1; nothing reads these.
//
// REMOVED, and worth recording why: four of these stores were seeded with a
// concrete tenant id, `school-01` -- the placeholder tenant the platform worker
// used to fall back to when it could not resolve a school. They were never
// imported by anything, so they were dead, but they were the most misleading kind
// of dead: a reader looking for "how does a non-dedicated school work?" would find
// `schoolId: 'school-01'` sitting in a store and conclude it still did.
//
// There is no shared school any more. Every school, including a free trial, runs
// on its own dedicated worker with its own database.
export const systemUsers: SystemUser[] = [];
export const principalHistory: PrincipalHistoryRecord[] = [];
export const studentScholars: StudentScholar[] = [];
export const initialStudents = studentScholars;
export const staffMembers: TeacherStaff[] = [];
export const feeInvoices: FeeInvoice[] = [];
export const schoolNotices: Notice[] = [];
export const noticesStore: Notice[] = schoolNotices;
export const initialNotices = noticesStore;
export const attendanceStore: AttendanceRecord[] = [];
export const examRecords: ExamRecord[] = [];
export const notificationHistory: any[] = [];
export const schoolTenants: SchoolTenant[] = [];
export const subscriptionAddonsStore: SubscriptionAddon[] = [];
export const billingInvoicesStore: BillingInvoice[] = [];
// generateSchoolTopics is still exported and used: api/notifications imports it to
// build a school's topics from D1. Only the pre-seeded `school-01` instance is
// gone, with the rest of the placeholder stores above.

// Minimal D1 typing so route handlers get contextual types for rows/results.
export interface D1Row { [key: string]: any; }
export interface D1Statement {
  bind(...values: any[]): D1Statement;
  first(): Promise<any>;
  all(): Promise<{ results?: any[] }>;
  run(): Promise<any>;
}
export interface MiniD1 {
  prepare(query: string): D1Statement;
  batch(statements: D1Statement[]): Promise<any>;
}

// D1 access helper. Product ab Postgres (Neon) par chalta hai: DATABASE_URL
// binding ho to wahi authoritative hai; DB (D1) sirf legacy fallback hai.
// Routes isi accessor se DB lete hain, isliye poora data layer yahan se switch
// hota hai (dekho api/lib/pg-d1.ts).
export function getDB(c: any): MiniD1 {
  return getDBFromEnv(c && c.env);
}

/** Scheduled jobs ke paas `c` nahi hota, sirf env hota hai. */
export function getDBFromEnv(env: any): MiniD1 {
  const bindings = env || {};
  if (bindings.DATABASE_URL) {
    return createPgDatabase(String(bindings.DATABASE_URL)) as unknown as MiniD1;
  }
  return bindings.DB as MiniD1;
}

// Generates a collision-free username for school users. The username column is UNIQUE,
// but registrations derive it from the email prefix, so two different emails with the same
// prefix (e.g. john@gmail.com vs john@yahoo.com) would otherwise collide on INSERT.
export async function makeUniqueUsername(db: any, email: string): Promise<string> {
  const base = String(email || '').split('@')[0].toLowerCase().replace(/[^a-z0-9._-]/g, '') || ('user' + Date.now().toString().slice(-6));
  let username = base;
  for (let i = 0; i < 10; i++) {
    const taken = await db.prepare('SELECT id FROM system_users WHERE LOWER(username) = ?').bind(username).first();
    if (!taken) return username;
    username = base + '-' + secureUsernameSuffix();
  }
  return base + '-' + secureUsernameSuffix();
}

// Cryptographically secure random suffix for username uniqueness fallback.
function secureUsernameSuffix(): string {
  const rand = crypto.getRandomValues(new Uint32Array(1))[0];
  return String(rand % 1000000).padStart(6, '0');
}
