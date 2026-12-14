export type PortalRole = 'principal' | 'teacher' | 'parent';

export type PublicSection = 'home' | 'about' | 'academics' | 'admissions' | 'contact' | 'schools' | 'signup';

export type DashboardModule =
  | 'overview'
  | 'admin_leads'
  | 'students'
  | 'attendance'
  | 'timetable'
  | 'exams'
  | 'announcements'
  | 'staff'
  | 'parents'
  | 'fees'
  | 'school_settings'
  | 'activity'
  | 'new_school';

export type ParentPortalTab = 'overview' | 'results' | 'status' | 'timetable' | 'notices';

export interface RoleDefinition {
  id: PortalRole;
  titleHi: string;
  titleEn: string;
  subtitleHi: string;
  subtitleEn: string;
  descriptionHi: string;
  descriptionEn: string;
  requiresAdminAuth: boolean;
  defaultModule: DashboardModule;
  allowedModules: DashboardModule[];
}

export const PORTAL_ROLES: Record<PortalRole, RoleDefinition> = {
  principal: {
    id: 'principal',
    titleHi: 'प्रधानाचार्य एवं प्रशासन',
    titleEn: 'Principal & Administration',
    subtitleHi: 'संपूर्ण विद्यालय संचालन कक्ष',
    subtitleEn: 'Full Institutional Command Center',
    descriptionHi:
      'प्रवेश लीड्स, छात्र नामांकन, स्टाफ डायरेक्टरी, शुल्क बकाया, परीक्षा, उपस्थिति और विद्यालय सेटिंग्स का एकीकृत नियंत्रण।',
    descriptionEn:
      'Unified control over admission pipeline, enrolled students, faculty directory, fee ledgers, exams, attendance, and school configuration.',
    requiresAdminAuth: true,
    defaultModule: 'overview',
    allowedModules: [
      'overview',
      'admin_leads',
      'students',
      'attendance',
      'timetable',
      'exams',
      'announcements',
      'staff',
      'parents',
      'fees',
      'school_settings',
      'activity',
      'new_school',
    ],
  },
  teacher: {
    id: 'teacher',
    titleHi: 'शिक्षक एवं अकादमिक पोर्टल',
    titleEn: 'Faculty & Teacher Workspace',
    subtitleHi: 'दैनिक कक्षा एवं शिक्षण कार्यक्षेत्र',
    subtitleEn: 'Daily Classroom & Academic Operations',
    descriptionHi:
      'दैनिक उपस्थिति रजिस्टर, साप्ताहिक समय-सारिणी, परीक्षा एवं अंक प्रविष्टि, छात्र सूची और कक्षा सूचनाओं के लिए केंद्रित कार्यक्षेत्र।',
    descriptionEn:
      'Focused academic workspace for daily attendance register, weekly class timetable, exams & marks entry, student roster, and class notices.',
    requiresAdminAuth: true,
    defaultModule: 'overview',
    allowedModules: [
      'overview',
      'attendance',
      'timetable',
      'exams',
      'students',
      'announcements',
    ],
  },
  parent: {
    id: 'parent',
    titleHi: 'अभिभावक एवं छात्र पोर्टल',
    titleEn: 'Parent & Student Portal',
    subtitleHi: 'रिजल्ट, समय-सारिणी व प्रवेश स्थिति',
    subtitleEn: 'Results, Timetable & Admission Status',
    descriptionHi:
      'बिना एडमिन पासवर्ड के अपने बच्चे का परीक्षा परिणाम, प्रवेश आवेदन की स्थिति, कक्षा समय-सारिणी और विद्यालय सूचनाएं देखें।',
    descriptionEn:
      'Check exam report cards, admission inquiry status, weekly class timetable, and active school notices using your phone or admission number.',
    requiresAdminAuth: false,
    defaultModule: 'overview',
    allowedModules: ['overview'],
  },
};

export function isModuleAllowedForRole(role: PortalRole, mod: DashboardModule): boolean {
  return PORTAL_ROLES[role].allowedModules.includes(mod);
}

export function resolveModuleForRole(role: PortalRole, requested: DashboardModule): DashboardModule {
  if (isModuleAllowedForRole(role, requested)) return requested;
  return PORTAL_ROLES[role].defaultModule;
}

export interface ClassStageGroup {
  stageKey: 'foundational' | 'preparatory' | 'middle' | 'secondary';
  titleHi: string;
  titleEn: string;
  subtitleHi: string;
  subtitleEn: string;
  classes: string[];
}

/**
 * NEP 2020 5+3+3+4 ke anuroop school ki classes ko academic stages me baantta hai.
 */
export function groupSchoolClasses(classes: string[]): ClassStageGroup[] {
  const buckets: Record<ClassStageGroup['stageKey'], string[]> = {
    foundational: [],
    preparatory: [],
    middle: [],
    secondary: [],
  };

  for (const raw of classes) {
    const lower = raw.toLowerCase();
    const numMatch = raw.match(/\b(\d{1,2})\b/);
    const num = numMatch ? Number.parseInt(numMatch[1], 10) : null;

    if (
      lower.includes('nursery') ||
      lower.includes('play') ||
      lower.includes('kg') ||
      lower.includes('नर्सरी') ||
      lower.includes('प्ले') ||
      lower.includes('केजी') ||
      (num !== null && num <= 2)
    ) {
      buckets.foundational.push(raw);
    } else if (num !== null && num >= 3 && num <= 5) {
      buckets.preparatory.push(raw);
    } else if (num !== null && num >= 6 && num <= 8) {
      buckets.middle.push(raw);
    } else {
      buckets.secondary.push(raw);
    }
  }

  const defs: Array<Omit<ClassStageGroup, 'classes'>> = [
    {
      stageKey: 'foundational',
      titleHi: 'आधारभूत स्तर (Foundational)',
      titleEn: 'Foundational Stage',
      subtitleHi: 'नर्सरी से कक्षा 2 · खेल, भाषा और बुनियादी संख्याज्ञान',
      subtitleEn: 'Pre-Primary to Class 2 · Play-based literacy & numeracy',
    },
    {
      stageKey: 'preparatory',
      titleHi: 'प्रारंभिक स्तर (Preparatory)',
      titleEn: 'Preparatory Stage',
      subtitleHi: 'कक्षा 3 से 5 · विज्ञान जिज्ञासा, गणित और रचनात्मक अभिव्यक्ति',
      subtitleEn: 'Classes 3 to 5 · Discovery learning, math & languages',
    },
    {
      stageKey: 'middle',
      titleHi: 'माध्यमिक स्तर (Middle)',
      titleEn: 'Middle Stage',
      subtitleHi: 'कक्षा 6 से 8 · प्रयोगात्मक विज्ञान, कंप्यूटर एवं सामाजिक अध्ययन',
      subtitleEn: 'Classes 6 to 8 · Experimental science, computing & humanities',
    },
    {
      stageKey: 'secondary',
      titleHi: 'उच्च माध्यमिक स्तर (Secondary)',
      titleEn: 'Secondary & Senior Stage',
      subtitleHi: 'कक्षा 9 से 12 · बोर्ड परीक्षा तैयारी, प्रयोगशालाएं एवं करियर मार्गदर्शन',
      subtitleEn: 'Classes 9 to 12 · Board preparation, labs & career guidance',
    },
  ];

  return defs
    .map((def) => ({ ...def, classes: buckets[def.stageKey] }))
    .filter((group) => group.classes.length > 0);
}
