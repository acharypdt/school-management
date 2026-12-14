'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { ClipboardList, Loader2, Pencil, Plus, Save, Search, Trash2, X } from 'lucide-react';
import {
  EXAM_TYPE_LABELS,
  EXAM_TYPE_ORDER,
  toDateKey,
  type ExamType,
  type PublicSchool,
  type SchoolExam,
} from '@pragya/shared';
import { LanguageMode } from '../lib/i18n';
import { schoolLabel } from '../lib/app-config';
import {
  ApiError,
  createExam,
  deleteExam,
  listExams,
  updateExam,
} from '../lib/api-client';
import { AdminAuthGate } from './admin-auth-gate';

interface ExamsPanelProps {
  school: PublicSchool;
  authenticatedSchoolSubdomain: string | null;
  lang: LanguageMode;
  onLoginAdmin: (email: string, password: string) => Promise<boolean>;
}

interface ExamFormValues {
  title: string;
  examType: ExamType;
  className: string; // '' = saari kakshayein
  term: string;
  examDate: string;
  maxMarks: string;
  notes: string;
}

const emptyForm: ExamFormValues = {
  title: '',
  examType: 'EXAM',
  className: '',
  term: '',
  examDate: '',
  maxMarks: '100',
  notes: '',
};

export function ExamsPanel({
  school,
  authenticatedSchoolSubdomain,
  lang,
  onLoginAdmin,
}: ExamsPanelProps) {
  const isAuthenticated = authenticatedSchoolSubdomain === school.subdomain;

  const [exams, setExams] = useState<SchoolExam[]>([]);
  const [totalCount, setTotalCount] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [searchQuery, setSearchQuery] = useState('');
  const [typeFilter, setTypeFilter] = useState('ALL');
  const [classFilter, setClassFilter] = useState('ALL');

  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState<SchoolExam | null>(null);
  const [form, setForm] = useState<ExamFormValues>(emptyForm);
  const [saving, setSaving] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const fetchList = useCallback(async () => {
    try {
      const response = await listExams({
        examType: typeFilter,
        className: classFilter,
        searchQuery: searchQuery.trim() || undefined,
        limit: 50,
        offset: 0,
      });
      setExams(response.exams);
      setTotalCount(response.totalCount);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'परीक्षा सूची लोड नहीं हो सकी।');
    } finally {
      setLoading(false);
    }
  }, [typeFilter, classFilter, searchQuery]);

  useEffect(() => {
    if (!isAuthenticated) return;
    let cancelled = false;
    void (async () => {
      setLoading(true);
      try {
        const response = await listExams({
          examType: typeFilter,
          className: classFilter,
          searchQuery: searchQuery.trim() || undefined,
          limit: 50,
          offset: 0,
        });
        if (!cancelled) {
          setExams(response.exams);
          setTotalCount(response.totalCount);
          setError(null);
        }
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'परीक्षा सूची लोड नहीं हो सकी।');
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [isAuthenticated, typeFilter, classFilter, searchQuery]);

  const openCreate = () => {
    setEditing(null);
    setForm(emptyForm);
    setShowForm((previous) => !previous);
  };

  const openEdit = (exam: SchoolExam) => {
    setEditing(exam);
    setForm({
      title: exam.title,
      examType: exam.examType,
      className: exam.className ?? '',
      term: exam.term,
      examDate: exam.examDate ?? '',
      maxMarks: String(exam.maxMarks),
      notes: exam.notes,
    });
    setShowForm(true);
  };

  const handleSave = async (event: React.FormEvent) => {
    event.preventDefault();
    setError(null);
    setNotice(null);
    setSaving(true);
    const payload = {
      title: form.title,
      examType: form.examType,
      className: form.className || null,
      term: form.term,
      examDate: form.examDate || null,
      maxMarks: Number(form.maxMarks),
      notes: form.notes,
    };
    try {
      if (editing) {
        await updateExam(editing.id, { ...payload, expectedVersion: editing.version });
        setNotice('परीक्षा अपडेट हो गई।');
      } else {
        await createExam(payload);
        setNotice('परीक्षा बन गई। अब छात्रों के परिणाम इस परीक्षा से जोड़ें।');
      }
      setShowForm(false);
      setEditing(null);
      setForm(emptyForm);
      await fetchList();
    } catch (err) {
      if (err instanceof ApiError && err.code === 'EXAM_CONFLICT') {
        setError('यह परीक्षा अभी किसी और ने बदल दी थी। सूची ताज़ा लोड हो गई है — कृपया फिर से बदलें।');
        setShowForm(false);
        setEditing(null);
        setForm(emptyForm);
        await fetchList();
      } else {
        setError(err instanceof Error ? err.message : 'परीक्षा सेव नहीं हो सकी।');
      }
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (exam: SchoolExam) => {
    if (!window.confirm(`"${exam.title}" हटाएं? छात्रों के परिणामों का लिंक हट जाएगा (परिणाम व अंक रहेंगे)।`)) {
      return;
    }
    setError(null);
    setNotice(null);
    setDeletingId(exam.id);
    try {
      await deleteExam(exam.id);
      setNotice('परीक्षा हटा दी गई।');
      await fetchList();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'परीक्षा हटाई नहीं जा सकी।');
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

  const setField = <K extends keyof ExamFormValues>(key: K, value: ExamFormValues[K]) =>
    setForm((previous) => ({ ...previous, [key]: value }));

  return (
    <div className="space-y-6">
      <div className="pm-card p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-h2 sm:text-h1 font-bold text-navy-950 flex items-center gap-2">
            <ClipboardList className="w-6 h-6 text-rose-700" aria-hidden="true" />
            परीक्षा व असाइनमेंट (Exams)
          </h1>
          <div className="text-caption text-fg-muted mt-0.5 font-mono">
            सबडोमेन: {schoolLabel(school.subdomain)} · कुल परीक्षाएं: {totalCount}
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
          <span>{showForm && !editing ? 'फॉर्म बंद करें' : 'नई परीक्षा बनाएं'}</span>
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
            {editing ? 'परीक्षा बदलें' : 'नई परीक्षा / असाइनमेंट'}
          </h2>
          <div>
            <label className="pm-label" htmlFor="exam-title">
              शीर्षक (Title) <span className="text-danger-600" aria-hidden="true">*</span>
            </label>
            <input
              id="exam-title"
              type="text"
              required
              value={form.title}
              onChange={(e) => setField('title', e.target.value)}
              placeholder="उदा. Half Yearly Exam"
              className="pm-input"
            />
          </div>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="pm-label" htmlFor="exam-type">
                प्रकार (Type)
              </label>
              <select
                id="exam-type"
                value={form.examType}
                onChange={(e) => setField('examType', e.target.value as ExamType)}
                className="pm-input"
              >
                {EXAM_TYPE_ORDER.map((type) => (
                  <option key={type} value={type}>
                    {EXAM_TYPE_LABELS[type].bilingual}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="pm-label" htmlFor="exam-class">
                कक्षा (खाली = सभी कक्षाएं)
              </label>
              <select
                id="exam-class"
                value={form.className}
                onChange={(e) => setField('className', e.target.value)}
                className="pm-input"
              >
                <option value="">सभी कक्षाएं (All Classes)</option>
                {school.classes.map((cls) => (
                  <option key={cls} value={cls}>
                    {cls}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="pm-label" htmlFor="exam-term">
                टर्म (Term)
              </label>
              <input
                id="exam-term"
                type="text"
                value={form.term}
                onChange={(e) => setField('term', e.target.value)}
                placeholder="उदा. Term 1"
                className="pm-input"
              />
            </div>
            <div>
              <label className="pm-label" htmlFor="exam-date">
                तिथि (Date)
              </label>
              <input
                id="exam-date"
                type="date"
                value={form.examDate}
                onChange={(e) => setField('examDate', e.target.value)}
                className="pm-input"
              />
            </div>
            <div>
              <label className="pm-label" htmlFor="exam-max-marks">
                पूर्णांक (Max Marks)
              </label>
              <input
                id="exam-max-marks"
                type="number"
                required
                min={1}
                value={form.maxMarks}
                onChange={(e) => setField('maxMarks', e.target.value)}
                className="pm-input font-mono tabular-nums"
              />
            </div>
          </div>
          <div>
            <label className="pm-label" htmlFor="exam-notes">
              नोट (Notes)
            </label>
            <textarea
              id="exam-notes"
              rows={2}
              value={form.notes}
              onChange={(e) => setField('notes', e.target.value)}
              className="pm-input"
            />
          </div>
          <div className="flex items-center gap-3 pt-1">
            <button type="submit" disabled={saving} className="pm-btn-amber px-5 cursor-pointer">
              {saving ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Save className="w-4 h-4" aria-hidden="true" />
              )}
              <span>{saving ? 'सेव हो रहा है...' : editing ? 'बदलाव सेव करें' : 'परीक्षा बनाएं'}</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setShowForm(false);
                setEditing(null);
                setForm(emptyForm);
              }}
              className="pm-btn-ghost px-4 cursor-pointer"
            >
              रद्द करें
            </button>
          </div>
        </form>
      )}

      {/* Filters */}
      <div className="pm-card p-5">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
          <div className="md:col-span-5">
            <label className="pm-label" htmlFor="exam-search">
              खोजें (शीर्षक)
            </label>
            <div className="relative">
              <Search aria-hidden="true" className="w-4 h-4 text-fg-muted absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                id="exam-search"
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="परीक्षा का नाम खोजें..."
                className="pm-input pl-11"
              />
            </div>
          </div>
          <div className="md:col-span-4">
            <label className="pm-label" htmlFor="exam-type-filter">
              प्रकार के अनुसार फ़िल्टर
            </label>
            <select
              id="exam-type-filter"
              value={typeFilter}
              onChange={(e) => setTypeFilter(e.target.value)}
              className="pm-input"
            >
              <option value="ALL">सभी प्रकार (All Types)</option>
              {EXAM_TYPE_ORDER.map((type) => (
                <option key={type} value={type}>
                  {EXAM_TYPE_LABELS[type].bilingual}
                </option>
              ))}
            </select>
          </div>
          <div className="md:col-span-3">
            <label className="pm-label" htmlFor="exam-class-filter">
              कक्षा के अनुसार फ़िल्टर
            </label>
            <select
              id="exam-class-filter"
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
        </div>
      </div>

      {/* List */}
      <div className="pm-card overflow-hidden">
        <div className="px-5 py-3.5 border-b border-border flex items-center justify-between">
          <div className="text-sm font-bold text-fg">सभी परीक्षाएं ({exams.length} / {totalCount})</div>
          <div className="text-xs text-fg-muted font-mono">टेनेंट: {school.subdomain}</div>
        </div>

        {loading ? (
          <div className="p-10 flex items-center justify-center gap-2 text-fg-muted text-small">
            <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
            <span>परीक्षा सूची लोड हो रही है...</span>
          </div>
        ) : exams.length === 0 ? (
          <div className="pm-empty">
            <span className="pm-empty-icon" aria-hidden="true">
              <ClipboardList className="w-6 h-6" aria-hidden="true" />
            </span>
            <p className="text-small font-medium text-fg-muted">अभी कोई परीक्षा नहीं बनी है।</p>
            <p className="text-small text-fg-muted mt-1">
              पहली परीक्षा बनाएं — छात्रों के परिणाम उसी से जुड़ेंगे।
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="pm-table w-full min-w-[720px] text-left border-collapse">
              <thead>
                <tr className="border-b border-border bg-navy-50 text-caption font-semibold text-fg-muted">
                  <th className="py-3 px-4">शीर्षक</th>
                  <th className="py-3 px-4">प्रकार</th>
                  <th className="py-3 px-4">कक्षा</th>
                  <th className="py-3 px-4">टर्म</th>
                  <th className="py-3 px-4">तिथि</th>
                  <th className="py-3 px-4">पूर्णांक</th>
                  <th className="py-3 px-4">कार्रवाई</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border text-xs">
                {exams.map((exam) => (
                  <tr key={exam.id} className="align-top">
                    <td className="py-3.5 px-4 font-bold text-fg text-sm">{exam.title}</td>
                    <td className="py-3.5 px-4 whitespace-nowrap">
                      <span
                        className={`inline-flex rounded-full px-2.5 py-1 text-xs font-semibold ${
                          exam.examType === 'EXAM'
                            ? 'bg-navy-100 text-navy-800'
                            : 'bg-warning-100 text-warning-800'
                        }`}
                      >
                        {EXAM_TYPE_LABELS[exam.examType][lang]}
                      </span>
                    </td>
                    <td className="py-3.5 px-4 font-medium text-fg whitespace-nowrap">
                      {exam.className ?? 'सभी कक्षाएं'}
                    </td>
                    <td className="py-3.5 px-4 text-fg">{exam.term || '—'}</td>
                    <td className="py-3.5 px-4 font-mono tabular-nums text-fg whitespace-nowrap">
                      {exam.examDate ? toDateKey(exam.examDate) : '—'}
                    </td>
                    <td className="py-3.5 px-4 font-mono tabular-nums text-fg">{exam.maxMarks}</td>
                    <td className="py-3.5 px-4 whitespace-nowrap">
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => openEdit(exam)}
                          className="pm-btn-ghost min-h-11 px-2.5 cursor-pointer"
                          aria-label={`${exam.title} बदलें`}
                        >
                          <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          disabled={deletingId === exam.id}
                          onClick={() => void handleDelete(exam)}
                          className="pm-btn-ghost min-h-11 px-2.5 cursor-pointer"
                          aria-label={`${exam.title} हटाएं`}
                        >
                          {deletingId === exam.id ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <Trash2 className="w-3.5 h-3.5 text-danger-700" aria-hidden="true" />
                          )}
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
