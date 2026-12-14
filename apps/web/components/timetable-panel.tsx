'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { CalendarRange, Clock3, Loader2, Pencil, Plus, Save, Trash2, X } from 'lucide-react';
import {
  LESSON_DAY_LABELS,
  LESSON_DAY_ORDER,
  type LessonDay,
  type PublicSchool,
  type SchoolLesson,
  type SchoolStaffMember,
} from '@pragya/shared';
import { LanguageMode } from '../lib/i18n';
import { schoolLabel } from '../lib/app-config';
import {
  ApiError,
  createLesson,
  deleteLesson,
  listLessons,
  listStaff,
  updateLesson,
} from '../lib/api-client';
import { AdminAuthGate } from './admin-auth-gate';

interface TimetablePanelProps {
  school: PublicSchool;
  authenticatedSchoolSubdomain: string | null;
  lang: LanguageMode;
  onLoginAdmin: (email: string, password: string) => Promise<boolean>;
}

interface LessonFormValues {
  className: string;
  subject: string;
  teacherId: string; // '' = koi teacher nahi
  day: LessonDay;
  startTime: string;
  endTime: string;
  period: string;
  room: string;
  notes: string;
}

function emptyForm(school: PublicSchool): LessonFormValues {
  return {
    className: school.classes[0] ?? '',
    subject: '',
    teacherId: '',
    day: 'MONDAY',
    startTime: '09:00',
    endTime: '09:45',
    period: '',
    room: '',
    notes: '',
  };
}

function formFromLesson(lesson: SchoolLesson): LessonFormValues {
  return {
    className: lesson.className,
    subject: lesson.subject,
    teacherId: lesson.teacherId ?? '',
    day: lesson.day,
    startTime: lesson.startTime,
    endTime: lesson.endTime,
    period: lesson.period === null ? '' : String(lesson.period),
    room: lesson.room,
    notes: lesson.notes,
  };
}

