'use client';

import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  Award,
  Bell,
  CalendarDays,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  GraduationCap,
  Home,
  Loader2,
  Phone,
  Search,
  Users,
} from 'lucide-react';
import {
  LESSON_DAY_LABELS,
  LESSON_DAY_ORDER,
  toDateKey,
  type LessonDay,
  type PublicReferenceStatus,
  type PublicSchool,
  type SchoolAnnouncement,
} from '@pragya/shared';
import type { LanguageMode } from '../../lib/i18n';
import {
  getPublicTimetable,
  lookupPublicResults,
  lookupReference,
  type PublicResultsResponse,
  type PublicTimetableLesson,
} from '../../lib/api-client';
import type { ParentPortalTab } from '../../lib/portal-roles';
import { BrandLogo } from '../brand-logo';

interface ParentStudentPortalProps {
  school: PublicSchool;
  announcements: SchoolAnnouncement[];
  lang: LanguageMode;
  onToggleLang: () => void;
  onSwitchRole: () => void;
  onBackToWebsite: () => void;
  onOpenAdmissions: () => void;
}

export function ParentStudentPortal({
  school,
  announcements,
  lang,
  onToggleLang,
  onSwitchRole,
  onBackToWebsite,
  onOpenAdmissions,
}: ParentStudentPortalProps) {
  const [activeTab, setActiveTab] = useState<ParentPortalTab>('overview');

  // Exam results state
  const [admissionNo, setAdmissionNo] = useState('');
  const [resultPhone, setResultPhone] = useState('');
  const [resultLoading, setResultLoading] = useState(false);
  const [resultError, setResultError] = useState<string | null>(null);
  const [resultData, setResultData] = useState<PublicResultsResponse | null>(null);

  // Admission status state
  const [referenceNumber, setReferenceNumber] = useState('');
  const [statusPhone, setStatusPhone] = useState('');
  const [statusLoading, setStatusLoading] = useState(false);
  const [statusError, setStatusError] = useState<string | null>(null);
  const [statusData, setStatusData] = useState<PublicReferenceStatus | null>(null);

  // Weekly class timetable state
  const [selectedClass, setSelectedClass] = useState(school.classes[0] ?? '');
  const [lessons, setLessons] = useState<PublicTimetableLesson[]>([]);
  const [loadedKey, setLoadedKey] = useState('');

  const schoolName = lang === 'hi' ? school.displayNameHi : school.displayNameEn;
  const schoolCity = lang === 'hi' ? school.cityHi : school.cityEn;

  const activeClass = school.classes.includes(selectedClass)
    ? selectedClass
    : (school.classes[0] ?? '');

  const currentKey = activeClass ? `${school.subdomain}:${activeClass}` : '';
  const timetableLoading = Boolean(currentKey) && loadedKey !== currentKey;

  useEffect(() => {
    if (!activeClass) return;
    let cancelled = false;
    const reqKey = `${school.subdomain}:${activeClass}`;
    void (async () => {
      try {
        const items = await getPublicTimetable(school.subdomain, activeClass);
        if (!cancelled) {
          setLessons(items);
          setLoadedKey(reqKey);
        }
      } catch {
        if (!cancelled) {
          setLessons([]);
          setLoadedKey(reqKey);
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [school.subdomain, activeClass]);

  const lessonsByDay = useMemo(() => {
    const grouped = new Map<LessonDay, PublicTimetableLesson[]>();
    for (const day of LESSON_DAY_ORDER) grouped.set(day, []);
    for (const lesson of lessons) {
      const bucket = grouped.get(lesson.day);
      if (bucket) bucket.push(lesson);
    }
    return grouped;
  }, [lessons]);

  const handleLookupResult = async (e: React.FormEvent) => {
    e.preventDefault();
    setResultError(null);
    setResultData(null);
    if (!admissionNo.trim() || !resultPhone.trim()) {
      setResultError(
        lang === 'hi'
          ? 'कृपया एडमिशन नंबर और पंजीकृत मोबाइल नंबर दर्ज करें।'
          : 'Please enter both Admission Number and registered phone number.'
      );
      return;
    }
    setResultLoading(true);
    try {
      const data = await lookupPublicResults({
        schoolSubdomain: school.subdomain,
        admissionNo: admissionNo.trim(),
        phone: resultPhone.trim(),
      });
      setResultData(data);
    } catch (err) {
      setResultError(
        err instanceof Error
          ? err.message
          : lang === 'hi'
          ? 'परिणाम नहीं मिला। विवरण जांचें।'
          : 'No matching report card found.'
      );
    } finally {
      setResultLoading(false);
    }
  };

  const handleLookupStatus = async (e: React.FormEvent) => {
    e.preventDefault();
    setStatusError(null);
    setStatusData(null);
    if (!referenceNumber.trim() || !statusPhone.trim()) {
      setStatusError(
        lang === 'hi'
          ? 'कृपया रेफरेंस नंबर और पंजीकृत मोबाइल नंबर दर्ज करें।'
          : 'Please enter both Reference Number and registered phone number.'
      );
      return;
    }
    setStatusLoading(true);
    try {
      const data = await lookupReference({
        schoolSubdomain: school.subdomain,
        referenceNumber: referenceNumber.trim(),
        phone: statusPhone.trim(),
      });
      setStatusData(data);
    } catch (err) {
      setStatusError(
        err instanceof Error
          ? err.message
          : lang === 'hi'
          ? 'आवेदन रिकॉर्ड नहीं मिला।'
          : 'No matching admission inquiry found.'
      );
    } finally {
      setStatusLoading(false);
    }
  };

  const tabs: Array<{ id: ParentPortalTab; label: string; icon: React.ReactNode }> = [
    { id: 'overview', label: lang === 'hi' ? 'मुख्य पृष्ठ' : 'Overview', icon: <Home className="w-4 h-4" /> },
    { id: 'results', label: lang === 'hi' ? 'रिपोर्ट कार्ड' : 'Exam Results', icon: <Award className="w-4 h-4" /> },
    { id: 'status', label: lang === 'hi' ? 'प्रवेश स्थिति' : 'Admission Status', icon: <ClipboardCheck className="w-4 h-4" /> },
    { id: 'timetable', label: lang === 'hi' ? 'समय-सारिणी' : 'Timetable', icon: <CalendarDays className="w-4 h-4" /> },
    { id: 'notices', label: lang === 'hi' ? 'सूचना पट्ट' : 'Notices', icon: <Bell className="w-4 h-4" /> },
  ];

  return (
    <div className="min-h-screen flex flex-col bg-[#F7F6F2] text-fg">
      {/* Bright Family Portal Top Bar — distinct from dark Principal/Teacher sidebars */}
      <header className="sticky top-0 z-30 bg-white border-b border-border">
        <div className="h-1 bg-brand-500" aria-hidden="true" />
        <div className="mx-auto flex h-16 w-full max-w-shell items-center justify-between gap-4 px-4 sm:px-6">
          <div className="flex items-center gap-3 min-w-0">
            <BrandLogo size={32} />
            <div className="min-w-0">
              <p className="font-display text-base font-bold text-navy-950 truncate">
                {schoolName}
              </p>
              <p className="text-[11px] font-medium text-brand-700 truncate">
                {lang === 'hi' ? 'अभिभावक एवं छात्र पोर्टल' : 'Parent & Student Portal'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onSwitchRole}
              className="pm-btn-ghost min-h-10 px-3 py-1.5 text-xs cursor-pointer"
            >
              <Users className="w-3.5 h-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">
                {lang === 'hi' ? 'भूमिका बदलें' : 'Switch Role'}
              </span>
            </button>
            <button
              type="button"
              onClick={onToggleLang}
              className="pm-btn-ghost min-h-10 px-3 py-1.5 text-xs cursor-pointer"
            >
              {lang === 'hi' ? 'English' : 'हिंदी'}
            </button>
            <button
              type="button"
              onClick={onBackToWebsite}
              className="pm-btn-primary min-h-10 px-3.5 py-1.5 text-xs cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">
                {lang === 'hi' ? 'वेबसाइट' : 'Website'}
              </span>
            </button>
          </div>
        </div>

        {/* Clean Family Sub-navigation Tabs */}
        <div className="border-t border-border-subtle bg-white">
          <nav
            aria-label={lang === 'hi' ? 'अभिभावक पोर्टल अनुभाग' : 'Parent portal sections'}
            className="mx-auto flex w-full max-w-shell items-center gap-1 overflow-x-auto px-4 sm:px-6 [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
          >
            {tabs.map((tab) => {
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  aria-current={active ? 'page' : undefined}
                  onClick={() => setActiveTab(tab.id)}
                  className={`relative inline-flex min-h-12 shrink-0 items-center gap-2 px-4 text-sm whitespace-nowrap transition-colors cursor-pointer ${
                    active
                      ? 'font-semibold text-navy-950'
                      : 'font-medium text-fg-muted hover:text-navy-950'
                  }`}
                >
                  {tab.icon}
                  <span>{tab.label}</span>
                  {active && (
                    <span
                      aria-hidden="true"
                      className="absolute inset-x-3 bottom-0 h-0.5 bg-brand-500"
                    />
                  )}
                </button>
              );
            })}
          </nav>
        </div>
      </header>

      {/* Main Content */}
      <main className="mx-auto w-full max-w-shell flex-1 px-4 py-8 sm:px-6 sm:py-10 space-y-8">
        {activeTab === 'overview' && (
          <div className="space-y-8">
            {/* Warm Academic Welcome Banner */}
            <section className="rounded-card bg-navy-900 text-white p-7 sm:p-9 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-6">
              <div className="max-w-2xl space-y-2.5">
                <p className="text-xs font-semibold text-brand-400">
                  {lang === 'hi' ? 'स्वागत है · परिवार एवं विद्यार्थी कक्ष' : 'Welcome · Family & Student Hub'}
                </p>
                <h1 className="font-display text-2xl sm:text-3xl font-bold text-white leading-snug">
                  {lang === 'hi'
                    ? `${schoolName} — अभिभावक एवं छात्र सेवा केंद्र`
                    : `${schoolName} — Parent & Student Services`}
                </h1>
                <p className="text-sm text-white/80 leading-relaxed">
                  {lang === 'hi'
                    ? 'अपने बच्चे के परीक्षा परिणाम, प्रवेश आवेदन की स्थिति, दैनिक समय-सारिणी और विद्यालय की आधिकारिक घोषणाएं एक ही स्थान पर देखें।'
                    : 'Check verified exam report cards, track admission inquiries, view weekly class timetables, and read official campus announcements.'}
                </p>
              </div>
              <div className="shrink-0 flex flex-wrap gap-3">
                <button
                  type="button"
                  onClick={() => setActiveTab('results')}
                  className="pm-btn-amber px-5 py-2.5 text-sm cursor-pointer"
                >
                  {lang === 'hi' ? 'रिपोर्ट कार्ड देखें' : 'Check Report Card'}
                </button>
                <button
                  type="button"
                  onClick={onOpenAdmissions}
                  className="inline-flex min-h-11 items-center justify-center rounded-control border border-white/30 bg-white/10 px-5 py-2.5 text-sm font-semibold text-white hover:bg-white/20 transition-colors cursor-pointer"
                >
                  {lang === 'hi' ? 'नया प्रवेश आवेदन' : 'New Admission Form'}
                </button>
              </div>
            </section>

            {/* 4 Service Cards */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
              <button
                type="button"
                onClick={() => setActiveTab('results')}
                className="pm-card p-6 text-left hover:border-navy-300 transition-colors cursor-pointer space-y-3"
              >
                <span className="inline-flex h-10 w-10 items-center justify-center rounded-lg bg-brand-50 text-brand-700">
                  <Award className="w-5 h-5" aria-hidden="true" />
                </span>
                <h2 className="font-display text-lg font-bold text-navy-950">
                  {lang === 'hi' ? 'परीक्षा परिणाम' : 'Exam Report Card'}
                </h2>
                <p className="text-xs text-fg-muted leading-relaxed">
                  {lang === 'hi'
                    ? 'एडमिशन नंबर और मोबाइल नंबर से सत्यापित अंक तालिका देखें।'
                    : 'Verify subject-wise marks and pass status using Admission No.'}
                </p>
              </button>

              <button
                type="button"
                onClick={() => setActiveTab('status')}
                className="pm-card p-6 text-left hover:border-navy-300 transition-colors cursor-pointer space-y-3"
              >
                <span className="inline-flex h-10 w-10 items-center justify-center rounded-lg bg-navy-50 text-navy-800">
                  <ClipboardCheck className="w-5 h-5" aria-hidden="true" />
                </span>
                <h2 className="font-display text-lg font-bold text-navy-950">
                  {lang === 'hi' ? 'प्रवेश आवेदन स्थिति' : 'Admission Status'}
                </h2>
                <p className="text-xs text-fg-muted leading-relaxed">
                  {lang === 'hi'
                    ? 'अपने प्रवेश रेफरेंस नंबर की ताज़ा स्थिति ऑनलाइन जांचें।'
                    : 'Track your submitted admission inquiry with your reference code.'}
                </p>
              </button>

              <button
                type="button"
                onClick={() => setActiveTab('timetable')}
                className="pm-card p-6 text-left hover:border-navy-300 transition-colors cursor-pointer space-y-3"
              >
                <span className="inline-flex h-10 w-10 items-center justify-center rounded-lg bg-success-50 text-success-700">
                  <CalendarDays className="w-5 h-5" aria-hidden="true" />
                </span>
                <h2 className="font-display text-lg font-bold text-navy-950">
                  {lang === 'hi' ? 'साप्ताहिक समय-सारिणी' : 'Weekly Timetable'}
                </h2>
                <p className="text-xs text-fg-muted leading-relaxed">
                  {lang === 'hi'
                    ? 'सोमवार से शनिवार तक सभी कक्षाओं के विषय और समय देखें।'
                    : 'Browse Monday to Saturday class periods, subjects, and rooms.'}
                </p>
              </button>

              <button
                type="button"
                onClick={() => setActiveTab('notices')}
                className="pm-card p-6 text-left hover:border-navy-300 transition-colors cursor-pointer space-y-3"
              >
                <span className="inline-flex h-10 w-10 items-center justify-center rounded-lg bg-navy-50 text-navy-800">
                  <Bell className="w-5 h-5" aria-hidden="true" />
                </span>
                <h2 className="font-display text-lg font-bold text-navy-950">
                  {lang === 'hi' ? 'विद्यालय सूचना पट्ट' : 'Campus Notices'}
                </h2>
                <p className="text-xs text-fg-muted leading-relaxed">
                  {lang === 'hi'
                    ? `अभिभावकों के लिए ${announcements.length} सक्रिय आधिकारिक सूचनाएं।`
                    : `${announcements.length} active school announcements for families.`}
                </p>
              </button>
            </div>

            {/* Bottom Row: Latest Notices + School Helpline */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              <div className="lg:col-span-8 pm-card p-6 space-y-4">
                <div className="flex items-center justify-between gap-4 border-b border-border pb-3">
                  <h2 className="font-display text-lg font-bold text-navy-950">
                    {lang === 'hi' ? 'नवीनतम विद्यालय सूचनाएं' : 'Latest School Announcements'}
                  </h2>
                  <button
                    type="button"
                    onClick={() => setActiveTab('notices')}
                    className="text-xs font-semibold text-navy-800 hover:underline cursor-pointer"
                  >
                    {lang === 'hi' ? 'सभी देखें' : 'View all'}
                  </button>
                </div>

                {announcements.length === 0 ? (
                  <p className="text-sm text-fg-muted py-4">
                    {lang === 'hi'
                      ? 'इस समय कोई नई सूचना प्रकाशित नहीं है।'
                      : 'No active parent announcements have been published yet.'}
                  </p>
                ) : (
                  <div className="divide-y divide-border">
                    {announcements.slice(0, 4).map((item) => (
                      <article key={item.id} className="py-3.5 first:pt-0 last:pb-0">
                        <div className="flex items-center justify-between gap-3 text-xs text-fg-subtle">
                          <span>
                            {item.className
                              ? `${lang === 'hi' ? 'कक्षा' : 'Class'} ${item.className}`
                              : lang === 'hi'
                              ? 'सभी कक्षाएं'
                              : 'All Classes'}
                          </span>
                          <span className="font-mono tabular-nums">{toDateKey(item.createdAt)}</span>
                        </div>
                        <h3 className="mt-1 text-sm font-semibold text-navy-950">{item.title}</h3>
                        <p className="mt-1 text-xs text-fg-muted leading-relaxed">{item.body}</p>
                      </article>
                    ))}
                  </div>
                )}
              </div>

              <div className="lg:col-span-4 pm-card p-6 space-y-4">
                <h2 className="font-display text-lg font-bold text-navy-950">
                  {lang === 'hi' ? 'विद्यालय सहायता डेस्क' : 'School Helpdesk'}
                </h2>
                <p className="text-xs text-fg-muted leading-relaxed">
                  {schoolName} · {schoolCity}
                </p>
                <div className="rounded-control bg-surface-muted border border-border p-4 space-y-1">
                  <p className="text-xs text-fg-subtle">
                    {lang === 'hi' ? 'व्हाट्सएप एवं फ़ोन हेल्पलाइन' : 'WhatsApp & Office Helpline'}
                  </p>
                  <p className="inline-flex items-center gap-2 font-mono text-base font-bold text-navy-950 tabular-nums">
                    <Phone className="w-4 h-4 text-brand-600" aria-hidden="true" />
                    +{school.whatsappNumber}
                  </p>
                </div>
                <div className="text-xs text-fg-muted space-y-1">
                  <p className="font-semibold text-navy-950">
                    {lang === 'hi' ? 'उपलब्ध कक्षाएं' : 'Classes Offered'}
                  </p>
                  <p>{school.classes.join(' · ')}</p>
                </div>
              </div>
            </div>
          </div>
        )}

        {activeTab === 'results' && (
          <section className="max-w-3xl space-y-6">
            <div>
              <h1 className="font-display text-2xl sm:text-3xl font-bold text-navy-950">
                {lang === 'hi' ? 'परीक्षा परिणाम (रिपोर्ट कार्ड)' : 'Verified Exam Report Card'}
              </h1>
              <p className="mt-1 text-sm text-fg-muted">
                {lang === 'hi'
                  ? 'एडमिशन नंबर और अभिभावक का पंजीकृत मोबाइल नंबर दर्ज करके विषयवार अंक देखें।'
                  : 'Enter the student Admission Number and registered parent mobile number to view official results.'}
              </p>
            </div>

            <form onSubmit={handleLookupResult} className="pm-card p-6 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="parent-adm-no" className="pm-label">
                    {lang === 'hi' ? 'एडमिशन नंबर' : 'Admission Number'}
                  </label>
                  <input
                    id="parent-adm-no"
                    type="text"
                    required
                    value={admissionNo}
                    onChange={(e) => setAdmissionNo(e.target.value)}
                    placeholder="e.g. ADM-2026-001"
                    className="pm-input"
                  />
                </div>
                <div>
                  <label htmlFor="parent-result-phone" className="pm-label">
                    {lang === 'hi' ? 'पंजीकृत मोबाइल नंबर' : 'Registered Mobile Number'}
                  </label>
                  <input
                    id="parent-result-phone"
                    type="tel"
                    required
                    value={resultPhone}
                    onChange={(e) => setResultPhone(e.target.value)}
                    placeholder="9876543210"
                    className="pm-input"
                  />
                </div>
              </div>
              {resultError && (
                <p role="alert" className="pm-alert-error">
                  {resultError}
                </p>
              )}
              <button
                type="submit"
                disabled={resultLoading}
                className="pm-btn-primary px-6 py-2.5 cursor-pointer"
              >
                {resultLoading ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Search className="w-4 h-4" aria-hidden="true" />
                )}
                <span>{lang === 'hi' ? 'परिणाम खोजें' : 'View Report Card'}</span>
              </button>
            </form>

            {resultData && (
              <div className="pm-card p-6 space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-4 border-b border-border pb-4">
                  <div>
                    <h2 className="font-display text-xl font-bold text-navy-950">
                      {resultData.studentName}
                    </h2>
                    <p className="text-xs text-fg-muted mt-0.5">
                      {resultData.className} · {resultData.admissionNo}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="font-display text-2xl font-bold text-navy-950 tabular-nums">
                      {resultData.summary.percentage}%
                    </p>
                    <p className="text-xs text-fg-muted tabular-nums">
                      {resultData.summary.totalObtained} / {resultData.summary.totalMax}
                    </p>
                  </div>
                </div>

                {resultData.results.length === 0 ? (
                  <p className="text-sm text-fg-muted">
                    {lang === 'hi'
                      ? 'इस छात्र के लिए अभी कोई परीक्षा अंक दर्ज नहीं हैं।'
                      : 'No exam marks have been published for this student yet.'}
                  </p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-sm">
                      <thead>
                        <tr className="border-b border-border text-left text-xs text-fg-subtle">
                          <th className="py-2 pr-4 font-semibold">
                            {lang === 'hi' ? 'परीक्षा' : 'Exam'}
                          </th>
                          <th className="py-2 pr-4 font-semibold">
                            {lang === 'hi' ? 'विषय' : 'Subject'}
                          </th>
                          <th className="py-2 pr-4 font-semibold text-right">
                            {lang === 'hi' ? 'अंक' : 'Marks'}
                          </th>
                          <th className="py-2 font-semibold text-right">
                            {lang === 'hi' ? 'ग्रेड' : 'Grade'}
                          </th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-border">
                        {resultData.results.map((r) => (
                          <tr key={r.id}>
                            <td className="py-2.5 pr-4 font-medium text-navy-950">{r.examName}</td>
                            <td className="py-2.5 pr-4 text-fg-muted">{r.subject}</td>
                            <td className="py-2.5 pr-4 text-right font-mono tabular-nums">
                              {r.marksObtained} / {r.maxMarks}
                            </td>
                            <td className="py-2.5 text-right font-mono font-semibold text-xs text-navy-900">
                              {r.grade}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            )}
          </section>
        )}

        {activeTab === 'status' && (
          <section className="max-w-3xl space-y-6">
            <div>
              <h1 className="font-display text-2xl sm:text-3xl font-bold text-navy-950">
                {lang === 'hi' ? 'प्रवेश आवेदन स्थिति जांचें' : 'Track Admission Inquiry Status'}
              </h1>
              <p className="mt-1 text-sm text-fg-muted">
                {lang === 'hi'
                  ? 'प्रवेश फॉर्म जमा करने पर प्राप्त रेफरेंस नंबर और मोबाइल नंबर दर्ज करें।'
                  : 'Enter the reference number issued after submitting the admission form along with your mobile number.'}
              </p>
            </div>

            <form onSubmit={handleLookupStatus} className="pm-card p-6 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="parent-ref-no" className="pm-label">
                    {lang === 'hi' ? 'रेफरेंस नंबर' : 'Reference Number'}
                  </label>
                  <input
                    id="parent-ref-no"
                    type="text"
                    required
                    value={referenceNumber}
                    onChange={(e) => setReferenceNumber(e.target.value)}
                    placeholder="PM-2026-XXXX"
                    className="pm-input"
                  />
                </div>
                <div>
                  <label htmlFor="parent-status-phone" className="pm-label">
                    {lang === 'hi' ? 'पंजीकृत मोबाइल नंबर' : 'Registered Mobile Number'}
                  </label>
                  <input
                    id="parent-status-phone"
                    type="tel"
                    required
                    value={statusPhone}
                    onChange={(e) => setStatusPhone(e.target.value)}
                    placeholder="9876543210"
                    className="pm-input"
                  />
                </div>
              </div>
              {statusError && (
                <p role="alert" className="pm-alert-error">
                  {statusError}
                </p>
              )}
              <button
                type="submit"
                disabled={statusLoading}
                className="pm-btn-primary px-6 py-2.5 cursor-pointer"
              >
                {statusLoading ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Search className="w-4 h-4" aria-hidden="true" />
                )}
                <span>{lang === 'hi' ? 'स्थिति जांचें' : 'Check Status'}</span>
              </button>
            </form>

            {statusData && (
              <div className="pm-card p-6 space-y-4">
                <div className="flex items-start justify-between gap-4">
                  <div className="space-y-1">
                    <p className="font-mono text-xs text-fg-subtle">{statusData.referenceNumber}</p>
                    <h2 className="font-display text-xl font-bold text-navy-950">
                      {statusData.studentName}
                    </h2>
                    <p className="text-xs text-fg-muted">
                      {statusData.className} · {toDateKey(statusData.createdAt)}
                    </p>
                  </div>
                  <span className="inline-flex items-center gap-1.5 rounded-control bg-navy-50 px-3 py-1.5 text-xs font-semibold text-navy-900">
                    <CheckCircle2 className="w-3.5 h-3.5 text-success-600" aria-hidden="true" />
                    {statusData.status}
                  </span>
                </div>
              </div>
            )}
          </section>
        )}

        {activeTab === 'timetable' && (
          <section className="space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
              <div>
                <h1 className="font-display text-2xl sm:text-3xl font-bold text-navy-950">
                  {lang === 'hi' ? 'साप्ताहिक कक्षा समय-सारिणी' : 'Weekly Class Timetable'}
                </h1>
                <p className="mt-1 text-sm text-fg-muted">
                  {lang === 'hi'
                    ? 'अपनी कक्षा चुनें और सोमवार से शनिवार तक के पीरियड्स देखें।'
                    : 'Choose a class to view scheduled subjects, timings, and teachers.'}
                </p>
              </div>
              <div className="w-full sm:w-56">
                <label htmlFor="parent-timetable-class" className="pm-label">
                  {lang === 'hi' ? 'कक्षा चुनें' : 'Select Class'}
                </label>
                <select
                  id="parent-timetable-class"
                  value={activeClass}
                  onChange={(e) => setSelectedClass(e.target.value)}
                  className="pm-input"
                >
                  {school.classes.map((cls) => (
                    <option key={cls} value={cls}>
                      {cls}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {timetableLoading ? (
              <div className="pm-card p-10 flex items-center justify-center gap-2 text-sm text-fg-muted">
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>{lang === 'hi' ? 'समय-सारिणी लोड हो रही है...' : 'Loading timetable...'}</span>
              </div>
            ) : lessons.length === 0 ? (
              <div className="pm-card p-10 text-center space-y-2">
                <GraduationCap className="w-7 h-7 mx-auto text-fg-subtle" aria-hidden="true" />
                <p className="text-sm font-semibold text-navy-950">
                  {lang === 'hi'
                    ? `${activeClass} के लिए अभी समय-सारिणी अपलोड नहीं हुई है`
                    : `No timetable published yet for ${activeClass}`}
                </p>
                <p className="text-xs text-fg-muted">
                  {lang === 'hi'
                    ? 'विद्यालय प्रशासन द्वारा समय-सारिणी जोड़ते ही वह यहाँ स्वतः दिखने लगेगी।'
                    : 'As soon as faculty publishes lessons for this class, they will appear here.'}
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {LESSON_DAY_ORDER.map((day) => {
                  const dayLessons = lessonsByDay.get(day) ?? [];
                  return (
                    <div key={day} className="pm-card p-5 space-y-3">
                      <h2 className="font-display text-base font-bold text-navy-950 border-b border-border pb-2">
                        {lang === 'hi' ? LESSON_DAY_LABELS[day].hi : LESSON_DAY_LABELS[day].en}
                      </h2>
                      {dayLessons.length === 0 ? (
                        <p className="text-xs text-fg-subtle">
                          {lang === 'hi' ? 'कोई निर्धारित कक्षा नहीं' : 'No classes scheduled'}
                        </p>
                      ) : (
                        <ul className="space-y-2.5">
                          {dayLessons.map((lesson) => (
                            <li
                              key={lesson.id}
                              className="rounded-control bg-surface-muted border border-border-subtle p-3 space-y-1"
                            >
                              <div className="flex items-center justify-between gap-2">
                                <span className="text-sm font-semibold text-navy-950">
                                  {lesson.subject}
                                </span>
                                <span className="inline-flex items-center gap-1 font-mono text-[11px] text-fg-subtle tabular-nums">
                                  <Clock className="w-3 h-3" aria-hidden="true" />
                                  {lesson.startTime}–{lesson.endTime}
                                </span>
                              </div>
                              <p className="text-xs text-fg-muted">
                                {[lesson.teacherName, lesson.room ? `${lang === 'hi' ? 'कक्ष' : 'Room'} ${lesson.room}` : null]
                                  .filter(Boolean)
                                  .join(' · ')}
                              </p>
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        )}

        {activeTab === 'notices' && (
          <section className="max-w-4xl space-y-6">
            <div>
              <h1 className="font-display text-2xl sm:text-3xl font-bold text-navy-950">
                {lang === 'hi' ? 'विद्यालय सूचना पट्ट' : 'Official School Notice Board'}
              </h1>
              <p className="mt-1 text-sm text-fg-muted">
                {lang === 'hi'
                  ? `${schoolName} द्वारा अभिभावकों और विद्यार्थियों के लिए जारी सभी आधिकारिक सूचनाएं।`
                  : `All active announcements published by ${schoolName} for parents and students.`}
              </p>
            </div>

            {announcements.length === 0 ? (
              <div className="pm-card p-10 text-center space-y-2">
                <Bell className="w-7 h-7 mx-auto text-fg-subtle" aria-hidden="true" />
                <p className="text-sm font-semibold text-navy-950">
                  {lang === 'hi' ? 'अभी कोई सक्रिय सूचना नहीं है' : 'No active announcements'}
                </p>
              </div>
            ) : (
              <div className="space-y-4">
                {announcements.map((item) => (
                  <article key={item.id} className="pm-card p-6 space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-fg-subtle">
                      <span className="font-medium text-brand-700">
                        {item.className
                          ? `${lang === 'hi' ? 'कक्षा' : 'Class'} ${item.className}`
                          : lang === 'hi'
                          ? 'समस्त विद्यालय'
                          : 'All Classes'}
                      </span>
                      <span className="font-mono tabular-nums">{toDateKey(item.createdAt)}</span>
                    </div>
                    <h2 className="font-display text-lg font-bold text-navy-950">{item.title}</h2>
                    <p className="text-sm text-fg-muted leading-relaxed whitespace-pre-line">
                      {item.body}
                    </p>
                  </article>
                ))}
              </div>
            )}
          </section>
        )}
      </main>
    </div>
  );
}
