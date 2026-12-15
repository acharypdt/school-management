'use client';

import React from 'react';
import {
  ArrowRight,
  Bell,
  BookOpen,
  Building2,
  CalendarDays,
  GraduationCap,
  MapPin,
  Phone,
  ShieldCheck,
  Users,
} from 'lucide-react';
import type { PublicSchool, SchoolAnnouncement } from '@pragya/shared';
import { toDateKey } from '@pragya/shared';
import type { LanguageMode } from '../../lib/i18n';
import {
  PORTAL_ROLES,
  groupSchoolClasses,
  type PortalRole,
  type PublicSection,
} from '../../lib/portal-roles';

interface SchoolHomeProps {
  school: PublicSchool;
  schools: PublicSchool[];
  announcements: SchoolAnnouncement[];
  lang: LanguageMode;
  onNavigateSection: (section: PublicSection) => void;
  onOpenPortalRole: (role: PortalRole) => void;
  onToggleLang: () => void;
  onSwitchSchool: (subdomain: string) => void;
}

export function SchoolHome({
  school,
  schools,
  announcements,
  lang,
  onNavigateSection,
  onOpenPortalRole,
  onToggleLang,
  onSwitchSchool,
}: SchoolHomeProps) {
  const schoolName = lang === 'hi' ? school.displayNameHi : school.displayNameEn;
  const schoolCity = lang === 'hi' ? school.cityHi : school.cityEn;
  const stages = groupSchoolClasses(school.classes);

  const roleCards: Array<{
    role: PortalRole;
    icon: React.ReactNode;
    accentBg: string;
    accentText: string;
    ctaLabel: string;
  }> = [
    {
      role: 'principal',
      icon: <ShieldCheck className="w-5 h-5" aria-hidden="true" />,
      accentBg: 'bg-navy-50',
      accentText: 'text-navy-900',
      ctaLabel: lang === 'hi' ? 'प्रधानाचार्य लॉगिन' : 'Principal Login',
    },
    {
      role: 'teacher',
      icon: <BookOpen className="w-5 h-5" aria-hidden="true" />,
      accentBg: 'bg-forest-50',
      accentText: 'text-forest-800',
      ctaLabel: lang === 'hi' ? 'शिक्षक पोर्टल' : 'Teacher Workspace',
    },
    {
      role: 'parent',
      icon: <Users className="w-5 h-5" aria-hidden="true" />,
      accentBg: 'bg-info-50',
      accentText: 'text-info-700',
      ctaLabel: lang === 'hi' ? 'रिजल्ट व स्टेटस देखें' : 'Open Family Portal',
    },
  ];

  return (
    <div className="space-y-16 pb-16">
      {/* 1. Full-Bleed Architectural Campus Hero */}
      <section className="relative overflow-hidden bg-navy-950 text-white">
        <div className="absolute inset-0">
          <img
            src="/images/hero_school_campus.webp"
            alt={`${schoolName} campus courtyard`}
            width={1376}
            height={768}
            fetchPriority="high"
            decoding="async"
            referrerPolicy="no-referrer"
            className="h-full w-full object-cover object-center"
          />
          <div
            aria-hidden="true"
            className="absolute inset-0 bg-gradient-to-r from-[#09162b]/95 via-[#0f2342]/82 to-[#09162b]/45"
          />
        </div>

        <div className="relative mx-auto w-full max-w-shell px-4 py-16 sm:px-6 sm:py-24 lg:py-28">
          <div className="max-w-2xl">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-medium tracking-wide text-brand-300">
              <span>{schoolCity}</span>
              <span aria-hidden="true">·</span>
              <span>
                {lang === 'hi' ? 'शैक्षणिक सत्र 2026–27' : 'Academic Session 2026–27'}
              </span>
              {school.features.admissionInquiry && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>{lang === 'hi' ? 'प्रवेश प्रारंभ' : 'Admissions Open'}</span>
                </>
              )}
            </div>

            <h1 className="mt-4 font-display text-display font-bold tracking-tight text-white">
              {schoolName}
            </h1>

            <p className="mt-4 text-base sm:text-lg text-white/85 leading-relaxed max-w-xl">
              {lang === 'hi'
                ? 'अनुशासन, आधुनिक शिक्षण और संस्कारों का संतुलित संगम — जहाँ प्रत्येक विद्यार्थी को व्यक्तिगत मार्गदर्शन, सुरक्षित परिसर और उज्ज्वल भविष्य की मजबूत नींव मिलती है।'
                : 'A disciplined, joyful learning environment blending strong academic foundations, modern laboratories, and attentive mentorship for every student.'}
            </p>

            <div className="mt-8 flex flex-wrap items-center gap-3.5">
              <button
                type="button"
                onClick={() => onNavigateSection('admissions')}
                className="pm-btn-amber px-6 py-3 text-sm cursor-pointer"
              >
                <span>{lang === 'hi' ? 'प्रवेश के लिए आवेदन करें' : 'Apply for Admission'}</span>
                <ArrowRight className="w-4 h-4" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={() => onOpenPortalRole('parent')}
                className="inline-flex min-h-11 items-center justify-center gap-2 rounded-control border border-white/30 bg-white/10 px-5 py-2.5 text-sm font-semibold text-white backdrop-blur-sm transition hover:bg-white/20 cursor-pointer whitespace-nowrap"
              >
                <span>{lang === 'hi' ? 'अभिभावक व छात्र पोर्टल' : 'Parent & Student Portal'}</span>
              </button>
            </div>

            {/* Quiet Campus Utility Row: Language & Multi-Campus Selector */}
            <div className="mt-8 pt-6 border-t border-white/15 flex flex-wrap items-center gap-x-6 gap-y-3 text-xs text-white/80">
              <button
                type="button"
                onClick={onToggleLang}
                className="font-semibold text-brand-300 hover:text-brand-200 underline underline-offset-4 cursor-pointer"
              >
                {lang === 'hi' ? 'Read in English' : 'हिंदी में पढ़ें'}
              </button>

              {schools.length > 1 && (
                <div className="flex items-center gap-2">
                  <label htmlFor="hero-campus-select" className="text-white/70">
                    {lang === 'hi' ? 'विद्यालय चुनें:' : 'Campus:'}
                  </label>
                  <select
                    id="hero-campus-select"
                    value={school.subdomain}
                    onChange={(e) => onSwitchSchool(e.target.value)}
                    className="rounded-md border border-white/25 bg-navy-950/75 px-2.5 py-1.5 text-xs text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-400"
                  >
                    {schools.map((item) => (
                      <option key={item.subdomain} value={item.subdomain} className="text-fg bg-white">
                        {lang === 'hi' ? item.displayNameHi : item.displayNameEn}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <button
                type="button"
                onClick={() => onNavigateSection('schools')}
                className="text-white/80 hover:text-white underline underline-offset-4 cursor-pointer"
              >
                {lang === 'hi'
                  ? `सभी विद्यालय देखें (${schools.length})`
                  : `Browse All Schools (${schools.length})`}
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* 2. Institutional Key Facts Strip (Full-Width 4-Column Row below Hero) */}
      <section className="mx-auto w-full max-w-shell px-4 sm:px-6 -mt-8 relative z-10">
        <div className="pm-card grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-border">
          <div className="p-5 sm:p-6">
            <p className="text-xs font-medium text-fg-muted">
              {lang === 'hi' ? 'उपलब्ध कक्षाएं' : 'Classes Offered'}
            </p>
            <p className="mt-1.5 font-display text-2xl font-bold text-navy-950 tabular-nums">
              {school.classes.length}
            </p>
            <p className="mt-1 text-xs text-fg-faint truncate">
              {school.classes[0]} — {school.classes[school.classes.length - 1]}
            </p>
          </div>

          <div className="p-5 sm:p-6">
            <p className="text-xs font-medium text-fg-muted">
              {lang === 'hi' ? 'शैक्षणिक स्तर' : 'Academic Stages'}
            </p>
            <p className="mt-1.5 font-display text-2xl font-bold text-navy-950 tabular-nums">
              {stages.length}
            </p>
            <p className="mt-1 text-xs text-fg-faint">
              {lang === 'hi' ? 'NEP 2020 अनुरूप पाठ्यक्रम' : 'NEP 2020 Aligned Structure'}
            </p>
          </div>

          <div className="p-5 sm:p-6">
            <p className="text-xs font-medium text-fg-muted">
              {lang === 'hi' ? 'प्रवेश हेल्पलाइन' : 'Admissions Desk'}
            </p>
            <p className="mt-1.5 font-mono text-lg font-semibold text-navy-950 tabular-nums">
              +{school.whatsappNumber}
            </p>
            <p className="mt-1 text-xs text-fg-faint">
              {lang === 'hi' ? 'सोमवार–शनिवार · प्रातः 8:30–3:00' : 'Mon–Sat · 8:30 AM – 3:00 PM'}
            </p>
          </div>

          <div className="p-5 sm:p-6">
            <p className="text-xs font-medium text-fg-muted">
              {lang === 'hi' ? 'डिजिटल कैंपस पोर्टल' : 'Role-Based Portals'}
            </p>
            <p className="mt-1.5 font-display text-2xl font-bold text-navy-950 tabular-nums">
              3
            </p>
            <p className="mt-1 text-xs text-fg-faint">
              {lang === 'hi'
                ? 'प्रधानाचार्य · शिक्षक · अभिभावक'
                : 'Principal · Faculty · Parents'}
            </p>
          </div>
        </div>
      </section>

      {/* 3. Role-Based Portals & Live Notice Board */}
      <section className="mx-auto w-full max-w-shell px-4 sm:px-6">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* Left 7 cols: Role-Based Access Portals */}
          <div className="lg:col-span-7 space-y-5">
            <div>
              <p className="text-xs font-semibold text-brand-700">
                {lang === 'hi' ? 'भूमिका-आधारित डिजिटल पोर्टल' : 'Role-Based School Portals'}
              </p>
              <h2 className="mt-1 font-display text-2xl sm:text-3xl font-bold text-navy-950">
                {lang === 'hi'
                  ? 'प्रत्येक भूमिका के लिए अलग और समर्पित डैशबोर्ड'
                  : 'Dedicated Workspaces for Every Role'}
              </h2>
              <p className="mt-2 text-sm text-fg-muted leading-relaxed">
                {lang === 'hi'
                  ? 'प्रधानाचार्य, शिक्षक और अभिभावक अपनी आवश्यकता के अनुसार सीधे अपने पोर्टल में प्रवेश कर सकते हैं।'
                  : 'Principals, faculty members, and families each enter a tailored interface built around their daily tasks.'}
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              {roleCards.map((item) => {
                const def = PORTAL_ROLES[item.role];
                return (
                  <div
                    key={item.role}
                    className="pm-card p-5 flex flex-col justify-between gap-4 hover:border-navy-200 hover:shadow-lift"
                  >
                    <div>
                      <div
                        className={`inline-flex h-10 w-10 items-center justify-center rounded-lg ${item.accentBg} ${item.accentText}`}
                      >
                        {item.icon}
                      </div>
                      <h3 className="mt-3.5 font-display text-base font-bold text-navy-950">
                        {lang === 'hi' ? def.titleHi : def.titleEn}
                      </h3>
                      <p className="mt-1 text-xs font-medium text-fg-faint">
                        {lang === 'hi' ? def.subtitleHi : def.subtitleEn}
                      </p>
                      <p className="mt-2.5 text-xs text-fg-muted leading-relaxed">
                        {lang === 'hi' ? def.descriptionHi : def.descriptionEn}
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={() => onOpenPortalRole(item.role)}
                      className="inline-flex items-center gap-1.5 text-xs font-semibold text-navy-800 hover:text-brand-700 cursor-pointer pt-2 border-t border-border"
                    >
                      <span>{item.ctaLabel}</span>
                      <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Right 5 cols: Official Notice Board */}
          <div className="lg:col-span-5 pm-card p-6">
            <div className="flex items-center justify-between gap-3 pb-4 border-b border-border">
              <div className="flex items-center gap-2.5">
                <span className="inline-flex h-9 w-9 items-center justify-center rounded-lg bg-brand-50 text-brand-700">
                  <Bell className="w-4 h-4" aria-hidden="true" />
                </span>
                <div>
                  <h2 className="font-display text-lg font-bold text-navy-950">
                    {lang === 'hi' ? 'विद्यालय सूचना पट्ट' : 'School Notice Board'}
                  </h2>
                  <p className="text-xs text-fg-muted">
                    {lang === 'hi' ? 'नवीनतम परिपत्र एवं घोषणाएँ' : 'Latest circulars & updates'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => onOpenPortalRole('parent')}
                className="text-xs font-semibold text-navy-700 hover:underline cursor-pointer whitespace-nowrap"
              >
                {lang === 'hi' ? 'सभी देखें' : 'View all'}
              </button>
            </div>

            {announcements.length === 0 ? (
              <div className="py-8 text-center">
                <p className="text-sm font-medium text-fg">
                  {lang === 'hi'
                    ? 'सत्र 2026–27 के लिए प्रवेश प्रक्रिया प्रारंभ है।'
                    : 'Admissions for Academic Session 2026–27 are open.'}
                </p>
                <p className="mt-1.5 text-xs text-fg-muted leading-relaxed">
                  {lang === 'hi'
                    ? 'विद्यालय द्वारा प्रकाशित सभी नई सूचनाएँ और परिपत्र यहाँ स्वतः दिखाई देंगे।'
                    : 'Official school circulars and notices published by the administration appear here live.'}
                </p>
                <button
                  type="button"
                  onClick={() => onNavigateSection('admissions')}
                  className="pm-btn-ghost mt-4 text-xs px-4 py-2 cursor-pointer"
                >
                  {lang === 'hi' ? 'प्रवेश फॉर्म देखें' : 'Go to Admissions'}
                </button>
              </div>
            ) : (
              <ul className="divide-y divide-border mt-2">
                {announcements.slice(0, 4).map((notice) => (
                  <li key={notice.id} className="py-3.5 first:pt-2 last:pb-0">
                    <div className="flex items-center gap-2 text-xs text-fg-faint">
                      <span className="font-mono tabular-nums">
                        {toDateKey(notice.publishedAt)}
                      </span>
                      {notice.className && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span>{notice.className}</span>
                        </>
                      )}
                      {notice.pinned && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="font-semibold text-brand-700">
                            {lang === 'hi' ? 'महत्वपूर्ण' : 'Pinned'}
                          </span>
                        </>
                      )}
                    </div>
                    <h3 className="mt-1 text-sm font-semibold text-navy-950">
                      {notice.title}
                    </h3>
                    <p className="mt-1 text-xs text-fg-muted line-clamp-2 leading-relaxed">
                      {notice.body}
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </section>

      {/* 4. Campus Life & Academic Environment (Asymmetric Editorial Photo Showcase) */}
      <section className="bg-white border-y border-border py-16">
        <div className="mx-auto w-full max-w-shell px-4 sm:px-6 space-y-8">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
            <div className="max-w-2xl">
              <p className="text-xs font-semibold text-brand-700">
                {lang === 'hi' ? 'कैंपस जीवन एवं शैक्षणिक परिवेश' : 'Campus Life & Learning Environment'}
              </p>
              <h2 className="mt-1 font-display text-2xl sm:text-3xl font-bold text-navy-950">
                {lang === 'hi'
                  ? 'जहाँ पढ़ाई केवल पुस्तकों तक सीमित नहीं रहती'
                  : 'Spaces Designed for Curiosity, Focus, and Character'}
              </h2>
            </div>
            <button
              type="button"
              onClick={() => onNavigateSection('about')}
              className="pm-btn-ghost text-xs px-4 py-2 cursor-pointer self-start md:self-auto"
            >
              <span>{lang === 'hi' ? 'विद्यालय के बारे में और जानें' : 'Explore About Our School'}</span>
              <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            <article className="group overflow-hidden rounded-card border border-border bg-surface-muted">
              <div className="aspect-[4/3] overflow-hidden bg-navy-900">
                <img
                  src="/images/school_classroom_learning.webp"
                  alt={lang === 'hi' ? 'संवादात्मक कक्षा शिक्षण' : 'Interactive classroom teaching'}
                  width={1200}
                  height={896}
                  loading="lazy"
                  decoding="async"
                  referrerPolicy="no-referrer"
                  className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                />
              </div>
              <div className="p-5">
                <p className="text-xs font-medium text-fg-faint">01 · {lang === 'hi' ? 'शिक्षण पद्धति' : 'Academics'}</p>
                <h3 className="mt-1 font-display text-lg font-bold text-navy-950">
                  {lang === 'hi' ? 'संवादात्मक कक्षाएं एवं मार्गदर्शन' : 'Attentive Classroom Mentorship'}
                </h3>
                <p className="mt-2 text-sm text-fg-muted leading-relaxed">
                  {lang === 'hi'
                    ? 'प्रत्येक छात्र की समझ और गति के अनुसार द्विभाषी शिक्षण, नियमित मूल्यांकन और अभ्यास।'
                    : 'Concept-first instruction with small teacher-student attention, regular assessments, and bilingual clarity.'}
                </p>
              </div>
            </article>

            <article className="group overflow-hidden rounded-card border border-border bg-surface-muted">
              <div className="aspect-[4/3] overflow-hidden bg-navy-900">
                <img
                  src="/images/school_science_library.webp"
                  alt={lang === 'hi' ? 'पुस्तकालय और विज्ञान कक्ष' : 'Library and science discovery center'}
                  width={1200}
                  height={896}
                  loading="lazy"
                  decoding="async"
                  referrerPolicy="no-referrer"
                  className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                />
              </div>
              <div className="p-5">
                <p className="text-xs font-medium text-fg-faint">02 · {lang === 'hi' ? 'पुस्तकालय व प्रयोगशाला' : 'Discovery'}</p>
                <h3 className="mt-1 font-display text-lg font-bold text-navy-950">
                  {lang === 'hi' ? 'समृद्ध पुस्तकालय एवं प्रयोगशालाएं' : 'Library & Science Discovery'}
                </h3>
                <p className="mt-2 text-sm text-fg-muted leading-relaxed">
                  {lang === 'hi'
                    ? 'शांत पठन कक्ष, संदर्भ पुस्तकें और प्रयोगात्मक विज्ञान सीखने के लिए सुव्यवस्थित वातावरण।'
                    : 'Sunlit reading rooms, curated reference collections, and practical science apparatus for hands-on inquiry.'}
                </p>
              </div>
            </article>

            <article className="group overflow-hidden rounded-card border border-border bg-surface-muted">
              <div className="aspect-[4/3] overflow-hidden bg-navy-900">
                <img
                  src="/images/school_sports_campus.webp"
                  alt={lang === 'hi' ? 'खेल मैदान और एथलेटिक्स' : 'School sports ground and athletics'}
                  width={1200}
                  height={896}
                  loading="lazy"
                  decoding="async"
                  referrerPolicy="no-referrer"
                  className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                />
              </div>
              <div className="p-5">
                <p className="text-xs font-medium text-fg-faint">03 · {lang === 'hi' ? 'खेलकूद एवं स्वास्थ्य' : 'Athletics'}</p>
                <h3 className="mt-1 font-display text-lg font-bold text-navy-950">
                  {lang === 'hi' ? 'खुला खेल मैदान एवं समग्र विकास' : 'Sports, Athletics & Teamwork'}
                </h3>
                <p className="mt-2 text-sm text-fg-muted leading-relaxed">
                  {lang === 'hi'
                    ? 'प्रातःकालीन योग, एथलेटिक्स, टीम खेल और सांस्कृतिक कार्यक्रमों से आत्मविश्वास का निर्माण।'
                    : 'Daily physical education, outdoor track and team games that build discipline, health, and camaraderie.'}
                </p>
              </div>
            </article>
          </div>
        </div>
      </section>

      {/* 5. Quick Institutional Action Links (Academics, Contact, Admissions) */}
      <section className="mx-auto w-full max-w-shell px-4 sm:px-6">
        <div className="pm-hero rounded-card p-8 sm:p-10 text-white grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
          <div className="lg:col-span-8 space-y-3">
            <p className="text-xs font-semibold text-brand-300">
              {lang === 'hi' ? 'प्रवेश सत्र 2026–27' : 'Admissions 2026–27'}
            </p>
            <h2 className="font-display text-2xl sm:text-3xl font-bold text-white">
              {lang === 'hi'
                ? `${schoolName} में अपने बच्चे के उज्ज्वल भविष्य की शुरुआत करें`
                : `Begin Your Child's Journey at ${schoolName}`}
            </h2>
            <p className="text-sm text-white/80 max-w-2xl leading-relaxed">
              {lang === 'hi'
                ? 'ऑनलाइन एडमिशन इन्क्वायरी भरें, कैंपस विज़िट बुक करें या हमारे प्रवेश परामर्शदाता से सीधे व्हाट्सएप पर बात करें।'
                : 'Submit an online admission inquiry in two minutes, explore weekly timetables, or schedule a guided campus visit with our office.'}
            </p>
            <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5 text-xs text-white/75 pt-1">
              <span className="inline-flex items-center gap-1.5">
                <MapPin className="w-3.5 h-3.5 text-brand-400" aria-hidden="true" />
                {schoolCity}
              </span>
              <span className="inline-flex items-center gap-1.5 font-mono tabular-nums">
                <Phone className="w-3.5 h-3.5 text-brand-400" aria-hidden="true" />
                +{school.whatsappNumber}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <GraduationCap className="w-3.5 h-3.5 text-brand-400" aria-hidden="true" />
                {school.classes.length} {lang === 'hi' ? 'कक्षाएं उपलब्ध' : 'Classes Open'}
              </span>
            </div>
          </div>

          <div className="lg:col-span-4 flex flex-col sm:flex-row lg:flex-col gap-3">
            <button
              type="button"
              onClick={() => onNavigateSection('admissions')}
              className="pm-btn-amber w-full cursor-pointer"
            >
              <span>{lang === 'hi' ? 'ऑनलाइन प्रवेश फॉर्म भरें' : 'Open Admission Form'}</span>
              <ArrowRight className="w-4 h-4" aria-hidden="true" />
            </button>
            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => onNavigateSection('academics')}
                className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-control border border-white/25 bg-white/10 px-3 text-xs font-semibold text-white hover:bg-white/20 cursor-pointer"
              >
                <CalendarDays className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{lang === 'hi' ? 'समय-सारिणी' : 'Timetable'}</span>
              </button>
              <button
                type="button"
                onClick={() => onNavigateSection('contact')}
                className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-control border border-white/25 bg-white/10 px-3 text-xs font-semibold text-white hover:bg-white/20 cursor-pointer"
              >
                <Building2 className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{lang === 'hi' ? 'संपर्क करें' : 'Contact Us'}</span>
              </button>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
