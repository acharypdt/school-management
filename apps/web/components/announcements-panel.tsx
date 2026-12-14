'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { Loader2, Megaphone, Pencil, Pin, Plus, Save, Search, Trash2, X } from 'lucide-react';
import {
  ANNOUNCEMENT_AUDIENCE_LABELS,
  ANNOUNCEMENT_AUDIENCE_ORDER,
  toDateKey,
  type AnnouncementAudience,
  type PublicSchool,
  type SchoolAnnouncement,
} from '@pragya/shared';
import { LanguageMode } from '../lib/i18n';
import { schoolLabel } from '../lib/app-config';
import {
  ApiError,
  createAnnouncement,
  deleteAnnouncement,
  listAnnouncements,
  updateAnnouncement,
} from '../lib/api-client';
import { AdminAuthGate } from './admin-auth-gate';

interface AnnouncementsPanelProps {
  school: PublicSchool;
  authenticatedSchoolSubdomain: string | null;
  lang: LanguageMode;
  onLoginAdmin: (email: string, password: string) => Promise<boolean>;
}

interface AnnouncementFormValues {
  title: string;
  body: string;
  audience: AnnouncementAudience;
  className: string; // '' = saari kakshayein
  pinned: boolean;
  expiresAtLocal: string; // datetime-local value ya ''
}

const emptyForm: AnnouncementFormValues = {
  title: '',
  body: '',
  audience: 'ALL',
  className: '',
  pinned: false,
  expiresAtLocal: '',
};

