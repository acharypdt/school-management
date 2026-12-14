'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  Award,
  GraduationCap,
  Loader2,
  Pencil,
  Plus,
  Save,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import {
  STUDENT_STATUS_LABELS,
  STUDENT_STATUS_ORDER,
  type PublicSchool,
  type SchoolStudent,
  type StudentResult,
  type StudentStatus,
} from '@pragya/shared';
import { LanguageMode } from '../lib/i18n';
import { schoolLabel } from '../lib/app-config';
import {
  ApiError,
  createStudent,
  createStudentResult,
  deleteStudentResult,
  getStudent,
  listStudentResults,
  listStudents,
  updateStudent,
  updateStudentResult,
} from '../lib/api-client';
import { AdminAuthGate } from './admin-auth-gate';

interface StudentsPanelProps {
  school: PublicSchool;
  authenticatedSchoolSubdomain: string | null;
  lang: LanguageMode;
  onLoginAdmin: (email: string, password: string) => Promise<boolean>;
}

interface StudentFormValues {
  admissionNo: string;
  studentName: string;
  parentName: string;
  phone: string;
  className: string;
  status: StudentStatus;
  dateOfBirth: string;
  gender: '' | 'MALE' | 'FEMALE';
  address: string;
  bloodGroup: string;
  notes: string;
}

const PAGE_SIZE = 50;

function emptyForm(school: PublicSchool): StudentFormValues {
  return {
    admissionNo: '',
    studentName: '',
    parentName: '',
    phone: '',
    className: school.classes[0] ?? '',
    status: 'ACTIVE',
    dateOfBirth: '',
    gender: '',
    address: '',
    bloodGroup: '',
    notes: '',
  };
}

function formFromStudent(student: SchoolStudent): StudentFormValues {
  return {
    admissionNo: student.admissionNo,
    studentName: student.studentName,
    parentName: student.parentName,
    phone: student.phone,
    className: student.className,
    status: student.status,
    dateOfBirth: student.dateOfBirth ?? '',
    gender: student.gender ?? '',
    address: student.address,
    bloodGroup: student.bloodGroup ?? '',
    notes: student.notes,
  };
}

function statusBadgeClass(status: StudentStatus): string {
  if (status === 'ACTIVE') return 'bg-success-100 text-success-800';
  if (status === 'GRADUATED') return 'bg-brand-100 text-brand-800';
  return 'bg-rose-100 text-rose-800';
}

function gradeBadgeClass(grade: StudentResult['grade']): string {
  if (grade === 'A1' || grade === 'A2') return 'bg-success-100 text-success-800';
  if (grade === 'B1' || grade === 'B2') return 'bg-violet-100 text-violet-800';
  if (grade === 'C1' || grade === 'C2') return 'bg-warning-100 text-warning-800';
  return 'bg-danger-100 text-danger-800';
}

