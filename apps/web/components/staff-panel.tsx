'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { Loader2, Pencil, Plus, Save, Search, Users, X } from 'lucide-react';
import {
  STAFF_STATUS_LABELS,
  STAFF_STATUS_ORDER,
  STAFF_TYPE_LABELS,
  STAFF_TYPE_ORDER,
  type PublicSchool,
  type SchoolStaffMember,
  type StaffStatus,
  type StaffType,
} from '@pragya/shared';
import { LanguageMode } from '../lib/i18n';
import { schoolLabel } from '../lib/app-config';
import {
  ApiError,
  createStaff,
  getStaff,
  listStaff,
  updateStaff,
} from '../lib/api-client';
import { AdminAuthGate } from './admin-auth-gate';

interface StaffPanelProps {
  school: PublicSchool;
  authenticatedSchoolSubdomain: string | null;
  lang: LanguageMode;
  onLoginAdmin: (email: string, password: string) => Promise<boolean>;
}

interface StaffFormValues {
  staffCode: string;
  fullName: string;
  designation: string;
  staffType: StaffType;
  phone: string;
  email: string;
  qualification: string;
  subjectsText: string;
  dateOfBirth: string;
  joinedAt: string;
  status: StaffStatus;
  notes: string;
}

const PAGE_SIZE = 50;

function emptyForm(): StaffFormValues {
  return {
    staffCode: '',
    fullName: '',
    designation: '',
    staffType: 'TEACHING',
    phone: '',
    email: '',
    qualification: '',
    subjectsText: '',
    dateOfBirth: '',
    joinedAt: '',
    status: 'ACTIVE',
    notes: '',
  };
}

function formFromMember(member: SchoolStaffMember): StaffFormValues {
  return {
    staffCode: member.staffCode,
    fullName: member.fullName,
    designation: member.designation,
    staffType: member.staffType,
    phone: member.phone,
    email: member.email ?? '',
    qualification: member.qualification ?? '',
    subjectsText: member.subjectsTaught.join(', '),
    dateOfBirth: member.dateOfBirth ?? '',
    joinedAt: member.joinedAt ?? '',
    status: member.status,
    notes: member.notes,
  };
}

function parseSubjects(text: string): string[] {
  return text
    .split(',')
    .map((part) => part.trim())
    .filter((part) => part.length > 0);
}