export function AnnouncementsPanel({
  school,
  authenticatedSchoolSubdomain,
  lang,
  onLoginAdmin,
}: AnnouncementsPanelProps) {
  const isAuthenticated = authenticatedSchoolSubdomain === school.subdomain;

  const [announcements, setAnnouncements] = useState<SchoolAnnouncement[]>([]);
  const [totalCount, setTotalCount] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [searchQuery, setSearchQuery] = useState('');
  const [audienceFilter, setAudienceFilter] = useState('ALL');
  const [activeOnly, setActiveOnly] = useState(false);

  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState<SchoolAnnouncement | null>(null);
  const [form, setForm] = useState<AnnouncementFormValues>(emptyForm);
  const [saving, setSaving] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  // Ek baar mount par liya gaya "abhi" — expiry badge ke liye kaafi hai.
  const [nowMs] = useState(() => Date.now());

  const reload = useCallback(async () => {
    try {
      const response = await listAnnouncements({
        audience: audienceFilter,
        searchQuery: searchQuery.trim() || undefined,
        active: activeOnly || undefined,
        limit: 50,
        offset: 0,
      });
      setAnnouncements(response.announcements);
      setTotalCount(response.totalCount);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'सूचनाएं लोड नहीं हो सकीं।');
    } finally {
      setLoading(false);
    }
  }, [audienceFilter, searchQuery, activeOnly]);

  useEffect(() => {
    if (!isAuthenticated) return;
    let cancelled = false;
    void (async () => {
      setLoading(true);
      try {
        const response = await listAnnouncements({
          audience: audienceFilter,
          searchQuery: searchQuery.trim() || undefined,
          active: activeOnly || undefined,
          limit: 50,
          offset: 0,
        });
        if (!cancelled) {
          setAnnouncements(response.announcements);
          setTotalCount(response.totalCount);
          setError(null);
        }
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'सूचनाएं लोड नहीं हो सकीं।');
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [isAuthenticated, audienceFilter, searchQuery, activeOnly]);

  const openCreate = () => {
    setEditing(null);
    setForm(emptyForm);
    setShowForm((previous) => !previous);
  };

  const openEdit = (announcement: SchoolAnnouncement) => {
    setEditing(announcement);
    setForm({
      title: announcement.title,
      body: announcement.body,
      audience: announcement.audience,
      className: announcement.className ?? '',
      pinned: announcement.pinned,
      expiresAtLocal: announcement.expiresAt
        ? new Date(announcement.expiresAt).toISOString().slice(0, 16)
        : '',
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
      body: form.body,
      audience: form.audience,
      className: form.className || null,
      pinned: form.pinned,
      expiresAt: form.expiresAtLocal ? new Date(form.expiresAtLocal).toISOString() : null,
    };
    try {
      if (editing) {
        await updateAnnouncement(editing.id, { ...payload, expectedVersion: editing.version });
        setNotice('सूचना अपडेट हो गई।');
      } else {
        await createAnnouncement(payload);
        setNotice('सूचना प्रकाशित हो गई।');
      }
      setShowForm(false);
      setEditing(null);
      setForm(emptyForm);
      await reload();
    } catch (err) {
      if (err instanceof ApiError && err.code === 'ANNOUNCEMENT_CONFLICT') {
        setError('यह सूचना अभी किसी और ने बदल दी थी। सूची ताज़ा लोड हो गई है — कृपया फिर से बदलें।');
        setShowForm(false);
        setEditing(null);
        setForm(emptyForm);
        await reload();
      } else {
        setError(err instanceof Error ? err.message : 'सूचना सेव नहीं हो सकी।');
      }
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (announcement: SchoolAnnouncement) => {
    if (!window.confirm(`"${announcement.title}" हटाएं? यह वापस नहीं आएगी।`)) return;
    setError(null);
    setNotice(null);
    setDeletingId(announcement.id);
    try {
      await deleteAnnouncement(announcement.id);
      setNotice('सूचना हटा दी गई।');
      await reload();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'सूचना हटाई नहीं जा सकी।');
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

  return (
    <div className="space-y-6">
      <div className="pm-card p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-h2 sm:text-h1 font-bold text-navy-950 flex items-center gap-2">
            <Megaphone className="w-6 h-6 text-amber-700" aria-hidden="true" />
            सूचनाएं (Announcements)
          </h1>
          <div className="text-caption text-fg-muted mt-0.5 font-mono">
            सबडोमेन: {schoolLabel(school.subdomain)} · कुल सूचनाएं: {totalCount}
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
          <span>{showForm && !editing ? 'फॉर्म बंद करें' : 'नई सूचना लिखें'}</span>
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
            {editing ? 'सूचना बदलें' : 'नई सूचना लिखें'}
          </h2>
          <div>
            <label className="pm-label" htmlFor="announcement-title">
              शीर्षक (Title) <span className="text-danger-600" aria-hidden="true">*</span>
            </label>
            <input
              id="announcement-title"
              type="text"
              required
              value={form.title}
              onChange={(e) => setForm((prev) => ({ ...prev, title: e.target.value }))}
              placeholder="उदा. कल स्कूल बंद रहेगा"
              className="pm-input"
            />
          </div>
          <div>
            <label className="pm-label" htmlFor="announcement-body">
              विवरण (Details) <span className="text-danger-600" aria-hidden="true">*</span>
            </label>
            <textarea
              id="announcement-body"
              rows={4}
              required
              value={form.body}
              onChange={(e) => setForm((prev) => ({ ...prev, body: e.target.value }))}
              placeholder="पूरी सूचना साफ़ भाषा में लिखें..."
              className="pm-input"
            />
          </div>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="pm-label" htmlFor="announcement-audience">
                किसके लिए (Audience)
              </label>
              <select
                id="announcement-audience"
                value={form.audience}
                onChange={(e) =>
                  setForm((prev) => ({
                    ...prev,
                    audience: e.target.value as AnnouncementAudience,
                  }))
                }
                className="pm-input"
              >
                {ANNOUNCEMENT_AUDIENCE_ORDER.map((audience) => (
                  <option key={audience} value={audience}>
                    {ANNOUNCEMENT_AUDIENCE_LABELS[audience].bilingual}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="pm-label" htmlFor="announcement-class">
                कक्षा (खाली = सभी कक्षाएं)
              </label>
              <select
                id="announcement-class"
                value={form.className}
                onChange={(e) => setForm((prev) => ({ ...prev, className: e.target.value }))}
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
              <label className="pm-label" htmlFor="announcement-expiry">
                कब तक दिखे (Expires At)
              </label>
              <input
                id="announcement-expiry"
                type="datetime-local"
                value={form.expiresAtLocal}
                onChange={(e) => setForm((prev) => ({ ...prev, expiresAtLocal: e.target.value }))}
                className="pm-input"
              />
              <p className="pm-helper">खाली = हमेशा दिखती रहेगी।</p>
            </div>
            <label
              htmlFor="announcement-pinned"
              className="flex items-center gap-2.5 min-h-11 text-small text-fg cursor-pointer self-end pb-2"
            >
              <input
                id="announcement-pinned"
                type="checkbox"
                checked={form.pinned}
                onChange={(e) => setForm((prev) => ({ ...prev, pinned: e.target.checked }))}
                className="h-5 w-5 shrink-0 rounded border-border-input accent-warning-700 cursor-pointer"
              />
              <span>पिन करें (सबसे ऊपर दिखे)</span>
            </label>
          </div>
          <div className="flex items-center gap-3 pt-1">
            <button type="submit" disabled={saving} className="pm-btn-amber px-5 cursor-pointer">
              {saving ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Save className="w-4 h-4" aria-hidden="true" />
              )}
              <span>
                {saving ? 'सेव हो रहा है...' : editing ? 'बदलाव सेव करें' : 'सूचना प्रकाशित करें'}
              </span>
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
            <label className="pm-label" htmlFor="announcement-search">
              खोजें (शीर्षक या विवरण)
            </label>
            <div className="relative">
              <Search aria-hidden="true" className="w-4 h-4 text-fg-muted absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                id="announcement-search"
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="सूचना खोजें..."
                className="pm-input pl-11"
              />
            </div>
          </div>
          <div className="md:col-span-4">
            <label className="pm-label" htmlFor="announcement-audience-filter">
              किसके लिए फ़िल्टर
            </label>
            <select
              id="announcement-audience-filter"
              value={audienceFilter}
              onChange={(e) => setAudienceFilter(e.target.value)}
              className="pm-input"
            >
              <option value="ALL">सभी (All Audiences)</option>
              {ANNOUNCEMENT_AUDIENCE_ORDER.filter((a) => a !== 'ALL').map((audience) => (
                <option key={audience} value={audience}>
                  {ANNOUNCEMENT_AUDIENCE_LABELS[audience].bilingual}
                </option>
              ))}
            </select>
          </div>
          <label
            htmlFor="announcement-active-only"
            className="md:col-span-3 flex items-center gap-2.5 min-h-11 text-small text-fg cursor-pointer pb-1"
          >
            <input
              id="announcement-active-only"
              type="checkbox"
              checked={activeOnly}
              onChange={(e) => setActiveOnly(e.target.checked)}
              className="h-5 w-5 shrink-0 rounded border-border-input accent-warning-700 cursor-pointer"
            />
            <span>सिर्फ़ चालू सूचनाएं</span>
          </label>
        </div>
      </div>

      {/* List */}
      <div className="pm-card overflow-hidden">
        <div className="px-5 py-3.5 border-b border-border flex items-center justify-between">
          <div className="text-sm font-bold text-fg">सभी सूचनाएं ({announcements.length})</div>
          <div className="text-xs text-fg-muted font-mono">टेनेंट: {school.subdomain}</div>
        </div>

        {loading ? (
          <div className="p-10 flex items-center justify-center gap-2 text-fg-muted text-small">
            <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
            <span>सूचनाएं लोड हो रही हैं...</span>
          </div>
        ) : announcements.length === 0 ? (
          <div className="pm-empty">
            <span className="pm-empty-icon" aria-hidden="true">
              <Megaphone className="w-6 h-6" aria-hidden="true" />
            </span>
            <p className="text-small font-medium text-fg-muted">अभी कोई सूचना नहीं है।</p>
            <p className="text-small text-fg-muted mt-1">
              पहली सूचना लिखकर अभिभावकों तक पहुँचाएं — वह पब्लिक सूची में अपने-आप दिखेगी।
            </p>
          </div>
        ) : (
          <ul className="divide-y divide-border">
            {announcements.map((announcement) => {
              const expired =
                announcement.expiresAt !== null &&
                new Date(announcement.expiresAt).getTime() <= nowMs;
              return (
                <li key={announcement.id} className="p-5 flex items-start gap-4">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-bold text-fg">{announcement.title}</span>
                      {announcement.pinned && (
                        <span className="pm-badge pm-badge-amber">
                          <Pin className="w-3 h-3" aria-hidden="true" />
                          पिन
                        </span>
                      )}
                      {expired && (
                        <span className="rounded-full bg-danger-100 text-danger-800 px-2.5 py-0.5 text-caption font-bold">
                          एक्सपायर
                        </span>
                      )}
                    </div>
                    <p className="mt-1 text-small text-fg-muted leading-relaxed line-clamp-2">
                      {announcement.body}
                    </p>
                    <div className="mt-2 text-caption text-fg-faint flex flex-wrap gap-x-3 gap-y-1">
                      <span>{ANNOUNCEMENT_AUDIENCE_LABELS[announcement.audience][lang]}</span>
                      <span>{announcement.className ?? 'सभी कक्षाएं'}</span>
                      <span>प्रकाशित: {toDateKey(announcement.publishedAt)}</span>
                      {announcement.expiresAt && (
                        <span>समाप्ति: {toDateKey(announcement.expiresAt)}</span>
                      )}
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => openEdit(announcement)}
                      className="pm-btn-ghost min-h-11 px-2.5 cursor-pointer"
                      aria-label={`${announcement.title} बदलें`}
                    >
                      <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      disabled={deletingId === announcement.id}
                      onClick={() => void handleDelete(announcement)}
                      className="pm-btn-ghost min-h-11 px-2.5 cursor-pointer"
                      aria-label={`${announcement.title} हटाएं`}
                    >
                      {deletingId === announcement.id ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Trash2 className="w-3.5 h-3.5 text-danger-700" aria-hidden="true" />
                      )}
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
}
