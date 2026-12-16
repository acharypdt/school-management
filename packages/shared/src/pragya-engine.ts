import {
  AdmissionLead,
  FormFieldsConfig,
  LEAD_STATUS_LABELS,
  LEAD_STATUS_ORDER,
  LeadStatus,
  SchoolConfig,
  assertTenantAccess,
  isValidPhone,
  isValidSubdomain,
  normalizeSubdomain,
  sanitizePhone,
} from './tenant-rules';

export interface CreateLeadInput {
  schoolSubdomain: string;
  studentName: string;
  parentName?: string;
  phone: string;
  className: string;
  message?: string;
  /** DPDP consent — API isse required rakhta hai. */
  consent?: boolean;
  now?: Date;
}

export interface LeadFilterOptions {
  className?: string; // 'ALL' or specific class
  status?: LeadStatus | 'ALL';
  dateRange?: 'ALL' | 'TODAY' | 'THIS_WEEK' | string; // 'YYYY-MM-DD' for exact date
  searchQuery?: string;
  now?: Date;
}

export interface DashboardCounts {
  totalCount: number;
  todayCount: number;
  thisWeekCount: number;
  byClass: Record<string, number>;
  byStatus: Record<LeadStatus, number>;
}

/**
 * रेफरेंस नंबर जनरेटर (Reference Number Generator for Parents)
 * Format: PM-<SUBDOMAIN_PREFIX>-<YYMMDD>-<4_CHAR_CODE>
 */
export function generateReferenceNumber(
  schoolSubdomain: string,
  now: Date = new Date(),
  sequenceSeed?: number
): string {
  const prefix = normalizeSubdomain(schoolSubdomain).slice(0, 4).toUpperCase().padEnd(3, 'X');
  const yy = String(now.getFullYear()).slice(-2);
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  const dd = String(now.getDate()).padStart(2, '0');
  const randomSuffix =
    sequenceSeed !== undefined
      ? String(1000 + (sequenceSeed % 9000))
      : String(Math.floor(1000 + Math.random() * 9000));
  return `PM-${prefix}-${yy}${mm}${dd}-${randomSuffix}`;
}

/**
 * स्कूल के व्हाट्सएप नंबर के लिए नोटिफिकेशन मैसेज और URL बनाना
 */
export function buildSchoolWhatsAppNotification(
  school: SchoolConfig,
  lead: {
    referenceNumber: string;
    studentName: string;
    parentName: string;
    phone: string;
    className: string;
    message: string;
  }
): { messageText: string; whatsappUrl: string } {
  const cleanWaNumber = school.whatsappNumber.replace(/\D/g, '');
  const formattedWaNumber =
    cleanWaNumber.length === 10 ? `91${cleanWaNumber}` : cleanWaNumber;

  const lines = [
    `*प्रज्ञा मित्र - नई एडमिशन इन्क्वायरी (${school.displayNameHi})*`,
    `रेफरेंस नं (Ref): ${lead.referenceNumber}`,
    `छात्र का नाम (Student): ${lead.studentName}`,
    lead.parentName ? `अभिभावक (Parent): ${lead.parentName}` : null,
    `फ़ोन (Phone): ${lead.phone}`,
    `कक्षा (Class): ${lead.className}`,
    lead.message ? `संदेश (Message): ${lead.message}` : null,
  ].filter(Boolean);

  const messageText = lines.join('\n');
  const whatsappUrl = `https://wa.me/${formattedWaNumber}?text=${encodeURIComponent(
    messageText
  )}`;

  return { messageText, whatsappUrl };
}

/**
 * पब्लिक एडमिशन फॉर्म सबमिशन और सत्यापन (Public Admission Form Submission)
 */
