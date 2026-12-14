'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { Link2, Loader2, Pencil, Plus, Save, Search, Trash2, Unlink, Users, X } from 'lucide-react';
import type { PublicSchool, SchoolParent, SchoolStudent } from '@pragya/shared';
import { LanguageMode } from '../lib/i18n';
import { schoolLabel } from '../lib/app-config';
import {
  ApiError,
  createParent,
  deleteParent,
  getParent,
  linkStudentParent,
  listParentStudents,
  listParents,
  listStudents,
  unlinkStudentParent,
  updateParent,
} from '../lib/api-client';
import { AdminAuthGate } from './admin-auth-gate';

interface ParentsPanelProps {
  school: PublicSchool;
  authenticatedSchoolSubdomain: string | null;
  lang: LanguageMode;
  onLoginAdmin: (email: string, password: string) => Promise<boolean>;
}

interface ParentFormValues {
  fullName: string;
  relation: string;
  phone: string;
  email: string;
  address: string;
  notes: string;
}

const emptyForm: ParentFormValues = {
  fullName: '',
  relation: '',
  phone: '',
  email: '',
  address: '',
  notes: '',
};

function formFromParent(parent: SchoolParent): ParentFormValues {
  return {
    fullName: parent.fullName,
    relation: parent.relation,
    phone: parent.phone,
    email: parent.email ?? '',
    address: parent.address,
    notes: parent.notes,
  };
}