export function StaffPanel({
  school,
  authenticatedSchoolSubdomain,
  lang,
  onLoginAdmin,
}: StaffPanelProps) {
  const isAuthenticated = authenticatedSchoolSubdomain === school.subdomain;

  const [staff, setStaff] = useState<SchoolStaffMember[]>([]);
  const [totalCount, setTotalCount] = useState(0);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [searchQuery, setSearchQuery] = useState('');
  const [typeFilter, setTypeFilter] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState('ALL');

  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState<SchoolStaffMember | null>(null);
  const [form, setForm] = useState<StaffFormValues>(emptyForm);
  const [classesAssigned, setClassesAssigned] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);

  const reload = useCallback(async () => {
    try {
      const response = await listStaff({
        staffType: typeFilter,
        status: statusFilter,
        searchQuery: searchQuery.trim() || undefined,
        limit: PAGE_SIZE,
        offset: 0,
      });
      setStaff(response.staff);
      setTotalCount(response.totalCount);
      setHasMore(response.hasMore);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'स्टाफ सूची लोड नहीं हो सकी।');
    } finally {
      setLoading(false);
    }
  }, [typeFilter, statusFilter, searchQuery]);

  useEffect(() => {
    if (!isAuthenticated) return;
    let cancelled = false;
    void (async () => {
      setLoading(true);
      try {
        const response = await listStaff({
          staffType: typeFilter,
          status: statusFilter,
          searchQuery: searchQuery.trim() || undefined,
          limit: PAGE_SIZE,
          offset: 0,
        });
        if (!cancelled) {
          setStaff(response.staff);
          setTotalCount(response.totalCount);
          setHasMore(response.hasMore);
          setError(null);
        }
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'स्टाफ सूची लोड नहीं हो सकी।');
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [isAuthenticated, typeFilter, statusFilter, searchQuery]);

  const handleLoadMore = async () => {
    setLoadingMore(true);
    try {
      const response = await listStaff({
        staffType: typeFilter,
        status: statusFilter,
        searchQuery: searchQuery.trim() || undefined,
        limit: PAGE_SIZE,
        offset: staff.length,
      });
      setStaff((previous) => [...previous, ...response.staff]);
      setTotalCount(response.totalCount);
      setHasMore(response.hasMore);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'स्टाफ सूची लोड नहीं हो सकी।');
    } finally {
      setLoadingMore(false);
    }
  };

  const openCreate = () => {
    setEditing(null);
    setForm(emptyForm());
    setClassesAssigned([]);
    setShowForm((previous) => !previous);
  };

  const openEdit = (member: SchoolStaffMember) => {
    setEditing(member);
    setForm(formFromMember(member));
    setClassesAssigned(member.classesAssigned);
    setShowForm(true);
  };

  const toggleClass = (cls: string) => {
    setClassesAssigned((previous) =>
      previous.includes(cls)
        ? previous.filter((item) => item !== cls)
        : [...previous, cls]
    );
  };

  const handleSave = async (event: React.FormEvent) => {
    event.preventDefault();
    setError(null);
    setNotice(null);
    setSaving(true);
    const payload = {
      fullName: form.fullName,
      designation: form.designation,
      staffType: form.staffType,
      phone: form.phone,
      email: form.email.trim() || null,
      qualification: form.qualification.trim() || null,
      subjectsTaught: parseSubjects(form.subjectsText),
      classesAssigned,
      dateOfBirth: form.dateOfBirth || null,
      joinedAt: form.joinedAt || null,
      status: form.status,
      notes: form.notes,
    };
    try {
      if (editing) {
        const updated = await updateStaff(editing.id, {
          ...payload,
          expectedVersion: editing.version,
        });
        setStaff((previous) =>
          previous.map((member) => (member.id === updated.id ? updated : member))
        );
        setNotice('स्टाफ रिकॉर्ड सेव हो गया।');
      } else {
        const created = await createStaff({
          ...payload,
          staffCode: form.staffCode.trim() || undefined,
        });
        setNotice(`स्टाफ जोड़ा गया · ${created.staffCode}`);
      }
      setShowForm(false);
      setEditing(null);
      setForm(emptyForm());
      setClassesAssigned([]);
      await reload();
    } catch (err) {
      if (err instanceof ApiError && err.code === 'STAFF_CONFLICT' && editing) {
        try {
          const fresh = await getStaff(editing.id);
          setStaff((previous) =>
            previous.map((member) => (member.id === fresh.id ? fresh : member))
          );
          setEditing(fresh);
          setForm(formFromMember(fresh));
          setClassesAssigned(fresh.classesAssigned);
        } catch {
          // ignore — neeche error dikhega hi
        }
        setError('यह रिकॉर्ड अभी किसी और ने बदल दिया था। ताज़ा जानकारी लोड हो गई है — कृपया फिर से सेव करें।');
      } else {
        setError(err instanceof Error ? err.message : 'स्टाफ रिकॉर्ड सेव नहीं हो सका।');
      }
    } finally {
      setSaving(false);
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

  const setField = <K extends keyof StaffFormValues>(key: K, value: StaffFormValues[K]) =>
    setForm((previous) => ({ ...previous, [key]: value }));

  return (
    <div className="space-y-6">
      <div className="pm-card p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-h2 sm:text-h1 font-bold text-navy-950 flex items-center gap-2">
            <Users className="w-6 h-6 text-sky-700" aria-hidden="true" />
            स्टाफ व शिक्षक (Staff)
          </h1>
          <div className="text-caption text-fg-muted mt-0.5 font-mono">
            सबडोमेन: {schoolLabel(school.subdomain)} · कुल स्टाफ: {totalCount}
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
          <span>{showForm && !editing ? 'फॉर्म बंद करें' : 'नया स्टाफ जोड़ें'}</span>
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
            {editing ? 'स्टाफ रिकॉर्ड बदलें' : 'नया स्टाफ जोड़ें'}
          </h2>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="pm-label" htmlFor="staff-name">
                नाम (Full Name) <span className="text-danger-600" aria-hidden="true">*</span>
              </label>
              <input
                id="staff-name"
                type="text"
                required
                value={form.fullName}
                onChange={(e) => setField('fullName', e.target.value)}
                className="pm-input"
              />
            </div>
            <div>
              <label className="pm-label" htmlFor="staff-designation">
                पद (Designation) <span className="text-danger-600" aria-hidden="true">*</span>
              </label>
              <input
                id="staff-designation"
                type="text"
                required
                value={form.designation}
                onChange={(e) => setField('designation', e.target.value)}
                placeholder="उदा. शिक्षक (Teacher)"
                className="pm-input"
              />
            </div>
            <div>
              <label className="pm-label" htmlFor="staff-type">
                प्रकार (Type)
              </label>
              <select
                id="staff-type"
                value={form.staffType}
                onChange={(e) => setField('staffType', e.target.value as StaffType)}
                className="pm-input"
              >
                {STAFF_TYPE_ORDER.map((type) => (
                  <option key={type} value={type}>
                    {STAFF_TYPE_LABELS[type].bilingual}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="pm-label" htmlFor="staff-phone">
                फ़ोन (Phone) <span className="text-danger-600" aria-hidden="true">*</span>
              </label>
              <input
                id="staff-phone"
                type="tel"
                required
                autoComplete="tel"
                inputMode="tel"
                value={form.phone}
                onChange={(e) => setField('phone', e.target.value)}
                className="pm-input font-mono tabular-nums"
              />
            </div>
            {!editing && (
              <div>
                <label className="pm-label" htmlFor="staff-code">
                  स्टाफ कोड (खाली = अपने-आप बनेगा)
                </label>
                <input
                  id="staff-code"
                  type="text"
                  value={form.staffCode}
                  onChange={(e) => setField('staffCode', e.target.value)}
                  placeholder="उदा. STF-001"
                  className="pm-input font-mono uppercase"
                />
              </div>
            )}
            <div>
              <label className="pm-label" htmlFor="staff-email">
                ईमेल (Email)
              </label>
              <input
                id="staff-email"
                type="email"
                autoComplete="email"
                value={form.email}
                onChange={(e) => setField('email', e.target.value)}
                className="pm-input"
              />
            </div>
            <div>
              <label className="pm-label" htmlFor="staff-qualification">
                योग्यता (Qualification)
              </label>
              <input
                id="staff-qualification"
                type="text"
                value={form.qualification}
                onChange={(e) => setField('qualification', e.target.value)}
                placeholder="उदा. M.Sc, B.Ed"
                className="pm-input"
              />
            </div>
            <div>
              <label className="pm-label" htmlFor="staff-subjects">
                विषय पढ़ाते हैं (कॉमा से अलग)
              </label>
              <input
                id="staff-subjects"
                type="text"
                value={form.subjectsText}
                onChange={(e) => setField('subjectsText', e.target.value)}
                placeholder="उदा. गणित (Maths), विज्ञान (Science)"
                className="pm-input"
              />
            </div>
            <div>
              <label className="pm-label" htmlFor="staff-dob">
                जन्म तिथि (Date of Birth)
              </label>
              <input
                id="staff-dob"
                type="date"
                value={form.dateOfBirth}
                onChange={(e) => setField('dateOfBirth', e.target.value)}
                className="pm-input"
              />
            </div>
            <div>
              <label className="pm-label" htmlFor="staff-joined">
                ज्वाइन तिथि (Joined At)
              </label>
              <input
                id="staff-joined"
                type="date"
                value={form.joinedAt}
                onChange={(e) => setField('joinedAt', e.target.value)}
                className="pm-input"
              />
            </div>
            <div>
              <label className="pm-label" htmlFor="staff-status">
                स्टेटस (Status)
              </label>
              <select
                id="staff-status"
                value={form.status}
                onChange={(e) => setField('status', e.target.value as StaffStatus)}
                className="pm-input"
              >
                {STAFF_STATUS_ORDER.map((status) => (
                  <option key={status} value={status}>
                    {STAFF_STATUS_LABELS[status].bilingual}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <span className="pm-label">कक्षाएं सौंपी गई (Classes Assigned)</span>
            <div className="flex flex-wrap gap-2">
              {school.classes.map((cls) => {
                const checked = classesAssigned.includes(cls);
                return (
                  <label
                    key={cls}
                    className={`inline-flex min-h-11 items-center gap-2 rounded-control border px-3 text-small cursor-pointer ${
                      checked
                        ? 'pm-selected-dark'
                        : 'bg-white text-fg border-border-input'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleClass(cls)}
                      className="h-4 w-4 shrink-0 accent-warning-700"
                    />
                    <span>{cls}</span>
                  </label>
                );
              })}
            </div>
          </div>

          <div>
            <label className="pm-label" htmlFor="staff-notes">
              नोट (Notes)
            </label>
            <textarea
              id="staff-notes"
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
              <span>{saving ? 'सेव हो रहा है...' : editing ? 'बदलाव सेव करें' : 'स्टाफ जोड़ें'}</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setShowForm(false);
                setEditing(null);
                setForm(emptyForm());
                setClassesAssigned([]);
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
            <label className="pm-label" htmlFor="staff-search">
              खोजें (नाम, पद, फ़ोन, कोड)
            </label>
            <div className="relative">
              <Search aria-hidden="true" className="w-4 h-4 text-fg-muted absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                id="staff-search"
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="नाम, पद या कोड से खोजें..."
                className="pm-input pl-11"
              />
            </div>
          </div>
          <div className="md:col-span-4">
            <label className="pm-label" htmlFor="staff-type-filter">
              प्रकार के अनुसार फ़िल्टर
            </label>
            <select
              id="staff-type-filter"
              value={typeFilter}
              onChange={(e) => setTypeFilter(e.target.value)}
              className="pm-input"
            >
              <option value="ALL">सभी प्रकार (All Types)</option>
              {STAFF_TYPE_ORDER.map((type) => (
                <option key={type} value={type}>
                  {STAFF_TYPE_LABELS[type].bilingual}
                </option>
              ))}
            </select>
          </div>
          <div className="md:col-span-3">
            <label className="pm-label" htmlFor="staff-status-filter">
              स्टेटस के अनुसार फ़िल्टर
            </label>
            <select
              id="staff-status-filter"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="pm-input"
            >
              <option value="ALL">सभी स्टेटस (All Statuses)</option>
              {STAFF_STATUS_ORDER.map((status) => (
                <option key={status} value={status}>
                  {STAFF_STATUS_LABELS[status].bilingual}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {/* List */}
      <div className="pm-card overflow-hidden">
        <div className="px-5 py-3.5 border-b border-border flex items-center justify-between">
          <div className="text-sm font-bold text-fg">सभी स्टाफ ({staff.length} / {totalCount})</div>
          <div className="text-xs text-fg-muted font-mono">टेनेंट: {school.subdomain}</div>
        </div>

        {loading ? (
          <div className="p-10 flex items-center justify-center gap-2 text-fg-muted text-small">
            <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
            <span>स्टाफ सूची लोड हो रही है...</span>
          </div>
        ) : staff.length === 0 ? (
          <div className="pm-empty">
            <span className="pm-empty-icon" aria-hidden="true">
              <Users className="w-6 h-6" aria-hidden="true" />
            </span>
            <p className="text-small font-medium text-fg-muted">
              अभी कोई स्टाफ रिकॉर्ड नहीं है।
            </p>
            <p className="text-small text-fg-muted mt-1">
              पहला शिक्षक या स्टाफ सदस्य जोड़ें।
            </p>
          </div>
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="pm-table w-full min-w-[760px] text-left border-collapse">
                <thead>
                  <tr className="border-b border-border bg-navy-50 text-caption font-semibold text-fg-muted">
                    <th className="py-3 px-4">स्टाफ कोड</th>
                    <th className="py-3 px-4">नाम व पद</th>
                    <th className="py-3 px-4">प्रकार</th>
                    <th className="py-3 px-4">फ़ोन / ईमेल</th>
                    <th className="py-3 px-4">विषय व कक्षाएं</th>
                    <th className="py-3 px-4">स्टेटस</th>
                    <th className="py-3 px-4">कार्रवाई</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border text-xs">
                  {staff.map((member) => (
                    <tr key={member.id} className="align-top">
                      <td className="py-3.5 px-4 font-mono tabular-nums font-bold text-fg whitespace-nowrap">
                        {member.staffCode}
                      </td>
                      <td className="py-3.5 px-4">
                        <div className="font-bold text-fg text-sm">{member.fullName}</div>
                        <div className="text-fg-muted mt-0.5">{member.designation}</div>
                        {member.qualification && (
                          <div className="text-fg-muted mt-0.5">{member.qualification}</div>
                        )}
                      </td>
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <span
                          className={`inline-flex rounded-full px-2.5 py-1 text-xs font-semibold ${
                            member.staffType === 'TEACHING'
                              ? 'bg-navy-100 text-navy-800'
                              : 'bg-surface-muted text-fg-muted border border-border'
                          }`}
                        >
                          {STAFF_TYPE_LABELS[member.staffType][lang]}
                        </span>
                      </td>
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <div className="font-mono tabular-nums text-fg">{member.phone}</div>
                        {member.email && (
                          <div className="text-fg-muted mt-0.5">{member.email}</div>
                        )}
                      </td>
                      <td className="py-3.5 px-4 text-fg">
                        {member.subjectsTaught.length > 0 && (
                          <div>{member.subjectsTaught.join(' · ')}</div>
                        )}
                        {member.classesAssigned.length > 0 && (
                          <div className="text-fg-muted mt-0.5">
                            कक्षाएं: {member.classesAssigned.join(' · ')}
                          </div>
                        )}
                        {member.subjectsTaught.length === 0 &&
                          member.classesAssigned.length === 0 && (
                            <span className="text-fg-faint">—</span>
                          )}
                      </td>
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <span
                          className={`inline-flex rounded-full px-2.5 py-1 text-xs font-semibold ${
                            member.status === 'ACTIVE'
                              ? 'bg-success-100 text-success-800'
                              : 'bg-navy-100 text-navy-700'
                          }`}
                        >
                          {STAFF_STATUS_LABELS[member.status][lang]}
                        </span>
                      </td>
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => openEdit(member)}
                          className="pm-btn-ghost min-h-11 px-3 cursor-pointer"
                        >
                          <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>बदलें</span>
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
                  {staff.length} स्टाफ लोड हैं — बाकी देखने के लिए और लोड करें।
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
    </div>
  );
}
