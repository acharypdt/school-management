import { z } from 'zod';
import { LEAD_STATUS_ORDER, isValidPhone, isValidSubdomain } from './tenant-rules';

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
