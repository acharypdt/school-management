'use client';

import React, { useEffect, useState } from 'react';
import { CalendarCheck, History, Loader2, Save, Trash2 } from 'lucide-react';
import {
  ATTENDANCE_STATUS_LABELS,
  ATTENDANCE_STATUS_ORDER,
  toDateKey,
  type AttendanceRecord,
  type AttendanceStatus,
  type AttendanceSummary,
  type PublicSchool,
  type SchoolStudent,
} from '@pragya/shared';
import { LanguageMode } from '../lib/i18n';
import { schoolLabel } from '../lib/app-config';
import {
  bulkAttendance,
  deleteAttendance,
  getAttendanceRegister,
  getStudentAttendance,
  type AttendanceRegisterEntry,
} from '../lib/api-client';
import { AdminAuthGate } from './admin-auth-gate';

interface AttendancePanelProps {
  school: PublicSchool;
  authenticatedSchoolSubdomain: string | null;
  lang: LanguageMode;
  onLoginAdmin: (email: string, password: string) => Promise<boolean>;
}

function statusBadgeClass(status: AttendanceStatus): string {
  if (status === 'PRESENT') return 'bg-success-100 text-success-800';
  if (status === 'ABSENT') return 'bg-danger-100 text-danger-800';
  if (status === 'LATE') return 'bg-warning-100 text-warning-800';
  return 'bg-pink-100 text-pink-800';
}