export function createAdmissionLead(
  school: SchoolConfig,
  input: CreateLeadInput,
  sequenceSeed?: number
): AdmissionLead {
  if (!school.features.admissionInquiry) {
    throw new Error(
      'FEATURE_DISABLED: इस स्कूल के लिए ऑनलाइन एडमिशन इन्क्वायरी वर्तमान में बंद है।'
    );
  }

  const targetSubdomain = normalizeSubdomain(input.schoolSubdomain);
  if (targetSubdomain !== normalizeSubdomain(school.subdomain)) {
    throw new Error('SUBDOMAIN_MISMATCH: स्कूल सबडोमेन मेल नहीं खाता।');
  }

  const studentName = (input.studentName || '').trim();
  const parentName = (input.parentName || '').trim();
  const phone = sanitizePhone(input.phone || '');
  const className = (input.className || '').trim();
  const message = (input.message || '').trim();

  if (!studentName || studentName.length < 2) {
    throw new Error('VALIDATION_ERROR: कृपया छात्र का पूरा नाम दर्ज करें।');
  }

  if (school.visibleFields.parentName && (!parentName || parentName.length < 2)) {
    throw new Error('VALIDATION_ERROR: कृपया अभिभावक (पैरेंट) का नाम दर्ज करें।');
  }

  if (!isValidPhone(phone)) {
    throw new Error('VALIDATION_ERROR: कृपया 10 अंकों का मान्य फ़ोन नंबर दर्ज करें।');
  }

  if (!className || !school.classes.includes(className)) {
    throw new Error('VALIDATION_ERROR: कृपया मान्य कक्षा (क्लास) चुनें।');
  }

  const now = input.now || new Date();
  const referenceNumber = generateReferenceNumber(school.subdomain, now, sequenceSeed);
  const { messageText, whatsappUrl } = buildSchoolWhatsAppNotification(school, {
    referenceNumber,
    studentName,
    parentName,
    phone,
    className,
    message,
  });

  const isoNow = now.toISOString();

  return {
    id: crypto.randomUUID(),
    referenceNumber,
    schoolSubdomain: normalizeSubdomain(school.subdomain),
    studentName,
    parentName,
    phone,
    className,
    message,
    status: 'NEW',
    notes: '',
    consentAt: isoNow,
    whatsappNotified: school.features.whatsappNotification,
    whatsappMessageText: messageText,
    whatsappUrl,
    version: 0,
    createdAt: isoNow,
    updatedAt: isoNow,
  };
}

/**
 * किसी स्कूल के एडमिन के लिए केवल उसी स्कूल की लीड्स प्राप्त करना (Strict Isolation)
 */
export function getIsolatedSchoolLeads(
  allLeads: AdmissionLead[],
  authenticatedSchoolSubdomain: string,
  requestedSchoolSubdomain: string
): AdmissionLead[] {
  assertTenantAccess(authenticatedSchoolSubdomain, requestedSchoolSubdomain);
  const target = normalizeSubdomain(requestedSchoolSubdomain);
  return allLeads
    .filter((lead) => normalizeSubdomain(lead.schoolSubdomain) === target)
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
}

/**
 * तारीख की तुलना के लिए सहायक फ़ंक्शन (Local YYYY-MM-DD key)
 */
export function toDateKey(dateInput: string | Date): string {
  const d = typeof dateInput === 'string' ? new Date(dateInput) : dateInput;
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function isWithinThisWeek(dateInput: string | Date, now: Date = new Date()): boolean {
  const target = typeof dateInput === 'string' ? new Date(dateInput) : dateInput;
  const endOfToday = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate(),
    23,
    59,
    59,
    999
  );
  const sevenDaysAgo = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate() - 6,
    0,
    0,
    0,
    0
  );
  return target.getTime() >= sevenDaysAgo.getTime() && target.getTime() <= endOfToday.getTime();
}

/**
 * एडमिन फ़िल्टर और सर्च (Filter by Class, Status, Date; Search by Name or Phone)
 */
export function filterSchoolLeads(
  schoolLeads: AdmissionLead[],
  options: LeadFilterOptions
): AdmissionLead[] {
  const now = options.now || new Date();
  const todayKey = toDateKey(now);
  const query = (options.searchQuery || '').trim().toLowerCase();

  return schoolLeads.filter((lead) => {
    if (options.className && options.className !== 'ALL' && lead.className !== options.className) {
      return false;
    }

    if (options.status && options.status !== 'ALL' && lead.status !== options.status) {
      return false;
    }

    if (options.dateRange && options.dateRange !== 'ALL') {
      if (options.dateRange === 'TODAY') {
        if (toDateKey(lead.createdAt) !== todayKey) return false;
      } else if (options.dateRange === 'THIS_WEEK') {
        if (!isWithinThisWeek(lead.createdAt, now)) return false;
      } else if (/^\d{4}-\d{2}-\d{2}$/.test(options.dateRange)) {
        if (toDateKey(lead.createdAt) !== options.dateRange) return false;
      }
    }

    if (query) {
      const haystacks = [
        lead.studentName.toLowerCase(),
        lead.parentName.toLowerCase(),
        lead.phone.toLowerCase(),
        lead.referenceNumber.toLowerCase(),
      ];
      const matched = haystacks.some((h) => h.includes(query));
      if (!matched) return false;
    }

    return true;
  });
}