export function StudentsPanel({
  school,
  authenticatedSchoolSubdomain,
  lang,
  onLoginAdmin,
}: StudentsPanelProps) {
  const isAuthenticated = authenticatedSchoolSubdomain === school.subdomain;

  const [students, setStudents] = useState<SchoolStudent[]>([]);
  const [totalCount, setTotalCount] = useState(0);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [searchQuery, setSearchQuery] = useState('');
  const [classFilter, setClassFilter] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState('ALL');

  const [showCreate, setShowCreate] = useState(false);
  const [form, setForm] = useState<StudentFormValues>(() => emptyForm(school));
  const [saving, setSaving] = useState(false);

  const [selected, setSelected] = useState<SchoolStudent | null>(null);
  const [editForm, setEditForm] = useState<StudentFormValues | null>(null);

  const fetchPage = useCallback(
    async (offset: number, append: boolean) => {
      try {
        const response = await listStudents({
          className: classFilter,
          status: statusFilter,
          searchQuery: searchQuery.trim() || undefined,
          limit: PAGE_SIZE,
          offset,
        });
        setStudents((previous) =>
          append ? [...previous, ...response.students] : response.students
        );
        setTotalCount(response.totalCount);
        setHasMore(response.hasMore);
        return response;
      } catch (err) {
        setError(err instanceof Error ? err.message : 'छात्र सूची लोड नहीं हो सकी।');
        return null;
      }
    },
    [classFilter, statusFilter, searchQuery]
  );

  useEffect(() => {
    if (!isAuthenticated) return;
    let cancelled = false;
    void (async () => {
      setLoading(true);
      setError(null);
      try {
        const response = await listStudents({
          className: classFilter,
          status: statusFilter,
          searchQuery: searchQuery.trim() || undefined,
          limit: PAGE_SIZE,
          offset: 0,
        });
        if (cancelled) return;
        setStudents(response.students);
        setTotalCount(response.totalCount);
        setHasMore(response.hasMore);
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'छात्र सूची लोड नहीं हो सकी।');
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [isAuthenticated, classFilter, statusFilter, searchQuery]);

  const handleLoadMore = async () => {
    setLoadingMore(true);
    await fetchPage(students.length, true);
    setLoadingMore(false);
  };

  const replaceStudent = (updated: SchoolStudent) => {
    setStudents((previous) =>
      previous.map((student) => (student.id === updated.id ? updated : student))
    );
    if (selected?.id === updated.id) {
      setSelected(updated);
      setEditForm(formFromStudent(updated));
    }
  };

  const handleCreate = async (event: React.FormEvent) => {
    event.preventDefault();
    setError(null);
    setNotice(null);
    setSaving(true);
    try {
      const created = await createStudent({
        admissionNo: form.admissionNo.trim() || undefined,
        studentName: form.studentName,
        parentName: form.parentName,
        phone: form.phone,
        className: form.className,
        status: form.status,
        dateOfBirth: form.dateOfBirth || null,
        gender: form.gender || null,
        address: form.address,
        bloodGroup: form.bloodGroup.trim() || null,
        notes: form.notes,
      });
      setShowCreate(false);
      setForm(emptyForm(school));
      setNotice(`छात्र जोड़ा गया · ${created.admissionNo}`);
      setSelected(created);
      setEditForm(formFromStudent(created));
      await fetchPage(0, false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'छात्र नहीं जोड़ा जा सका।');
    } finally {
      setSaving(false);
    }
  };

  const handleSaveEdit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!selected || !editForm) return;
    setError(null);
    setNotice(null);
    setSaving(true);
    try {
      const updated = await updateStudent(selected.id, {
        studentName: editForm.studentName,
        parentName: editForm.parentName,
        phone: editForm.phone,
        className: editForm.className,
        status: editForm.status,
        dateOfBirth: editForm.dateOfBirth || null,
        gender: editForm.gender || null,
        address: editForm.address,
        bloodGroup: editForm.bloodGroup.trim() || null,
        notes: editForm.notes,
        expectedVersion: selected.version,
      });
      replaceStudent(updated);
      setNotice('छात्र रिकॉर्ड सेव हो गया।');
    } catch (err) {
      if (err instanceof ApiError && err.code === 'STUDENT_CONFLICT') {
        // Kisi aur ne beech me badal diya — taaza record lao aur dubara save karne ko bolo.
        try {
          const fresh = await getStudent(selected.id);
          replaceStudent(fresh);
        } catch {
          // ignore — neeche error dikhega hi
        }
        setError('यह रिकॉर्ड अभी किसी और ने बदल दिया था। ताज़ा जानकारी लोड हो गई है — कृपया फिर से सेव करें।');
      } else {
        setError(err instanceof Error ? err.message : 'रिकॉर्ड सेव नहीं हो सका।');
      }
    } finally {
      setSaving(false);
    }
  };

  const openStudent = (student: SchoolStudent) => {
    setSelected(student);
    setEditForm(formFromStudent(student));
    setError(null);
    setNotice(null);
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

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="pm-card p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-h2 sm:text-h1 font-bold text-navy-950 flex items-center gap-2">
            <GraduationCap className="w-6 h-6 text-teal-700" aria-hidden="true" />
            छात्र (Students)
          </h1>
          <div className="text-caption text-fg-muted mt-0.5 font-mono">
            सबडोमेन: {schoolLabel(school.subdomain)} · कुल छात्र: {totalCount}
          </div>
        </div>
        <button
          type="button"
          onClick={() => {
            setForm(emptyForm(school));
            setShowCreate((previous) => !previous);
          }}
          className="pm-btn-primary px-4 whitespace-nowrap cursor-pointer"
        >
          <Plus className="w-4 h-4" aria-hidden="true" />
          <span>{showCreate ? 'फॉर्म बंद करें' : 'नया छात्र जोड़ें'}</span>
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

      {/* Create form */}
      {showCreate && (
        <form onSubmit={handleCreate} className="pm-card pm-rise p-6 space-y-4">
          <h2 className="font-display text-h2 font-bold text-navy-950">नया छात्र जोड़ें</h2>
          <StudentFields
            school={school}
            values={form}
            onChange={setForm}
            showAdmissionNo
          />
          <div className="flex items-center gap-3 pt-1">
            <button type="submit" disabled={saving} className="pm-btn-amber px-5 cursor-pointer">
              {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" aria-hidden="true" />}
              <span>{saving ? 'जोड़ा जा रहा है...' : 'छात्र जोड़ें'}</span>
            </button>
            <button
              type="button"
              onClick={() => setShowCreate(false)}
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
            <label className="pm-label" htmlFor="student-search">
              खोजें (नाम, फ़ोन, एडमिशन नंबर)
            </label>
            <div className="relative">
              <Search aria-hidden="true" className="w-4 h-4 text-fg-muted absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                id="student-search"
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="छात्र का नाम, फ़ोन या एडमिशन नंबर से खोजें..."
                className="pm-input pl-11"
              />
            </div>
          </div>
          <div className="md:col-span-4">
            <label className="pm-label" htmlFor="student-class-filter">
              कक्षा के अनुसार फ़िल्टर
            </label>
            <select
              id="student-class-filter"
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
          <div className="md:col-span-3">
            <label className="pm-label" htmlFor="student-status-filter">
              स्टेटस के अनुसार फ़िल्टर
            </label>
            <select
              id="student-status-filter"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="pm-input"
            >
              <option value="ALL">सभी स्टेटस (All Statuses)</option>
              {STUDENT_STATUS_ORDER.map((status) => (
                <option key={status} value={status}>
                  {STUDENT_STATUS_LABELS[status].bilingual}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {/* List */}
      <div className="pm-card overflow-hidden">
        <div className="px-5 py-3.5 border-b border-border flex items-center justify-between">
          <div className="text-sm font-bold text-fg">
            सभी छात्र ({students.length} / {totalCount})
          </div>
          <div className="text-xs text-fg-muted font-mono">टेनेंट: {school.subdomain}</div>
        </div>

        {loading ? (
          <div className="p-10 flex items-center justify-center gap-2 text-fg-muted text-small">
            <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
            <span>छात्र सूची लोड हो रही है...</span>
          </div>
        ) : students.length === 0 ? (
          <div className="pm-empty">
            <span className="pm-empty-icon" aria-hidden="true">
              <GraduationCap className="w-6 h-6" aria-hidden="true" />
            </span>
            <p className="text-small font-medium text-fg-muted">
              अभी कोई छात्र रिकॉर्ड नहीं है।
            </p>
            <p className="text-small text-fg-muted mt-1">
              नया छात्र जोड़ें, या एडमिशन लीड डैशबोर्ड से किसी लीड को छात्र में बदलें।
            </p>
          </div>
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="pm-table w-full min-w-[720px] text-left border-collapse">
                <thead>
                  <tr className="border-b border-border bg-navy-50 text-caption font-semibold text-fg-muted">
                    <th className="py-3 px-4">एडमिशन नंबर</th>
                    <th className="py-3 px-4">छात्र और अभिभावक</th>
                    <th className="py-3 px-4">फ़ोन</th>
                    <th className="py-3 px-4">कक्षा</th>
                    <th className="py-3 px-4">स्टेटस</th>
                    <th className="py-3 px-4">कार्रवाई</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border text-xs">
                  {students.map((student) => (
                    <tr
                      key={student.id}
                      className={`align-top ${
                        selected?.id === student.id ? 'bg-brand-50' : ''
                      }`}
                    >
                      <td className="py-3.5 px-4 font-mono tabular-nums whitespace-nowrap">
                        <div className="font-bold text-fg">{student.admissionNo}</div>
                        {student.referenceNumber && (
                          <div className="text-fg-muted mt-0.5">{student.referenceNumber}</div>
                        )}
                      </td>
                      <td className="py-3.5 px-4">
                        <div className="font-bold text-fg text-sm">{student.studentName}</div>
                        {student.parentName && (
                          <div className="text-fg-muted mt-0.5">
                            अभिभावक: {student.parentName}
                          </div>
                        )}
                      </td>
                      <td className="py-3.5 px-4 font-mono tabular-nums whitespace-nowrap text-fg">
                        {student.phone}
                      </td>
                      <td className="py-3.5 px-4 font-medium text-fg whitespace-nowrap">
                        {student.className}
                      </td>
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <span
                          className={`inline-flex items-center rounded-full px-2.5 py-1 text-xs font-semibold ${statusBadgeClass(student.status)}`}
                        >
                          {STUDENT_STATUS_LABELS[student.status][lang]}
                        </span>
                      </td>
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => openStudent(student)}
                          className="pm-btn-ghost min-h-11 px-3 cursor-pointer"
                        >
                          <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>विवरण व परिणाम</span>
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {hasMore && (
              <div className="px-5 py-4 border-t border-navy-100 bg-navy-50/60 flex items-center justify-between gap-3">
                <p className="text-xs text-fg-muted">
                  {students.length} छात्र लोड हैं — बाकी देखने के लिए और लोड करें।
                </p>
                <button
                  type="button"
                  onClick={() => void handleLoadMore()}
                  disabled={loadingMore}
                  className="pm-btn-primary px-4 cursor-pointer"
                >
                  {loadingMore ? 'लोड हो रहा है...' : 'और लोड करें'}
                </button>
              </div>
            )}
          </>
        )}
      </div>

      {/* Detail / edit + results */}
      {selected && editForm && (
        <div className="space-y-6">
          <form onSubmit={handleSaveEdit} className="pm-card pm-rise p-6 space-y-4">
            <div className="flex items-center justify-between gap-3">
              <h2 className="font-display text-h2 font-bold text-navy-950">
                {selected.studentName}
                <span className="ml-2 font-mono text-small font-semibold text-fg-muted">
                  {selected.admissionNo}
                </span>
              </h2>
              <button
                type="button"
                onClick={() => setSelected(null)}
                className="pm-btn-ghost min-h-11 px-3 cursor-pointer"
                aria-label="विवरण बंद करें"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
            <StudentFields school={school} values={editForm} onChange={setEditForm} />
            <button type="submit" disabled={saving} className="pm-btn-primary px-5 cursor-pointer">
              {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" aria-hidden="true" />}
              <span>{saving ? 'सेव हो रहा है...' : 'बदलाव सेव करें'}</span>
            </button>
          </form>

          <StudentResultsSection key={selected.id} studentId={selected.id} />
        </div>
      )}
    </div>
  );
}

function StudentFields({
  school,
  values,
  onChange,
  showAdmissionNo = false,
}: {
  school: PublicSchool;
  values: StudentFormValues;
  onChange: (values: StudentFormValues) => void;
  showAdmissionNo?: boolean;
}) {
  const set = <K extends keyof StudentFormValues>(key: K, value: StudentFormValues[K]) =>
    onChange({ ...values, [key]: value });

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div>
          <label className="pm-label" htmlFor="student-name">
            छात्र का नाम (Student Name) <span className="text-danger-600" aria-hidden="true">*</span>
          </label>
          <input
            id="student-name"
            type="text"
            required
            value={values.studentName}
            onChange={(e) => set('studentName', e.target.value)}
            className="pm-input"
          />
        </div>
        <div>
          <label className="pm-label" htmlFor="student-parent-name">
            अभिभावक / पैरेंट का नाम (Parent Name)
          </label>
          <input
            id="student-parent-name"
            type="text"
            autoComplete="name"
            value={values.parentName}
            onChange={(e) => set('parentName', e.target.value)}
            className="pm-input"
          />
        </div>
        <div>
          <label className="pm-label" htmlFor="student-phone">
            मोबाइल / व्हाट्सएप नंबर (Phone) <span className="text-danger-600" aria-hidden="true">*</span>
          </label>
          <input
            id="student-phone"
            type="tel"
            required
            autoComplete="tel"
            inputMode="tel"
            value={values.phone}
            onChange={(e) => set('phone', e.target.value)}
            className="pm-input font-mono tabular-nums"
          />
        </div>
        <div>
          <label className="pm-label" htmlFor="student-class">
            कक्षा (Class) <span className="text-danger-600" aria-hidden="true">*</span>
          </label>
          <select
            id="student-class"
            value={values.className}
            onChange={(e) => set('className', e.target.value)}
            className="pm-input"
          >
            {school.classes.map((cls) => (
              <option key={cls} value={cls}>
                {cls}
              </option>
            ))}
          </select>
        </div>
        {showAdmissionNo && (
          <div>
            <label className="pm-label" htmlFor="student-admission-no">
              एडमिशन नंबर (खाली = अपने-आप बनेगा)
            </label>
            <input
              id="student-admission-no"
              type="text"
              value={values.admissionNo}
              onChange={(e) => set('admissionNo', e.target.value)}
              placeholder="उदा. ADM-001"
              className="pm-input font-mono uppercase"
            />
          </div>
        )}
        <div>
          <label className="pm-label" htmlFor="student-status">
            स्टेटस (Status)
          </label>
          <select
            id="student-status"
            value={values.status}
            onChange={(e) => set('status', e.target.value as StudentStatus)}
            className="pm-input"
          >
            {STUDENT_STATUS_ORDER.map((status) => (
              <option key={status} value={status}>
                {STUDENT_STATUS_LABELS[status].bilingual}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="pm-label" htmlFor="student-dob">
            जन्म तिथि (Date of Birth)
          </label>
          <input
            id="student-dob"
            type="date"
            value={values.dateOfBirth}
            onChange={(e) => set('dateOfBirth', e.target.value)}
            className="pm-input"
          />
        </div>
        <div>
          <label className="pm-label" htmlFor="student-gender">
            लिंग (Gender)
          </label>
          <select
            id="student-gender"
            value={values.gender}
            onChange={(e) => set('gender', e.target.value as StudentFormValues['gender'])}
            className="pm-input"
          >
            <option value="">—</option>
            <option value="MALE">लड़का (Male)</option>
            <option value="FEMALE">लड़की (Female)</option>
          </select>
        </div>
        <div>
          <label className="pm-label" htmlFor="student-blood-group">
            ब्लड ग्रुप (Blood Group)
          </label>
          <input
            id="student-blood-group"
            type="text"
            value={values.bloodGroup}
            onChange={(e) => set('bloodGroup', e.target.value)}
            placeholder="उदा. O+"
            className="pm-input font-mono uppercase"
          />
        </div>
      </div>
      <div>
        <label className="pm-label" htmlFor="student-address">
          पता (Address)
        </label>
        <input
          id="student-address"
          type="text"
          value={values.address}
          onChange={(e) => set('address', e.target.value)}
          className="pm-input"
        />
      </div>
      <div>
        <label className="pm-label" htmlFor="student-notes">
          नोट (Notes)
        </label>
        <textarea
          id="student-notes"
          rows={2}
          value={values.notes}
          onChange={(e) => set('notes', e.target.value)}
          className="pm-input"
        />
      </div>
    </div>
  );
}

interface ResultFormValues {
  subject: string;
  examName: string;
  term: string;
  marksObtained: string;
  maxMarks: string;
  notes: string;
}

const emptyResultForm: ResultFormValues = {
  subject: '',
  examName: '',
  term: '',
  marksObtained: '',
  maxMarks: '100',
  notes: '',
};

function StudentResultsSection({ studentId }: { studentId: string }) {
  const [results, setResults] = useState<StudentResult[]>([]);
  const [summary, setSummary] = useState<{
    totalObtained: number;
    totalMax: number;
    percentage: number;
    grade: StudentResult['grade'];
  } | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [form, setForm] = useState<ResultFormValues>(emptyResultForm);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const reload = useCallback(async () => {
    try {
      const data = await listStudentResults(studentId);
      setResults(data.results);
      setSummary(data.summary);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'परिणाम लोड नहीं हो सके।');
    } finally {
      setLoading(false);
    }
  }, [studentId]);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const data = await listStudentResults(studentId);
        if (!cancelled) {
          setResults(data.results);
          setSummary(data.summary);
          setError(null);
        }
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'परिणाम लोड नहीं हो सके।');
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [studentId]);

  const setField = <K extends keyof ResultFormValues>(key: K, value: string) =>
    setForm((previous) => ({ ...previous, [key]: value }));

  const handleSave = async (event: React.FormEvent) => {
    event.preventDefault();
    setError(null);
    setSaving(true);
    try {
      const payload = {
        subject: form.subject,
        examName: form.examName,
        term: form.term,
        marksObtained: Number(form.marksObtained),
        maxMarks: Number(form.maxMarks),
        notes: form.notes,
      };
      if (editingId) {
        await updateStudentResult(editingId, payload);
      } else {
        await createStudentResult(studentId, payload);
      }
      setForm(emptyResultForm);
      setEditingId(null);
      await reload();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'परिणाम सेव नहीं हो सका।');
    } finally {
      setSaving(false);
    }
  };

  const handleEdit = (result: StudentResult) => {
    setEditingId(result.id);
    setForm({
      subject: result.subject,
      examName: result.examName,
      term: result.term,
      marksObtained: String(result.marksObtained),
      maxMarks: String(result.maxMarks),
      notes: result.notes,
    });
  };

  const handleDelete = async (result: StudentResult) => {
    setError(null);
    try {
      await deleteStudentResult(result.id);
      if (editingId === result.id) {
        setEditingId(null);
        setForm(emptyResultForm);
      }
      await reload();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'परिणाम हटाया नहीं जा सका।');
    }
  };

  return (
    <div className="pm-card p-6 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h3 className="font-display text-h2 font-bold text-navy-950 flex items-center gap-2">
          <Award className="w-5 h-5 text-emerald-700" aria-hidden="true" />
          परिणाम (Results)
        </h3>
        {summary && results.length > 0 && (
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="rounded-full bg-navy-50 border border-navy-100 px-3 py-1.5 font-semibold text-navy-800">
              कुल अंक: {summary.totalObtained} / {summary.totalMax}
            </span>
            <span className="rounded-full bg-navy-50 border border-navy-100 px-3 py-1.5 font-semibold text-navy-800">
              प्रतिशत: {summary.percentage}%
            </span>
            <span
              className={`rounded-full px-3 py-1.5 font-bold ${gradeBadgeClass(summary.grade)}`}
            >
              ग्रेड: {summary.grade}
            </span>
          </div>
        )}
      </div>

      {error && (
        <div role="alert" className="pm-alert-error">
          {error}
        </div>
      )}

      {loading ? (
        <div className="py-6 flex items-center gap-2 text-fg-muted text-small">
          <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
          <span>परिणाम लोड हो रहे हैं...</span>
        </div>
      ) : results.length === 0 ? (
        <p className="text-small text-fg-muted">
          अभी इस छात्र का कोई परिणाम दर्ज नहीं है। नीचे पहला परिणाम जोड़ें।
        </p>
      ) : (
        <div className="overflow-x-auto">
          <table className="pm-table w-full min-w-[640px] text-left border-collapse">
            <thead>
              <tr className="border-b border-border bg-navy-50 text-caption font-semibold text-fg-muted">
                <th className="py-3 px-4">विषय</th>
                <th className="py-3 px-4">परीक्षा</th>
                <th className="py-3 px-4">अंक</th>
                <th className="py-3 px-4">प्रतिशत</th>
                <th className="py-3 px-4">ग्रेड</th>
                <th className="py-3 px-4">कार्रवाई</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border text-xs">
              {results.map((result) => (
                <tr key={result.id} className="align-top">
                  <td className="py-3 px-4 font-semibold text-fg">{result.subject}</td>
                  <td className="py-3 px-4 text-fg">
                    {result.examName}
                    {result.term && (
                      <span className="text-fg-muted"> · {result.term}</span>
                    )}
                    {result.notes && (
                      <div className="text-fg-muted mt-0.5">{result.notes}</div>
                    )}
                  </td>
                  <td className="py-3 px-4 font-mono tabular-nums whitespace-nowrap">
                    {result.marksObtained} / {result.maxMarks}
                  </td>
                  <td className="py-3 px-4 font-mono tabular-nums">{result.percentage}%</td>
                  <td className="py-3 px-4">
                    <span
                      className={`inline-flex rounded-full px-2.5 py-1 text-xs font-bold ${gradeBadgeClass(result.grade)}`}
                    >
                      {result.grade}
                    </span>
                  </td>
                  <td className="py-3 px-4 whitespace-nowrap">
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => handleEdit(result)}
                        className="pm-btn-ghost min-h-11 px-2.5 cursor-pointer"
                        aria-label={`${result.subject} परिणाम बदलें`}
                      >
                        <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleDelete(result)}
                        className="pm-btn-ghost min-h-11 px-2.5 cursor-pointer"
                        aria-label={`${result.subject} परिणाम हटाएं`}
                      >
                        <Trash2 className="w-3.5 h-3.5 text-danger-700" aria-hidden="true" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <form onSubmit={handleSave} className="border-t border-border pt-4 space-y-4">
        <div className="text-sm font-bold text-fg">
          {editingId ? 'परिणाम बदलें' : 'नया परिणाम जोड़ें'}
        </div>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label className="pm-label" htmlFor="result-subject">
              विषय (Subject) <span className="text-danger-600" aria-hidden="true">*</span>
            </label>
            <input
              id="result-subject"
              type="text"
              required
              value={form.subject}
              onChange={(e) => setField('subject', e.target.value)}
              placeholder="उदा. गणित (Maths)"
              className="pm-input"
            />
          </div>
          <div>
            <label className="pm-label" htmlFor="result-exam">
              परीक्षा (Exam) <span className="text-danger-600" aria-hidden="true">*</span>
            </label>
            <input
              id="result-exam"
              type="text"
              required
              value={form.examName}
              onChange={(e) => setField('examName', e.target.value)}
              placeholder="उदा. Half Yearly"
              className="pm-input"
            />
          </div>
          <div>
            <label className="pm-label" htmlFor="result-term">
              टर्म (Term)
            </label>
            <input
              id="result-term"
              type="text"
              value={form.term}
              onChange={(e) => setField('term', e.target.value)}
              placeholder="उदा. Term 1"
              className="pm-input"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="pm-label" htmlFor="result-obtained">
                प्राप्त अंक *
              </label>
              <input
                id="result-obtained"
                type="number"
                required
                min={0}
                value={form.marksObtained}
                onChange={(e) => setField('marksObtained', e.target.value)}
                className="pm-input font-mono tabular-nums"
              />
            </div>
            <div>
              <label className="pm-label" htmlFor="result-max">
                पूर्णांक *
              </label>
              <input
                id="result-max"
                type="number"
                required
                min={1}
                value={form.maxMarks}
                onChange={(e) => setField('maxMarks', e.target.value)}
                className="pm-input font-mono tabular-nums"
              />
            </div>
          </div>
          <div className="sm:col-span-2">
            <label className="pm-label" htmlFor="result-notes">
              नोट (Notes)
            </label>
            <input
              id="result-notes"
              type="text"
              value={form.notes}
              onChange={(e) => setField('notes', e.target.value)}
              className="pm-input"
            />
          </div>
        </div>
        <div className="flex items-center gap-3">
          <button type="submit" disabled={saving} className="pm-btn-primary px-5 cursor-pointer">
            {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" aria-hidden="true" />}
            <span>{saving ? 'सेव हो रहा है...' : editingId ? 'बदलाव सेव करें' : 'परिणाम जोड़ें'}</span>
          </button>
          {editingId && (
            <button
              type="button"
              onClick={() => {
                setEditingId(null);
                setForm(emptyResultForm);
              }}
              className="pm-btn-ghost px-4 cursor-pointer"
            >
              रद्द करें
            </button>
          )}
        </div>
      </form>
    </div>
  );
}