export function TimetablePanel({
  school,
  authenticatedSchoolSubdomain,
  lang,
  onLoginAdmin,
}: TimetablePanelProps) {
  const isAuthenticated = authenticatedSchoolSubdomain === school.subdomain;

  const [lessons, setLessons] = useState<SchoolLesson[]>([]);
  const [staffById, setStaffById] = useState<Map<string, SchoolStaffMember>>(new Map());
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [classFilter, setClassFilter] = useState(school.classes[0] ?? 'ALL');
  const [dayFilter, setDayFilter] = useState('ALL');

  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState<SchoolLesson | null>(null);
  const [form, setForm] = useState<LessonFormValues>(() => emptyForm(school));
  const [saving, setSaving] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const reload = useCallback(async () => {
    try {
      const response = await listLessons({
        className: classFilter,
        day: dayFilter,
        limit: 500,
        offset: 0,
      });
      setLessons(response.lessons);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'समय-सारिणी लोड नहीं हो सकी।');
    } finally {
      setLoading(false);
    }
  }, [classFilter, dayFilter]);

  useEffect(() => {
    if (!isAuthenticated) return;
    let cancelled = false;
    void (async () => {
      setLoading(true);
      try {
        const [lessonsResponse, staffResponse] = await Promise.all([
          listLessons({ className: classFilter, day: dayFilter, limit: 500, offset: 0 }),
          listStaff({ limit: 500, offset: 0 }),
        ]);
        if (!cancelled) {
          setLessons(lessonsResponse.lessons);
          setStaffById(new Map(staffResponse.staff.map((member) => [member.id, member])));
          setError(null);
        }
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'समय-सारिणी लोड नहीं हो सकी।');
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [isAuthenticated, classFilter, dayFilter]);

  const grouped = useMemo(() => {
    const groups = new Map<LessonDay, SchoolLesson[]>();
    for (const lesson of lessons) {
      const list = groups.get(lesson.day) ?? [];
      list.push(lesson);
      groups.set(lesson.day, list);
    }
    return LESSON_DAY_ORDER.filter((day) => groups.has(day)).map((day) => ({
      day,
      lessons: groups.get(day)!,
    }));
  }, [lessons]);

  const openCreate = () => {
    setEditing(null);
    setForm(emptyForm(school));
    setShowForm((previous) => !previous);
  };

  const openEdit = (lesson: SchoolLesson) => {
    setEditing(lesson);
    setForm(formFromLesson(lesson));
    setShowForm(true);
  };

  const handleSave = async (event: React.FormEvent) => {
    event.preventDefault();
    setError(null);
    setNotice(null);
    setSaving(true);
    const payload = {
      className: form.className,
      subject: form.subject,
      teacherId: form.teacherId || null,
      day: form.day,
      startTime: form.startTime,
      endTime: form.endTime,
      period: form.period === '' ? null : Number(form.period),
      room: form.room,
      notes: form.notes,
    };
    try {
      if (editing) {
        await updateLesson(editing.id, { ...payload, expectedVersion: editing.version });
        setNotice('लेसन अपडेट हो गया।');
      } else {
        await createLesson(payload);
        setNotice('लेसन जुड़ गया।');
      }
      setShowForm(false);
      setEditing(null);
      setForm(emptyForm(school));
      await reload();
    } catch (err) {
      if (err instanceof ApiError && err.code === 'LESSON_CONFLICT') {
        setError('यह लेसन अभी किसी और ने बदल दिया था। सूची ताज़ा लोड हो गई है — कृपया फिर से बदलें।');
        setShowForm(false);
        setEditing(null);
        setForm(emptyForm(school));
        await reload();
      } else {
        setError(err instanceof Error ? err.message : 'लेसन सेव नहीं हो सका।');
      }
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (lesson: SchoolLesson) => {
    if (!window.confirm(`${lesson.subject} (${lesson.day}) हटाएं?`)) return;
    setError(null);
    setNotice(null);
    setDeletingId(lesson.id);
    try {
      await deleteLesson(lesson.id);
      setNotice('लेसन हटा दिया गया।');
      await reload();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'लेसन हटाया नहीं जा सका।');
    } finally {
      setDeletingId(null);
    }
  };

  if (!isAuthenticated) {
    return (
      <AdminAuthGate
        school={school}
        authenticatedSchoolSubdomain={authenticatedSchoolSubdomain}
        onLoginAdmin={onLoginAdmin}
        onRequestForgot={() => undefined}
      />
    );
  }

  const setField = <K extends keyof LessonFormValues>(key: K, value: LessonFormValues[K]) =>
    setForm((previous) => ({ ...previous, [key]: value }));

  return (
    <div className="space-y-6">
      <div className="pm-card p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-h2 sm:text-h1 font-bold text-navy-950 flex items-center gap-2">
            <CalendarRange className="w-6 h-6 text-violet-700" aria-hidden="true" />
            समय-सारिणी (Timetable)
          </h1>
          <div className="text-caption text-fg-muted mt-0.5 font-mono">
            सबडोमेन: {schoolLabel(school.subdomain)} · कुल लेसन: {lessons.length}
          </div>
        </div>
        <button
          type="button"
          onClick={openCreate}
          className="pm-btn-primary px-4 whitespace-nowrap cursor-pointer"
        >
          {showForm && !editing ? (
            <X className="w-4 h-4" aria-hidden="true" />
          ) : (
            <Plus className="w-4 h-4" aria-hidden="true" />
          )}
          <span>{showForm && !editing ? 'फॉर्म बंद करें' : 'नया लेसन जोड़ें'}</span>
        </button>
      </div>

      {notice && (
        <div role="status" className="pm-alert-success">
          {notice}
        </div>
      )}
      {error && (
        <div role="alert" className="pm-alert-error">
          {error}
        </div>
      )}

      {showForm && (
        <form onSubmit={handleSave} className="pm-card pm-rise p-6 space-y-4">
          <h2 className="font-display text-h2 font-bold text-navy-950">
            {editing ? 'लेसन बदलें' : 'नया लेसन जोड़ें'}
          </h2>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="pm-label" htmlFor="lesson-class">
                कक्षा (Class) <span className="text-danger-600" aria-hidden="true">*</span>
              </label>
              <select
                id="lesson-class"
                value={form.className}
                onChange={(e) => setField('className', e.target.value)}
                className="pm-input"
              >
                {school.classes.map((cls) => (
                  <option key={cls} value={cls}>
                    {cls}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="pm-label" htmlFor="lesson-subject">
                विषय (Subject) <span className="text-danger-600" aria-hidden="true">*</span>
              </label>
              <input
                id="lesson-subject"
                type="text"
                required
                value={form.subject}
                onChange={(e) => setField('subject', e.target.value)}
                placeholder="उदा. गणित (Maths)"
                className="pm-input"
              />
            </div>
            <div>
              <label className="pm-label" htmlFor="lesson-teacher">
                शिक्षक (Teacher)
              </label>
              <select
                id="lesson-teacher"
                value={form.teacherId}
                onChange={(e) => setField('teacherId', e.target.value)}
                className="pm-input"
              >
                <option value="">— कोई नहीं —</option>
                {[...staffById.values()].map((member) => (
                  <option key={member.id} value={member.id}>
                    {member.fullName} ({member.staffCode})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="pm-label" htmlFor="lesson-day">
                दिन (Day) <span className="text-danger-600" aria-hidden="true">*</span>
              </label>
              <select
                id="lesson-day"
                value={form.day}
                onChange={(e) => setField('day', e.target.value as LessonDay)}
                className="pm-input"
              >
                {LESSON_DAY_ORDER.map((day) => (
                  <option key={day} value={day}>
                    {LESSON_DAY_LABELS[day].bilingual}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="pm-label" htmlFor="lesson-start">
                शुरुआत (Start) <span className="text-danger-600" aria-hidden="true">*</span>
              </label>
              <input
                id="lesson-start"
                type="time"
                required
                value={form.startTime}
                onChange={(e) => setField('startTime', e.target.value)}
                className="pm-input font-mono tabular-nums"
              />
            </div>
            <div>
              <label className="pm-label" htmlFor="lesson-end">
                समाप्ति (End) <span className="text-danger-600" aria-hidden="true">*</span>
              </label>
              <input
                id="lesson-end"
                type="time"
                required
                value={form.endTime}
                onChange={(e) => setField('endTime', e.target.value)}
                className="pm-input font-mono tabular-nums"
              />
            </div>
            <div>
              <label className="pm-label" htmlFor="lesson-period">
                पीरियड नंबर (Period)
              </label>
              <input
                id="lesson-period"
                type="number"
                min={1}
                max={20}
                value={form.period}
                onChange={(e) => setField('period', e.target.value)}
                className="pm-input font-mono tabular-nums"
              />
            </div>
            <div>
              <label className="pm-label" htmlFor="lesson-room">
                कक्ष (Room)
              </label>
              <input
                id="lesson-room"
                type="text"
                value={form.room}
                onChange={(e) => setField('room', e.target.value)}
                placeholder="उदा. कक्ष 12"
                className="pm-input"
              />
            </div>
          </div>
          <div className="flex items-center gap-3 pt-1">
            <button type="submit" disabled={saving} className="pm-btn-amber px-5 cursor-pointer">
              {saving ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Save className="w-4 h-4" aria-hidden="true" />
              )}
              <span>{saving ? 'सेव हो रहा है...' : editing ? 'बदलाव सेव करें' : 'लेसन जोड़ें'}</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setShowForm(false);
                setEditing(null);
                setForm(emptyForm(school));
              }}
              className="pm-btn-ghost px-4 cursor-pointer"
            >
              रद्द करें
            </button>
          </div>
        </form>
      )}

      {/* Day/class week view */}
      <div className="pm-card p-5">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
          <div className="md:col-span-5">
            <label className="pm-label" htmlFor="timetable-class-filter">
              कक्षा के अनुसार
            </label>
            <select
              id="timetable-class-filter"
              value={classFilter}
              onChange={(e) => setClassFilter(e.target.value)}
              className="pm-input"
            >
              <option value="ALL">सभी कक्षाएं (All Classes)</option>
              {school.classes.map((cls) => (
                <option key={cls} value={cls}>
                  {cls}
                </option>
              ))}
            </select>
          </div>
          <div className="md:col-span-4">
            <label className="pm-label" htmlFor="timetable-day-filter">
              दिन के अनुसार
            </label>
            <select
              id="timetable-day-filter"
              value={dayFilter}
              onChange={(e) => setDayFilter(e.target.value)}
              className="pm-input"
            >
              <option value="ALL">पूरा सप्ताह (Whole Week)</option>
              {LESSON_DAY_ORDER.map((day) => (
                <option key={day} value={day}>
                  {LESSON_DAY_LABELS[day].bilingual}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {loading ? (
        <div className="pm-card p-10 flex items-center justify-center gap-2 text-fg-muted text-small">
          <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
          <span>समय-सारिणी लोड हो रही है...</span>
        </div>
      ) : grouped.length === 0 ? (
        <div className="pm-card pm-empty">
          <span className="pm-empty-icon" aria-hidden="true">
            <CalendarRange className="w-6 h-6" aria-hidden="true" />
          </span>
          <p className="text-small font-medium text-fg-muted">इस चयन के लिए कोई लेसन नहीं है।</p>
          <p className="text-small text-fg-muted mt-1">पहला लेसन जोड़कर सप्ताह की शुरुआत करें।</p>
        </div>
      ) : (
        grouped.map(({ day, lessons: dayLessons }) => (
          <section key={day} className="pm-card overflow-hidden">
            <div className="px-5 py-3 border-b border-border bg-navy-50 flex items-center justify-between">
              <h2 className="font-display text-base font-bold text-navy-950">
                {LESSON_DAY_LABELS[day][lang]}
                <span className="ml-2 text-caption font-semibold text-fg-muted">
                  {LESSON_DAY_LABELS[day].bilingual}
                </span>
              </h2>
              <span className="text-caption text-fg-muted">
                {dayLessons.length} {lang === 'hi' ? 'पीरियड' : 'periods'}
              </span>
            </div>
            <ul className="divide-y divide-border">
              {dayLessons.map((lesson) => (
                <li key={lesson.id} className="px-5 py-3.5 flex items-start gap-4">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                      <span className="inline-flex items-center gap-1 font-mono tabular-nums text-small font-semibold text-navy-800">
                        <Clock3 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                        {lesson.startTime}–{lesson.endTime}
                      </span>
                      <span className="font-bold text-fg">{lesson.subject}</span>
                      <span className="text-caption text-fg-muted">{lesson.className}</span>
                      {lesson.period !== null && (
                        <span className="rounded-full bg-navy-50 border border-navy-100 px-2 py-0.5 text-caption font-semibold text-navy-800">
                          {lang === 'hi' ? 'पीरियड' : 'Period'} {lesson.period}
                        </span>
                      )}
                      {lesson.room && (
                        <span className="text-caption text-fg-muted">{lesson.room}</span>
                      )}
                    </div>
                    <div className="mt-0.5 text-caption text-fg-muted">
                      {lesson.teacherId
                        ? (staffById.get(lesson.teacherId)?.fullName ?? 'शिक्षक नियुक्त नहीं')
                        : 'शिक्षक नियुक्त नहीं'}
                      {lesson.notes && <span> · {lesson.notes}</span>}
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => openEdit(lesson)}
                      className="pm-btn-ghost min-h-11 px-2.5 cursor-pointer"
                      aria-label={`${lesson.subject} बदलें`}
                    >
                      <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      disabled={deletingId === lesson.id}
                      onClick={() => void handleDelete(lesson)}
                      className="pm-btn-ghost min-h-11 px-2.5 cursor-pointer"
                      aria-label={`${lesson.subject} हटाएं`}
                    >
                      {deletingId === lesson.id ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Trash2 className="w-3.5 h-3.5 text-danger-700" aria-hidden="true" />
                      )}
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          </section>
        ))
      )}
    </div>
  );
}