/**
 * लीड का स्टेटस और फ्री-टेक्स्ट नोट अपडेट करना
 */
export function updateLeadStatusAndNote(
  allLeads: AdmissionLead[],
  authenticatedSchoolSubdomain: string,
  leadId: string,
  updates: { status?: LeadStatus; notes?: string },
  now: Date = new Date()
): AdmissionLead[] {
  const index = allLeads.findIndex((l) => l.id === leadId);
  if (index === -1) {
    throw new Error('LEAD_NOT_FOUND: लीड नहीं मिली।');
  }

  const targetLead = allLeads[index];
  assertTenantAccess(authenticatedSchoolSubdomain, targetLead.schoolSubdomain);

  if (updates.status && !LEAD_STATUS_ORDER.includes(updates.status)) {
    throw new Error('INVALID_STATUS: अमान्य लीड स्टेटस।');
  }

  const updatedLead: AdmissionLead = {
    ...targetLead,
    status: updates.status !== undefined ? updates.status : targetLead.status,
    notes: updates.notes !== undefined ? updates.notes : targetLead.notes,
    updatedAt: now.toISOString(),
  };

  const next = [...allLeads];
  next[index] = updatedLead;
  return next;
}

/**
 * डैशबोर्ड काउंट्स: आज, इस सप्ताह, क्लास के अनुसार, स्टेटस के अनुसार
 */
export function computeDashboardCounts(
  schoolLeads: AdmissionLead[],
  schoolClasses: string[],
  now: Date = new Date()
): DashboardCounts {
  const todayKey = toDateKey(now);

  const byClass: Record<string, number> = {};
  for (const cls of schoolClasses) {
    byClass[cls] = 0;
  }

  const byStatus: Record<LeadStatus, number> = {
    NEW: 0,
    CONTACTED: 0,
    VISITED: 0,
    ADMITTED: 0,
    LOST: 0,
  };

  let todayCount = 0;
  let thisWeekCount = 0;

  for (const lead of schoolLeads) {
    if (toDateKey(lead.createdAt) === todayKey) {
      todayCount += 1;
    }
    if (isWithinThisWeek(lead.createdAt, now)) {
      thisWeekCount += 1;
    }
    byClass[lead.className] = (byClass[lead.className] || 0) + 1;
    byStatus[lead.status] = (byStatus[lead.status] || 0) + 1;
  }

  return {
    totalCount: schoolLeads.length,
    todayCount,
    thisWeekCount,
    byClass,
    byStatus,
  };
}

/**
 * लीड्स को CSV में एक्सपोर्ट करना (UTF-8 BOM के साथ ताकि हिंदी फ़ॉन्ट Excel में सही दिखे)
 */