export function AttendancePanel({
  school,
  authenticatedSchoolSubdomain,
  lang,
  onLoginAdmin,
}: AttendancePanelProps) {
  const isAuthenticated = authenticatedSchoolSubdomain === school.subdomain;

  const [date, setDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [className, setClassName] = useState('ALL');
  const [entries, setEntries] = useState<AttendanceRegisterEntry[]>([]);
  const [markedCount, setMarkedCount] = useState(0);
  const [statuses, setStatuses] = useState<Record<string, AttendanceStatus>>({});
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [historyStudent, setHistoryStudent] = useState<SchoolStudent | null>(null);
  const [history, setHistory] = useState<{
    records: AttendanceRecord[];
    summary: AttendanceSummary;
  } | null>(null);
  const [historyLoading, setHistoryLoading] = useState(false);

  useEffect(() => {
    if (!isAuthenticated) return;
    let cancelled = false;
    void (async () => {
      setLoading(true);
      setError(null);
      try {
        const response = await getAttendanceRegister(date, className);
        if (cancelled) return;
        setEntries(response.entries);
        setMarkedCount(response.markedCount);
        const initial: Record<string, AttendanceStatus> = {};
        for (const entry of response.entries) {
          initial[entry.student.id] = entry.record?.status ?? 'PRESENT';
        }
        setStatuses(initial);
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'रजिस्टर लोड नहीं हो सका।');
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [isAuthenticated, date, className]);

  const handleSaveAll = async () => {
    setError(null);
    setNotice(null);
    setSaving(true);
    try {
      const result = await bulkAttendance({
        date,
        entries: entries.map((entry) => ({
          studentId: entry.student.id,
          status: statuses[entry.student.id] ?? 'PRESENT',
          notes: '',
        })),
      });
      setNotice(
        `रजिस्टर सेव हो गया — ${result.created} नए दर्ज, ${result.updated} अपडेट हुए।`
      );
      const response = await getAttendanceRegister(date, className);
      setEntries(response.entries);
      setMarkedCount(response.markedCount);
      const initial: Record<string, AttendanceStatus> = {};
      for (const entry of response.entries) {
        initial[entry.student.id] = entry.record?.status ?? 'PRESENT';
      }
      setStatuses(initial);
      if (historyStudent) {
        const fresh = await getStudentAttendance(historyStudent.id);
        setHistory(fresh);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'रजिस्टर सेव नहीं हो सका।');
    } finally {
      setSaving(false);
    }
  };

  const openHistory = async (student: SchoolStudent) => {
    setHistoryStudent(student);
    setHistory(null);
    setHistoryLoading(true);
    setError(null);
    try {
      const data = await getStudentAttendance(student.id);
      setHistory(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'इतिहास लोड नहीं हो सका।');
    } finally {
      setHistoryLoading(false);
    }
  };

  const handleDeleteRecord = async (recordId: string) => {
    setError(null);
    try {
      await deleteAttendance(recordId);
      const response = await getAttendanceRegister(date, className);
      setEntries(response.entries);
      setMarkedCount(response.markedCount);
      const initial: Record<string, AttendanceStatus> = {};
      for (const entry of response.entries) {
        initial[entry.student.id] = entry.record?.status ?? 'PRESENT';
      }
      setStatuses(initial);
      if (historyStudent) {
        const fresh = await getStudentAttendance(historyStudent.id);
        setHistory(fresh);
      }
      setNotice('उपस्थिति रिकॉर्ड हटा दिया गया।');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'रिकॉर्ड नहीं हटाया जा सका।');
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

  return (
    <div className="space-y-6">
      <div className="pm-card p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-h2 sm:text-h1 font-bold text-navy-950 flex items-center gap-2">
            <CalendarCheck className="w-6 h-6 text-teal-700" aria-hidden="true" />
            उपस्थिति (Attendance)
          </h1>
          <div className="text-caption text-fg-muted mt-0.5 font-mono">
            सबडोमेन: {schoolLabel(school.subdomain)} · दर्ज: {markedCount} / {entries.length} छात्र
          </div>
        </div>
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

      {/* Date + class controls */}
      <div className="pm-card p-5">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
          <div className="md:col-span-4">
            <label className="pm-label" htmlFor="attendance-date">
              तिथि (Date)
            </label>
            <input
              id="attendance-date"
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className="pm-input"
            />
          </div>
          <div className="md:col-span-4">
            <label className="pm-label" htmlFor="attendance-class">
              कक्षा (Class)
            </label>
            <select
              id="attendance-class"
              value={className}
              onChange={(e) => setClassName(e.target.value)}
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
            <button
              type="button"
              onClick={() => void handleSaveAll()}
              disabled={saving || entries.length === 0}
              className="pm-btn-amber w-full px-5 cursor-pointer"
            >
              {saving ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Save className="w-4 h-4" aria-hidden="true" />
              )}
              <span>{saving ? 'सेव हो रहा है...' : 'रजिस्टर सेव करें'}</span>
            </button>
          </div>
        </div>
        <p className="pm-helper mt-3">
          नए छात्र अपने-आप &ldquo;उपस्थित&rdquo; मार्क होते हैं — सिर्फ़ अनुपस्थित/देर वालों को बदलें, फिर सेव करें। दोबारा सेव करने पर वही रिकॉर्ड अपडेट होता है।
        </p>
      </div>

      {/* Register */}
      <div className="pm-card overflow-hidden">
        <div className="px-5 py-3.5 border-b border-border flex items-center justify-between">
          <div className="text-sm font-bold text-fg">
            {toDateKey(`${date}T00:00:00.000Z`)} का रजिस्टर ({entries.length} छात्र)
          </div>
          <div className="text-xs text-fg-muted font-mono">टेनेंट: {school.subdomain}</div>
        </div>

        {loading ? (
          <div className="p-10 flex items-center justify-center gap-2 text-fg-muted text-small">
            <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
            <span>रजिस्टर लोड हो रहा है...</span>
          </div>
        ) : entries.length === 0 ? (
          <div className="pm-empty">
            <span className="pm-empty-icon" aria-hidden="true">
              <CalendarCheck className="w-6 h-6" aria-hidden="true" />
            </span>
            <p className="text-small font-medium text-fg-muted">
              इस कक्षा/तिथि के लिए कोई छात्र नहीं मिला।
            </p>
            <p className="text-small text-fg-muted mt-1">
              पहले छात्रों को जोड़ें (छात्र टैब), फिर यहाँ उपस्थिति दर्ज करें।
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="pm-table w-full min-w-[640px] text-left border-collapse">
              <thead>
                <tr className="border-b border-border bg-navy-50 text-caption font-semibold text-fg-muted">
                  <th className="py-3 px-4">छात्र</th>
                  <th className="py-3 px-4">एडमिशन नंबर</th>
                  <th className="py-3 px-4">कक्षा</th>
                  <th className="py-3 px-4">उपस्थिति</th>
                  <th className="py-3 px-4">स्थिति</th>
                  <th className="py-3 px-4">इतिहास</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border text-xs">
                {entries.map((entry) => (
                  <tr key={entry.student.id} className="align-middle">
                    <td className="py-3 px-4">
                      <div className="font-bold text-fg text-sm">{entry.student.studentName}</div>
                      {entry.student.parentName && (
                        <div className="text-fg-muted mt-0.5">
                          अभिभावक: {entry.student.parentName}
                        </div>
                      )}
                    </td>
                    <td className="py-3 px-4 font-mono tabular-nums text-fg">
                      {entry.student.admissionNo}
                    </td>
                    <td className="py-3 px-4 font-medium text-fg whitespace-nowrap">
                      {entry.student.className}
                    </td>
                    <td className="py-3 px-4">
                      <select
                        aria-label={`${entry.student.studentName} की उपस्थिति`}
                        value={statuses[entry.student.id] ?? 'PRESENT'}
                        onChange={(e) =>
                          setStatuses((previous) => ({
                            ...previous,
                            [entry.student.id]: e.target.value as AttendanceStatus,
                          }))
                        }
                        className="pm-input min-h-11 w-auto"
                      >
                        {ATTENDANCE_STATUS_ORDER.map((status) => (
                          <option key={status} value={status}>
                            {ATTENDANCE_STATUS_LABELS[status].bilingual}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap">
                      {entry.record ? (
                        <span
                          className={`inline-flex rounded-full px-2.5 py-1 text-xs font-semibold ${statusBadgeClass(entry.record.status)}`}
                        >
                          दर्ज · {ATTENDANCE_STATUS_LABELS[entry.record.status][lang]}
                        </span>
                      ) : (
                        <span className="text-fg-faint">अभी दर्ज नहीं</span>
                      )}
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => void openHistory(entry.student)}
                        className="pm-btn-ghost min-h-11 px-3 cursor-pointer"
                      >
                        <History className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>इतिहास</span>
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Student history */}
      {historyStudent && (
        <div className="pm-card pm-rise p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="font-display text-h2 font-bold text-navy-950">
              {historyStudent.studentName}
              <span className="ml-2 font-mono text-small font-semibold text-fg-muted">
                {historyStudent.admissionNo}
              </span>
            </h2>
            {history && (
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <span className="rounded-full bg-success-100 text-success-800 px-3 py-1.5 font-semibold">
                  उपस्थित: {history.summary.present}
                </span>
                <span className="rounded-full bg-danger-100 text-danger-800 px-3 py-1.5 font-semibold">
                  अनुपस्थित: {history.summary.absent}
                </span>
                <span className="rounded-full bg-warning-100 text-warning-800 px-3 py-1.5 font-semibold">
                  देर: {history.summary.late} · आधा दिन: {history.summary.halfDay}
                </span>
                <span className="rounded-full bg-navy-50 border border-navy-100 px-3 py-1.5 font-bold text-navy-800">
                  उपस्थिति: {history.summary.attendancePercentage}% ({history.summary.total} दिन)
                </span>
              </div>
            )}
          </div>

          {historyLoading ? (
            <div className="py-4 flex items-center gap-2 text-fg-muted text-small">
              <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
              <span>इतिहास लोड हो रहा है...</span>
            </div>
          ) : !history || history.records.length === 0 ? (
            <p className="text-small text-fg-muted">इस छात्र की अभी कोई उपस्थिति दर्ज नहीं है।</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="pm-table w-full min-w-[520px] text-left border-collapse">
                <thead>
                  <tr className="border-b border-border bg-navy-50 text-caption font-semibold text-fg-muted">
                    <th className="py-3 px-4">तिथि</th>
                    <th className="py-3 px-4">स्थिति</th>
                    <th className="py-3 px-4">नोट</th>
                    <th className="py-3 px-4">कार्रवाई</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border text-xs">
                  {history.records.map((record) => (
                    <tr key={record.id}>
                      <td className="py-3 px-4 font-mono tabular-nums text-fg">
                        {toDateKey(record.date)}
                      </td>
                      <td className="py-3 px-4">
                        <span
                          className={`inline-flex rounded-full px-2.5 py-1 text-xs font-semibold ${statusBadgeClass(record.status)}`}
                        >
                          {ATTENDANCE_STATUS_LABELS[record.status][lang]}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-fg-muted">{record.notes || '—'}</td>
                      <td className="py-3 px-4">
                        <button
                          type="button"
                          onClick={() => void handleDeleteRecord(record.id)}
                          className="pm-btn-ghost min-h-11 px-2.5 cursor-pointer"
                          aria-label={`${record.date} की उपस्थिति हटाएं`}
                        >
                          <Trash2 className="w-3.5 h-3.5 text-danger-700" aria-hidden="true" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