export function ParentsPanel({
  school,
  authenticatedSchoolSubdomain,
  lang,
  onLoginAdmin,
}: ParentsPanelProps) {
  const isAuthenticated = authenticatedSchoolSubdomain === school.subdomain;

  const [parents, setParents] = useState<SchoolParent[]>([]);
  const [totalCount, setTotalCount] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');

  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState<SchoolParent | null>(null);
  const [form, setForm] = useState<ParentFormValues>(emptyForm);
  const [saving, setSaving] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const [selectedParent, setSelectedParent] = useState<SchoolParent | null>(null);
  const [children, setChildren] = useState<SchoolStudent[]>([]);
  const [childrenLoading, setChildrenLoading] = useState(false);
  const [allStudents, setAllStudents] = useState<SchoolStudent[]>([]);
  const [linkStudentId, setLinkStudentId] = useState('');
  const [linking, setLinking] = useState(false);

  const reload = useCallback(async () => {
    try {
      const response = await listParents({
        searchQuery: searchQuery.trim() || undefined,
        limit: 50,
        offset: 0,
      });
      setParents(response.parents);
      setTotalCount(response.totalCount);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'अभिभावक सूची लोड नहीं हो सकी।');
    } finally {
      setLoading(false);
    }
  }, [searchQuery]);

  useEffect(() => {
    if (!isAuthenticated) return;
    let cancelled = false;
    void (async () => {
      setLoading(true);
      try {
        const [parentsResponse, studentsResponse] = await Promise.all([
          listParents({
            searchQuery: searchQuery.trim() || undefined,
            limit: 50,
            offset: 0,
          }),
          listStudents({ limit: 500, offset: 0 }),
        ]);
        if (!cancelled) {
          setParents(parentsResponse.parents);
          setTotalCount(parentsResponse.totalCount);
          setAllStudents(studentsResponse.students);
          setError(null);
        }
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'अभिभावक सूची लोड नहीं हो सकी।');
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [isAuthenticated, searchQuery]);

  const loadChildren = async (parentId: string) => {
    setChildrenLoading(true);
    try {
      const items = await listParentStudents(parentId);
      setChildren(items);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'बच्चों की सूची लोड नहीं हो सकी।');
    } finally {
      setChildrenLoading(false);
    }
  };

  const openParent = (parent: SchoolParent) => {
    setSelectedParent(parent);
    setLinkStudentId('');
    void loadChildren(parent.id);
  };

  const handleSave = async (event: React.FormEvent) => {
    event.preventDefault();
    setError(null);
    setNotice(null);
    setSaving(true);
    const payload = {
      fullName: form.fullName,
      relation: form.relation,
      phone: form.phone,
      email: form.email.trim() || null,
      address: form.address,
      notes: form.notes,
    };
    try {
      if (editing) {
        const updated = await updateParent(editing.id, {
          ...payload,
          expectedVersion: editing.version,
        });
        setParents((previous) =>
          previous.map((item) => (item.id === updated.id ? updated : item))
        );
        if (selectedParent?.id === updated.id) setSelectedParent(updated);
        setNotice('अभिभावक रिकॉर्ड सेव हो गया।');
      } else {
        const created = await createParent(payload);
        setNotice(`अभिभावक जोड़ा गया · ${created.fullName}`);
      }
      setShowForm(false);
      setEditing(null);
      setForm(emptyForm);
      await reload();
    } catch (err) {
      if (err instanceof ApiError && err.code === 'PARENT_CONFLICT' && editing) {
        try {
          const fresh = await getParent(editing.id);
          setEditing(fresh);
          setForm(formFromParent(fresh));
          setParents((previous) =>
            previous.map((item) => (item.id === fresh.id ? fresh : item))
          );
        } catch {
          // ignore — neeche error dikhega hi
        }
        setError('यह रिकॉर्ड अभी किसी और ने बदल दिया था। ताज़ा जानकारी लोड हो गई है — कृपया फिर से सेव करें।');
      } else {
        setError(err instanceof Error ? err.message : 'अभिभावक रिकॉर्ड सेव नहीं हो सका।');
      }
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (parent: SchoolParent) => {
    if (!window.confirm(`"${parent.fullName}" को हटाएं? बच्चों से इनके लिंक भी हट जाएंगे।`)) {
      return;
    }
    setError(null);
    setNotice(null);
    setDeletingId(parent.id);
    try {
      await deleteParent(parent.id);
      if (selectedParent?.id === parent.id) {
        setSelectedParent(null);
        setChildren([]);
      }
      setNotice('अभिभावक हटा दिया गया।');
      await reload();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'अभिभावक हटाया नहीं जा सका।');
    } finally {
      setDeletingId(null);
    }
  };

  const handleLink = async () => {
    if (!selectedParent || !linkStudentId) return;
    setError(null);
    setNotice(null);
    setLinking(true);
    try {
      await linkStudentParent(linkStudentId, selectedParent.id);
      setNotice('छात्र इस अभिभावक से जुड़ गया।');
      setLinkStudentId('');
      await loadChildren(selectedParent.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'लिंक नहीं बन सका।');
    } finally {
      setLinking(false);
    }
  };

  const handleUnlink = async (student: SchoolStudent) => {
    if (!selectedParent) return;
    setError(null);
    try {
      await unlinkStudentParent(student.id, selectedParent.id);
      setNotice(`${student.studentName} का लिंक हटा दिया गया।`);
      await loadChildren(selectedParent.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'लिंक नहीं हटाया जा सका।');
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

  const setField = <K extends keyof ParentFormValues>(key: K, value: ParentFormValues[K]) =>
    setForm((previous) => ({ ...previous, [key]: value }));

  const unlinkedStudents = allStudents.filter(
    (student) => !children.some((child) => child.id === student.id)
  );

  return (
    <div className="space-y-6">
      <div className="pm-card p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-h2 sm:text-h1 font-bold text-navy-950 flex items-center gap-2">
            <Users className="w-6 h-6 text-pink-700" aria-hidden="true" />
            अभिभावक (Parents)
          </h1>
          <div className="text-caption text-fg-muted mt-0.5 font-mono">
            सबडोमेन: {schoolLabel(school.subdomain)} · कुल अभिभावक: {totalCount}
          </div>
        </div>
        <button
          type="button"
          onClick={() => {
            setEditing(null);
            setForm(emptyForm);
            setShowForm((previous) => !previous);
          }}
          className="pm-btn-primary px-4 whitespace-nowrap cursor-pointer"
        >
          {showForm && !editing ? (
            <X className="w-4 h-4" aria-hidden="true" />
          ) : (
            <Plus className="w-4 h-4" aria-hidden="true" />
          )}
          <span>{showForm && !editing ? 'फॉर्म बंद करें' : 'नया अभिभावक जोड़ें'}</span>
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
            {editing ? 'अभिभावक रिकॉर्ड बदलें' : 'नया अभिभावक जोड़ें'}
          </h2>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="pm-label" htmlFor="parent-name">
                पूरा नाम (Full Name) <span className="text-danger-600" aria-hidden="true">*</span>
              </label>
              <input
                id="parent-name"
                type="text"
                required
                value={form.fullName}
                onChange={(e) => setField('fullName', e.target.value)}
                className="pm-input"
              />
            </div>
            <div>
              <label className="pm-label" htmlFor="parent-relation">
                रिश्ता (Relation)
              </label>
              <input
                id="parent-relation"
                type="text"
                value={form.relation}
                onChange={(e) => setField('relation', e.target.value)}
                placeholder="उदा. पिता, माता, दादा"
                className="pm-input"
              />
            </div>
            <div>
              <label className="pm-label" htmlFor="parent-phone">
                मोबाइल / व्हाट्सएप नंबर (Phone) <span className="text-danger-600" aria-hidden="true">*</span>
              </label>
              <input
                id="parent-phone"
                type="tel"
                required
                autoComplete="tel"
                inputMode="tel"
                value={form.phone}
                onChange={(e) => setField('phone', e.target.value)}
                className="pm-input font-mono tabular-nums"
              />
              <p className="pm-helper">एक ही नंबर से एक अभिभावक बनेगा — दूसरे बच्चे बाद में जोड़ें।</p>
            </div>
            <div>
              <label className="pm-label" htmlFor="parent-email">
                ईमेल (Email)
              </label>
              <input
                id="parent-email"
                type="email"
                autoComplete="email"
                value={form.email}
                onChange={(e) => setField('email', e.target.value)}
                className="pm-input"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="pm-label" htmlFor="parent-address">
                पता (Address)
              </label>
              <input
                id="parent-address"
                type="text"
                value={form.address}
                onChange={(e) => setField('address', e.target.value)}
                className="pm-input"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="pm-label" htmlFor="parent-notes">
                नोट (Notes)
              </label>
              <textarea
                id="parent-notes"
                rows={2}
                value={form.notes}
                onChange={(e) => setField('notes', e.target.value)}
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
              <span>{saving ? 'सेव हो रहा है...' : editing ? 'बदलाव सेव करें' : 'अभिभावक जोड़ें'}</span>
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

      {/* Search */}
      <div className="pm-card p-5">
        <label className="pm-label" htmlFor="parent-search">
          खोजें (नाम, फ़ोन, ईमेल)
        </label>
        <div className="relative max-w-xl">
          <Search aria-hidden="true" className="w-4 h-4 text-fg-muted absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            id="parent-search"
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="अभिभावक का नाम या फ़ोन खोजें..."
            className="pm-input pl-11"
          />
        </div>
      </div>

      {/* List */}
      <div className="pm-card overflow-hidden">
        <div className="px-5 py-3.5 border-b border-border flex items-center justify-between">
          <div className="text-sm font-bold text-fg">सभी अभिभावक ({parents.length} / {totalCount})</div>
          <div className="text-xs text-fg-muted font-mono">टेनेंट: {school.subdomain}</div>
        </div>

        {loading ? (
          <div className="p-10 flex items-center justify-center gap-2 text-fg-muted text-small">
            <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
            <span>अभिभावक सूची लोड हो रही है...</span>
          </div>
        ) : parents.length === 0 ? (
          <div className="pm-empty">
            <span className="pm-empty-icon" aria-hidden="true">
              <Users className="w-6 h-6" aria-hidden="true" />
            </span>
            <p className="text-small font-medium text-fg-muted">
              अभी कोई अभिभावक रिकॉर्ड नहीं है।
            </p>
            <p className="text-small text-fg-muted mt-1">
              पहला अभिभावक जोड़ें, फिर उसे बच्चों से जोड़ें।
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="pm-table w-full min-w-[680px] text-left border-collapse">
              <thead>
                <tr className="border-b border-border bg-navy-50 text-caption font-semibold text-fg-muted">
                  <th className="py-3 px-4">नाम</th>
                  <th className="py-3 px-4">रिश्ता</th>
                  <th className="py-3 px-4">फ़ोन / ईमेल</th>
                  <th className="py-3 px-4">कार्रवाई</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border text-xs">
                {parents.map((parent) => (
                  <tr
                    key={parent.id}
                    className={selectedParent?.id === parent.id ? 'bg-brand-50' : ''}
                  >
                    <td className="py-3.5 px-4 font-bold text-fg text-sm">{parent.fullName}</td>
                    <td className="py-3.5 px-4 text-fg">{parent.relation || '—'}</td>
                    <td className="py-3.5 px-4 whitespace-nowrap">
                      <div className="font-mono tabular-nums text-fg">{parent.phone}</div>
                      {parent.email && (
                        <div className="text-fg-muted mt-0.5">{parent.email}</div>
                      )}
                    </td>
                    <td className="py-3.5 px-4 whitespace-nowrap">
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => openParent(parent)}
                          className="pm-btn-primary min-h-11 px-3 cursor-pointer"
                        >
                          <Link2 className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>बच्चे जोड़ें</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setEditing(parent);
                            setForm(formFromParent(parent));
                            setShowForm(true);
                          }}
                          className="pm-btn-ghost min-h-11 px-2.5 cursor-pointer"
                          aria-label={`${parent.fullName} बदलें`}
                        >
                          <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          disabled={deletingId === parent.id}
                          onClick={() => void handleDelete(parent)}
                          className="pm-btn-ghost min-h-11 px-2.5 cursor-pointer"
                          aria-label={`${parent.fullName} हटाएं`}
                        >
                          {deletingId === parent.id ? (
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

      {/* Selected parent: children links */}
      {selectedParent && (
        <div className="pm-card pm-rise p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="font-display text-h2 font-bold text-navy-950">
              {selectedParent.fullName}
              <span className="ml-2 text-small font-semibold text-fg-muted">
                {selectedParent.relation || 'अभिभावक'}
              </span>
            </h2>
            <button
              type="button"
              onClick={() => setSelectedParent(null)}
              className="pm-btn-ghost min-h-11 px-3 cursor-pointer"
              aria-label="बंद करें"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>

          <div>
            <div className="pm-label">जुड़े हुए बच्चे ({children.length})</div>
            {childrenLoading ? (
              <div className="py-3 flex items-center gap-2 text-fg-muted text-small">
                <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                <span>लोड हो रहा है...</span>
              </div>
            ) : children.length === 0 ? (
              <p className="text-small text-fg-muted">अभी कोई बच्चा नहीं जुड़ा है। नीचे से जोड़ें।</p>
            ) : (
              <ul className="space-y-2">
                {children.map((child) => (
                  <li
                    key={child.id}
                    className="flex items-center justify-between gap-3 rounded-control border border-border bg-white px-4 py-3"
                  >
                    <span>
                      <span className="font-bold text-fg text-sm">{child.studentName}</span>
                      <span className="ml-2 font-mono text-caption text-fg-muted">
                        {child.admissionNo} · {child.className}
                      </span>
                    </span>
                    <button
                      type="button"
                      onClick={() => void handleUnlink(child)}
                      className="pm-btn-ghost min-h-11 px-3 cursor-pointer"
                      aria-label={`${child.studentName} का लिंक हटाएं`}
                    >
                      <Unlink className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>लिंक हटाएं</span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div>
            <label className="pm-label" htmlFor="link-student-select">
              नया बच्चा जोड़ें
            </label>
            <div className="flex flex-wrap items-center gap-2">
              <select
                id="link-student-select"
                value={linkStudentId}
                onChange={(e) => setLinkStudentId(e.target.value)}
                className="pm-input w-auto flex-1 min-w-[220px]"
              >
                <option value="">— छात्र चुनें —</option>
                {unlinkedStudents.map((student) => (
                  <option key={student.id} value={student.id}>
                    {student.studentName} ({student.admissionNo})
                  </option>
                ))}
              </select>
              <button
                type="button"
                disabled={linking || !linkStudentId}
                onClick={() => void handleLink()}
                className="pm-btn-amber px-4 cursor-pointer"
              >
                {linking ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Link2 className="w-4 h-4" aria-hidden="true" />
                )}
                <span>{linking ? 'जोड़ रहे हैं...' : 'जोड़ें'}</span>
              </button>
            </div>
            {unlinkedStudents.length === 0 && (
              <p className="pm-helper">सभी छात्र पहले से जुड़े हुए हैं, या अभी कोई छात्र नहीं है।</p>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