export function exportLeadsToCsv(
  leads: AdmissionLead[],
  lang: 'hi' | 'en' = 'hi'
): string {
  const headers =
    lang === 'hi'
      ? [
          'रेफरेंस नंबर',
          'स्कूल सबडोमेन',
          'छात्र का नाम',
          'अभिभावक का नाम',
          'फ़ोन नंबर',
          'कक्षा',
          'स्टेटस',
          'पैरेंट का संदेश',
          'एडमिन नोट्स',
          'दिनांक',
        ]
      : [
          'Reference Number',
          'School Subdomain',
          'Student Name',
          'Parent Name',
          'Phone Number',
          'Class',
          'Status',
          'Parent Message',
          'Admin Notes',
          'Created Date',
        ];

  const escapeCsvCell = (value: string): string => {
    const raw = String(value ?? '');
    const safe = raw.replace(/"/g, '""');
    // CSV formula injection (OWASP): Excel/Sheets leading `=`, `+`, `-`, `@`,
    // tab ya \r se shuru cell ko formula samajhte hain. Leading spaces/tabs
    // trim karke check karo aur khatarnak cell ke aage `'` prefix lagao taaki
    // spreadsheet use plain text samjhe. Phone (`+91...`) par bhi prefix
    // lagega — yehi safe default hai.
    const firstChar = raw.replace(/^[ \t]+/, '')[0];
    const prefix =
      firstChar === '=' ||
      firstChar === '+' ||
      firstChar === '-' ||
      firstChar === '@' ||
      firstChar === '\t' ||
      firstChar === '\r'
        ? "'"
        : '';
    // Prefix original raw value se pehle nahi, trimmed value se pehle lagao —
    // warna "  @SUM(...)" me apostrophe pehla character nahi banta aur kuch
    // spreadsheets leading spaces trim karke formula evaluate kar dete hain.
    const cellValue = prefix ? raw.replace(/^[ \t]+/, '').replace(/"/g, '""') : safe;
    return `"${prefix}${cellValue}"`;
  };

  const rows = leads.map((lead) => [
    lead.referenceNumber,
    lead.schoolSubdomain,
    lead.studentName,
    lead.parentName,
    lead.phone,
    lead.className,
    lang === 'hi' ? LEAD_STATUS_LABELS[lead.status].hi : LEAD_STATUS_LABELS[lead.status].en,
    lead.message,
    lead.notes,
    toDateKey(lead.createdAt),
  ]);

  const csvBody = [
    headers.map(escapeCsvCell).join(','),
    ...rows.map((r) => r.map(escapeCsvCell).join(',')),
  ].join('\n');

  return `\uFEFF${csvBody}`;
}

/**
 * बिना किसी कोड बदलाव के नया स्कूल कॉन्फ़िगरेशन द्वारा सेट अप करना (Zero-Code New School Setup)
 */
export interface NewSchoolConfigInput {
  subdomain: string;
  displayNameHi: string;
  displayNameEn?: string;
  cityHi?: string;
  cityEn?: string;
  whatsappNumber: string;
  adminPin?: string;
  adminEmail?: string;
  classes: string[];
  visibleFields?: Partial<FormFieldsConfig>;
  features?: Partial<SchoolConfig['features']>;
}

export function registerSchoolByConfig(
  existingSchools: SchoolConfig[],
  configInput: NewSchoolConfigInput,
  now: Date = new Date()
): SchoolConfig[] {
  const subdomain = normalizeSubdomain(configInput.subdomain);
  if (!isValidSubdomain(subdomain)) {
    throw new Error(
      'INVALID_SUBDOMAIN: कृपया कम से कम 2 अक्षरों का मान्य सबडोमेन दर्ज करें (जैसे: nalanda)।'
    );
  }

  if (existingSchools.some((s) => normalizeSubdomain(s.subdomain) === subdomain)) {
    throw new Error(
      `DUPLICATE_SUBDOMAIN: सबडोमेन '${subdomain}' पहले से पंजीकृत है।`
    );
  }

  const displayNameHi = (configInput.displayNameHi || '').trim();
  const displayNameEn = (configInput.displayNameEn || displayNameHi).trim();
  if (!displayNameHi) {
    throw new Error('INVALID_SCHOOL_NAME: कृपया स्कूल का डिस्प्ले नेम दर्ज करें।');
  }

  if (!isValidPhone(configInput.whatsappNumber || '')) {
    throw new Error('INVALID_WHATSAPP: कृपया स्कूल का 10 अंकों का मान्य व्हाट्सएप नंबर दर्ज करें।');
  }

  const cleanedClasses = (configInput.classes || [])
    .map((c) => c.trim())
    .filter(Boolean);
  if (cleanedClasses.length === 0) {
    throw new Error('INVALID_CLASSES: कृपया कम से कम एक कक्षा (Class) जोड़ें।');
  }

  const newSchool: SchoolConfig = {
    subdomain,
    displayNameHi,
    displayNameEn,
    cityHi: (configInput.cityHi || 'भारत').trim(),
    cityEn: (configInput.cityEn || 'India').trim(),
    whatsappNumber: sanitizePhone(configInput.whatsappNumber),
    // Never fall back to a default PIN: the API always hashes the PIN the
    // school chose during signup/onboarding. An empty marker here only keeps
    // the domain shape valid until the real hash is created by the caller.
    adminPin: (configInput.adminPin || '').trim(),
    adminEmail: (configInput.adminEmail || `principal@${subdomain}.edu.in`).trim(),
    classes: cleanedClasses,
    visibleFields: {
      studentName: true,
      parentName: configInput.visibleFields?.parentName ?? true,
      phone: true,
      className: true,
      message: configInput.visibleFields?.message ?? true,
    },
    features: {
      admissionInquiry: configInput.features?.admissionInquiry ?? true,
      whatsappNotification: configInput.features?.whatsappNotification ?? true,
      referenceStatusLookup: configInput.features?.referenceStatusLookup ?? true,
    },
    createdAt: now.toISOString(),
  };

  return [...existingSchools, newSchool];
}
