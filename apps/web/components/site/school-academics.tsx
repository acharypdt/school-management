'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { Award, CalendarDays, Clock, GraduationCap, Loader2, Search } from 'lucide-react';
import {
  LESSON_DAY_LABELS,
  LESSON_DAY_ORDER,
  type LessonDay,
  type PublicSchool,
} from '@pragya/shared';
import type { LanguageMode } from '../../lib/i18n';
import {
  getPublicTimetable,
  lookupPublicResults,
  type PublicResultsResponse,
  type PublicTimetableLesson,
} from '../../lib/api-client';
import { groupSchoolClasses, type PublicSection } from '../../lib/portal-roles';

interface SchoolAcademicsPageProps {
  school: PublicSchool;
  lang: LanguageMode;
  onNavigateSection: (section: PublicSection) => void;
}

export function SchoolAcademicsPage({
  school,
  lang,
  onNavigateSection,
}: SchoolAcademicsPageProps) {
  const stages = useMemo(() => groupSchoolClasses(school.classes), [school.classes]);
  const [selectedClass, setSelectedClass] = useState(school.classes[0] ?? '');
  const [lessons, setLessons] = useState<PublicTimetableLesson[]>([]);
  const [loadedKey, setLoadedKey] = useState('');

  // Public exam result lookup state
  const [admissionNo, setAdmissionNo] = useState('');
  const [phone, setPhone] = useState('');
  const [resultLoading, setResultLoading] = useState(false);
  const [resultError, setResultError] = useState<string | null>(null);
  const [resultData, setResultData] = useState<PublicResultsResponse | null>(null);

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
      const list = grouped.get(lesson.day) ?? [];
      list.push(lesson);
      grouped.set(lesson.day, list);
    }
    return grouped;
  }, [lessons]);

  const handleLookupResult = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!admissionNo.trim() || !phone.trim()) {
      setResultError(
        lang === 'hi'
          ? 'कृपया एडमिशन नंबर और पंजीकृत फ़ोन नंबर दोनों दर्ज करें।'
          : 'Please enter both Admission Number and registered Phone Number.'
      );
      return;
    }
    setResultLoading(true);
    setResultError(null);
    setResultData(null);
    try {
      const data = await lookupPublicResults({
        schoolSubdomain: school.subdomain,
        admissionNo: admissionNo.trim().toUpperCase(),
        phone: phone.trim(),
      });
      setResultData(data);
    } catch (error) {
      setResultError(
        error instanceof Error
          ? error.message
          : lang === 'hi'
          ? 'इस एडमिशन नंबर और फ़ोन नंबर से कोई परिणाम नहीं मिला।'
          : 'No results found for this admission number and phone.'
      );
    } finally {
      setResultLoading(false);
    }
  };

  return (
    <div className="mx-auto w-full max-w-shell px-4 py-10 sm:px-6 sm:py-14 space-y-14">
      {/* Header */}
      <section className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div className="max-w-2xl">
          <p className="text-xs font-semibold text-brand-700">
            {lang === 'hi' ? 'अकादमिक कार्यक्रम एवं पाठ्यक्रम' : 'Academics & Curriculum'}
          </p>
          <h1 className="mt-2 font-display text-3xl sm:text-4xl font-bold text-navy-950">
            {lang === 'hi'
              ? 'कक्षाएं, साप्ताहिक समय-सारिणी व परीक्षा परिणाम'
              : 'Academic Stages, Timetable & Exam Results'}
          </h1>
          <p className="mt-3 text-base text-fg-muted leading-relaxed">
            {lang === 'hi'
              ? 'हमारे विद्यालय में संचालित सभी शैक्षणिक स्तरों की जानकारी, लाइव क्लास टाइमटेबल और छात्र रिपोर्ट कार्ड सत्यापन।'
              : 'Explore classes offered across academic stages, view the live weekly timetable, and verify student report cards.'}
          </p>
        </div>
        <button
          type="button"
          onClick={() => onNavigateSection('admissions')}
          className="pm-btn-primary text-xs px-4 py-2.5 cursor-pointer self-start md:self-auto"
        >
          {lang === 'hi' ? 'प्रवेश हेतु आवेदन करें' : 'Apply for Admission'}
        </button>
      </section>

      {/* Academic Stages Grid */}
      <section
        className={`grid grid-cols-1 gap-6 ${
          stages.length === 3 ? 'md:grid-cols-3' : 'md:grid-cols-2'
        }`}
      >
        {stages.map((stage, index) => (
          <div key={stage.stageKey} className="pm-card p-6 space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="font-mono text-xs font-semibold text-brand-700">
                  0{index + 1}.
                </p>
                <h2 className="mt-1 font-display text-xl font-bold text-navy-950">
                  {lang === 'hi' ? stage.titleHi : stage.titleEn}
                </h2>
                <p className="mt-1 text-xs text-fg-muted">
                  {lang === 'hi' ? stage.subtitleHi : stage.subtitleEn}
                </p>
              </div>
              <GraduationCap className="w-5 h-5 text-navy-700 shrink-0" aria-hidden="true" />
            </div>

            <div className="pt-3 border-t border-border flex flex-wrap gap-x-4 gap-y-2 text-sm text-fg">
              {stage.classes.map((cls) => (
                <button
                  key={cls}
                  type="button"
                  onClick={() => setSelectedClass(cls)}
                  className={`text-left transition-colors cursor-pointer ${
                    activeClass === cls
                      ? 'font-semibold text-navy-900 underline underline-offset-4 decoration-brand-500'
                      : 'text-fg-muted hover:text-navy-950'
                  }`}
                >
                  {cls}
                </button>
              ))}
            </div>
          </div>
        ))}
      </section>

      {/* Live Weekly Class Timetable */}
      <section className="pm-card p-6 sm:p-8 space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-5 border-b border-border">
          <div>
            <div className="flex items-center gap-2 text-xs font-semibold text-brand-700">
              <CalendarDays className="w-4 h-4" aria-hidden="true" />
              <span>{lang === 'hi' ? 'लाइव साप्ताहिक समय-सारिणी' : 'Live Weekly Class Timetable'}</span>
            </div>
            <h2 className="mt-1 font-display text-2xl font-bold text-navy-950">
              {lang === 'hi' ? 'कक्षा के अनुसार समय-सारिणी देखें' : 'View Schedule by Class'}
            </h2>
          </div>

          <div className="w-full sm:w-72">
            <label htmlFor="public-timetable-class" className="pm-label">
              {lang === 'hi' ? 'कक्षा चुनें' : 'Select Class'}
            </label>
            <select
              id="public-timetable-class"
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
          <div className="py-10 flex items-center justify-center gap-2 text-sm text-fg-muted">
            <Loader2 className="w-4 h-4 animate-spin text-navy-700" />
            <span>{lang === 'hi' ? 'समय-सारिणी लोड हो रही है...' : 'Loading class schedule...'}</span>
          </div>
        ) : lessons.length === 0 ? (
          <div className="pm-empty bg-surface-muted rounded-control border border-border">
            <span className="pm-empty-icon">
              <Clock className="w-5 h-5" aria-hidden="true" />
            </span>
            <p className="text-sm font-semibold text-navy-950">
              {lang === 'hi'
                ? `${activeClass} की समय-सारिणी अभी प्रकाशित नहीं की गई है।`
                : `The weekly timetable for ${activeClass} has not been published yet.`}
            </p>
            <p className="text-xs text-fg-muted max-w-md">
              {lang === 'hi'
                ? 'शिक्षक या प्रधानाचार्य डैशबोर्ड से पीरियड्स जोड़ते ही वे यहाँ तुरंत दिखाई देंगे।'
                : 'Once teachers or the administration publish periods from the dashboard, they appear here automatically.'}
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {LESSON_DAY_ORDER.map((day) => {
              const dayLessons = lessonsByDay.get(day) ?? [];
              if (dayLessons.length === 0) return null;
              return (
                <div
                  key={day}
                  className="rounded-control border border-border bg-surface-muted p-4 space-y-3"
                >
                  <h3 className="text-sm font-bold text-navy-950 pb-2 border-b border-border">
                    {lang === 'hi' ? LESSON_DAY_LABELS[day].hi : LESSON_DAY_LABELS[day].en}
                  </h3>
                  <ul className="space-y-2.5">
                    {dayLessons.map((lesson) => (
                      <li key={lesson.id} className="text-xs space-y-0.5">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-semibold text-fg">{lesson.subject}</span>
                          <span className="font-mono text-fg-faint tabular-nums">
                            {lesson.startTime}–{lesson.endTime}
                          </span>
                        </div>
                        <div className="text-fg-muted">
                          {lesson.teacherName ?? (lang === 'hi' ? 'विषय शिक्षक' : 'Subject Faculty')}
                          {lesson.room ? ` · ${lesson.room}` : ''}
                        </div>
                      </li>
                    ))}
                  </ul>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Public Student Exam Result Lookup */}
      <section className="pm-card p-6 sm:p-8 space-y-6">
        <div className="max-w-2xl">
          <div className="flex items-center gap-2 text-xs font-semibold text-brand-700">
            <Award className="w-4 h-4" aria-hidden="true" />
            <span>{lang === 'hi' ? 'अभिभावक एवं छात्र परीक्षा परिणाम' : 'Verified Student Report Card'}</span>
          </div>
          <h2 className="mt-1 font-display text-2xl font-bold text-navy-950">
            {lang === 'hi' ? 'एडमिशन नंबर से परीक्षा परिणाम देखें' : 'Check Exam Results by Admission Number'}
          </h2>
          <p className="mt-1.5 text-sm text-fg-muted">
            {lang === 'hi'
              ? 'गोपनीयता के लिए छात्र का एडमिशन नंबर और विद्यालय में दर्ज 10 अंकों का अभिभावक मोबाइल नंबर दोनों दर्ज करें।'
              : 'Enter the student admission number and the registered 10-digit parent mobile number to view published results.'}
          </p>
        </div>

        <form onSubmit={handleLookupResult} className="grid grid-cols-1 md:grid-cols-12 gap-4 items-end">
          <div className="md:col-span-5">
            <label htmlFor="result-admission-no" className="pm-label">
              {lang === 'hi' ? 'एडमिशन नंबर (Admission No.)' : 'Admission Number'}
            </label>
            <input
              id="result-admission-no"
              type="text"
              value={admissionNo}
              onChange={(e) => setAdmissionNo(e.target.value)}
              placeholder={lang === 'hi' ? 'उदा. ADM-2026-001' : 'e.g. ADM-2026-001'}
              className="pm-input font-mono"
            />
          </div>
          <div className="md:col-span-4">
            <label htmlFor="result-parent-phone" className="pm-label">
              {lang === 'hi' ? 'पंजीकृत मोबाइल नंबर' : 'Registered Phone Number'}
            </label>
            <input
              id="result-parent-phone"
              type="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder={lang === 'hi' ? '10 अंकों का फ़ोन नंबर' : '10-digit mobile number'}
              className="pm-input font-mono"
            />
          </div>
          <div className="md:col-span-3">
            <button
              type="submit"
              disabled={resultLoading}
              className="pm-btn-primary w-full cursor-pointer"
            >
              {resultLoading ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Search className="w-4 h-4" />
              )}
              <span>{lang === 'hi' ? 'परिणाम देखें' : 'View Results'}</span>
            </button>
          </div>
        </form>

        {resultError && (
          <div role="alert" className="pm-alert-error">
            {resultError}
          </div>
        )}

        {resultData && (
          <div className="rounded-control border border-border bg-surface-muted p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-border">
              <div>
                <p className="font-mono text-xs text-fg-muted">{resultData.admissionNo}</p>
                <h3 className="font-display text-xl font-bold text-navy-950">
                  {resultData.studentName}
                </h3>
                <p className="text-xs text-fg-muted">{resultData.className}</p>
              </div>
              <div className="flex items-center gap-6 text-right tabular-nums">
                <div>
                  <p className="text-xs text-fg-muted">{lang === 'hi' ? 'प्रतिशत' : 'Percentage'}</p>
                  <p className="font-mono text-xl font-bold text-navy-950">
                    {resultData.summary.percentage}%
                  </p>
                </div>
                <div>
                  <p className="text-xs text-fg-muted">{lang === 'hi' ? 'ग्रेड' : 'Grade'}</p>
                  <p className="font-mono text-xl font-bold text-brand-700">
                    {resultData.summary.grade}
                  </p>
                </div>
              </div>
            </div>

            {resultData.results.length === 0 ? (
              <p className="text-sm text-fg-muted">
                {lang === 'hi'
                  ? 'इस छात्र के लिए अभी कोई परीक्षा परिणाम अपलोड नहीं किया गया है।'
                  : 'No exam scores have been published for this student yet.'}
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="pm-table w-full text-left text-sm">
                  <thead>
                    <tr className="border-b border-border text-xs text-fg-muted">
                      <th className="py-2 pr-4 font-semibold">{lang === 'hi' ? 'परीक्षा' : 'Exam'}</th>
                      <th className="py-2 pr-4 font-semibold">{lang === 'hi' ? 'विषय' : 'Subject'}</th>
                      <th className="py-2 pr-4 text-right font-semibold">{lang === 'hi' ? 'प्राप्तांक' : 'Marks'}</th>
                      <th className="py-2 text-right font-semibold">{lang === 'hi' ? 'ग्रेड' : 'Grade'}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {resultData.results.map((row) => (
                      <tr key={row.id}>
                        <td className="py-2.5 pr-4 font-medium text-fg">{row.examName}</td>
                        <td className="py-2.5 pr-4 text-fg-muted">{row.subject}</td>
                        <td className="py-2.5 pr-4 text-right font-mono tabular-nums">
                          {row.marksObtained} / {row.maxMarks}
                        </td>
                        <td className="py-2.5 text-right font-mono font-semibold text-navy-900">
                          {row.grade}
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
    </div>
  );
}
