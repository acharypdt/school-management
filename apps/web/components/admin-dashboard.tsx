'use client';

import React, { useState, useMemo } from 'react';
import {
  AdmissionLead,
  DashboardCounts,
  LEAD_STATUS_LABELS,
  LEAD_STATUS_ORDER,
  LeadQueryInput,
  LeadStatus,
  PublicSchool,
  SchoolStudent,
  computeDashboardCounts,
  filterSchoolLeads,
  toDateKey,
} from '@pragya/shared';
import { LanguageMode, UI_TEXT } from '../lib/i18n';
import {
  ArrowRight,
  BadgeCheck,
  CalendarDays,
  CalendarRange,
  Download,
  ExternalLink,
  KeyRound,
  Lock,
  RotateCcw,
  Save,
  Search,
  ShieldCheck,
  UserPlus,
  Users,
} from 'lucide-react';
import { schoolLabel } from '../lib/app-config';
import { AdminAuthGate } from './admin-auth-gate';

interface AdminDashboardProps {
  school: PublicSchool;
  authenticatedSchoolSubdomain: string | null;
  isolatedLeads: AdmissionLead[];
  serverCounts?: DashboardCounts | null;
  lang: LanguageMode;
  onLoginAdmin: (email: string, password: string) => Promise<boolean>;
  onLogoutAdmin: () => Promise<void>;
  onUpdateLead: (
    leadId: string,
    updates: { status?: LeadStatus; notes?: string; expectedVersion?: number }
  ) => Promise<void>;
  onExportCsv: (query: LeadQueryInput) => Promise<void>;
  /** Optional: lead ko enrolled student me badlo (Students tab par dikhega). */
  onConvertLeadToStudent?: (leadId: string) => Promise<SchoolStudent>;
  hasMoreLeads?: boolean;
  loadingMoreLeads?: boolean;
  onLoadMoreLeads?: () => Promise<void>;
}

/** Status tiles ke halke category tint (NEW se ADMITTED tak badhta rang) */
const STATUS_TILE_TINTS = [
  'bg-violet-50 border-violet-200 hover:bg-violet-100',
  'bg-sky-50 border-sky-200 hover:bg-sky-100',
  'bg-amber-50 border-amber-200 hover:bg-amber-100',
  'bg-emerald-50 border-emerald-200 hover:bg-emerald-100',
  'bg-rose-50 border-rose-200 hover:bg-rose-100',
];

export function AdminDashboard({
  school,
  authenticatedSchoolSubdomain,
  isolatedLeads,
  serverCounts,
  lang,
  onLoginAdmin,
  onLogoutAdmin,
  onUpdateLead,
  onExportCsv,
  onConvertLeadToStudent,
  hasMoreLeads = false,
  loadingMoreLeads = false,
  onLoadMoreLeads,
}: AdminDashboardProps) {
  const t = UI_TEXT[lang];

  const isAuthenticatedForThisSchool =
    authenticatedSchoolSubdomain === school.subdomain;

  const [csvLoading, setCsvLoading] = useState(false);
  const [convertingLeadId, setConvertingLeadId] = useState<string | null>(null);
  const [convertedByLead, setConvertedByLead] = useState<Record<string, string>>({});
  const [actionError, setActionError] = useState<string | null>(null);

  // Filters
  const [selectedClass, setSelectedClass] = useState<string>('ALL');
  const [selectedStatus, setSelectedStatus] = useState<LeadStatus | 'ALL'>('ALL');
  const [selectedDateMode, setSelectedDateMode] = useState<string>('ALL');
  const [customDate, setCustomDate] = useState<string>('');
  const [searchQuery, setSearchQuery] = useState<string>('');

  // Local note drafts keyed by lead.id
  const [noteDrafts, setNoteDrafts] = useState<Record<string, string>>({});
  const [savedLeadId, setSavedLeadId] = useState<string | null>(null);
  const [csvExportNotice, setCsvExportNotice] = useState<string | null>(null);

  const computedCounts = useMemo(
    () => computeDashboardCounts(isolatedLeads, school.classes),
    [isolatedLeads, school.classes]
  );
  // Server counts poore dataset par bante hain, isliye paginated page ke bawajood sahi rehte hain.
  const counts = serverCounts ?? computedCounts;

  const effectiveDateFilter =
    selectedDateMode === 'CUSTOM' && customDate ? customDate : selectedDateMode;

  const filteredLeads = useMemo(
    () =>
      filterSchoolLeads(isolatedLeads, {
        className: selectedClass,
        status: selectedStatus,
        dateRange: effectiveDateFilter,
        searchQuery,
      }),
    [
      isolatedLeads,
      selectedClass,
      selectedStatus,
      effectiveDateFilter,
      searchQuery,
    ]
  );

  const handleExportCsv = async () => {
    setCsvLoading(true);
    setActionError(null);
    try {
      await onExportCsv({
        className: selectedClass,
        status: selectedStatus,
        dateRange: effectiveDateFilter,
        searchQuery,
      });
      setCsvExportNotice(`${filteredLeads.length} लीड्स CSV फ़ाइल में एक्सपोर्ट की गईं।`);
      setTimeout(() => setCsvExportNotice(null), 4000);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'CSV एक्सपोर्ट नहीं हो सका।');
    } finally {
      setCsvLoading(false);
    }
  };

  const handleResetFilters = () => {
    setSelectedClass('ALL');
    setSelectedStatus('ALL');
    setSelectedDateMode('ALL');
    setCustomDate('');
    setSearchQuery('');
  };

  const handleSaveNote = async (lead: AdmissionLead) => {
    const noteText =
      noteDrafts[lead.id] !== undefined ? noteDrafts[lead.id] : lead.notes;
    setActionError(null);
    try {
      await onUpdateLead(lead.id, { notes: noteText, expectedVersion: lead.version });
      setSavedLeadId(lead.id);
      setTimeout(() => {
        setSavedLeadId((prev) => (prev === lead.id ? null : prev));
      }, 2000);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'नोट सेव नहीं हो सका।');
    }
  };

  const handleChangeStatus = async (lead: AdmissionLead, status: LeadStatus) => {
    setActionError(null);
    try {
      await onUpdateLead(lead.id, { status, expectedVersion: lead.version });
    } catch (err) {
      // Conflict / network error yahan dikhna chahiye; warna status dropdown
      // chupchaap purani value par wapas chala jaata hai.
      setActionError(err instanceof Error ? err.message : 'स्टेटस बदला नहीं जा सका।');
    }
  };

  const handleConvertLead = async (lead: AdmissionLead) => {
    if (!onConvertLeadToStudent) return;
    setActionError(null);
    setConvertingLeadId(lead.id);
    try {
      const student = await onConvertLeadToStudent(lead.id);
      setConvertedByLead((previous) => ({ ...previous, [lead.id]: student.admissionNo }));
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'छात्र नहीं बन सका।');
    } finally {
      setConvertingLeadId(null);
    }
  };

  const getNextStatus = (current: LeadStatus): LeadStatus | null => {
    const idx = LEAD_STATUS_ORDER.indexOf(current);
    if (idx >= 0 && idx < LEAD_STATUS_ORDER.length - 1) {
      return LEAD_STATUS_ORDER[idx + 1];
    }
    return null;
  };

  if (!isAuthenticatedForThisSchool) {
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
      {/* टेनेंट आइसोलेशन और स्कूल हेडर बार */}
      <div className="pm-card p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-xs text-success-800 font-medium">
            <ShieldCheck className="w-4 h-4 text-success-700 shrink-0" />
            <span>{t.isolationBadgeText}</span>
          </div>
          <h1 className="font-display text-h2 sm:text-h1 font-bold text-navy-950 mt-1">
            {lang === 'hi' ? school.displayNameHi : school.displayNameEn} — एडमिन लीड डैशबोर्ड
          </h1>
          <div className="text-caption text-fg-muted mt-0.5 font-mono">
            सबडोमेन: {schoolLabel(school.subdomain)} · व्हाट्सएप: +{school.whatsappNumber} · एडमिन: {school.adminEmail}
          </div>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={() => void handleExportCsv()}
            disabled={csvLoading}
            className="pm-btn-primary px-4 whitespace-nowrap cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>{csvLoading ? 'एक्सपोर्ट हो रहा है...' : t.exportCsvBtn}</span>
          </button>
          <button
            type="button"
            onClick={onLogoutAdmin}
            className="pm-btn-ghost px-4 whitespace-nowrap cursor-pointer"
          >
            {t.adminLogoutBtn}
          </button>
        </div>
      </div>

      {csvExportNotice && (
        <div
          role="status"
          className="pm-alert-success"
        >
          {csvExportNotice}
        </div>
      )}

      {actionError && (
        <div
          role="alert"
          className="pm-alert-error"
        >
          {actionError}
        </div>
      )}

      {/* डैशबोर्ड काउंट्स: आज, इस सप्ताह, कुल, प्रवेश पूर्ण */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="pm-card pm-kpi-accent pm-kpi-amber pm-tilt p-5">
          <div className="flex items-start gap-3.5">
            <span className="pm-kpi-icon pm-kpi-icon-amber">
              <CalendarDays className="h-5 w-5" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <div className="text-caption font-semibold uppercase tracking-wide text-fg-muted">{t.kpiToday}</div>
              <div
                className="text-3xl font-bold font-mono tabular-nums text-fg mt-1"
                data-testid="count-today"
              >
                {counts.todayCount}
              </div>
              <div className="text-caption text-fg-muted mt-1">
                आज प्राप्त नई इन्क्वायरी
              </div>
            </div>
          </div>
        </div>

        <div className="pm-card pm-kpi-accent pm-kpi-teal pm-tilt p-5">
          <div className="flex items-start gap-3.5">
            <span className="pm-kpi-icon pm-kpi-icon-teal">
              <CalendarRange className="h-5 w-5" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <div className="text-caption font-semibold uppercase tracking-wide text-fg-muted">{t.kpiThisWeek}</div>
              <div
                className="text-3xl font-bold font-mono tabular-nums text-fg mt-1"
                data-testid="count-this-week"
              >
                {counts.thisWeekCount}
              </div>
              <div className="text-caption text-fg-muted mt-1">
                पिछले 7 दिनों में प्राप्त लीड्स
              </div>
            </div>
          </div>
        </div>

        <div className="pm-card pm-kpi-accent pm-kpi-violet pm-tilt p-5">
          <div className="flex items-start gap-3.5">
            <span className="pm-kpi-icon pm-kpi-icon-violet">
              <Users className="h-5 w-5" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <div className="text-caption font-semibold uppercase tracking-wide text-fg-muted">{t.kpiTotal}</div>
              <div
                className="text-3xl font-bold font-mono tabular-nums text-fg mt-1"
                data-testid="count-total"
              >
                {counts.totalCount}
              </div>
              <div className="text-caption text-fg-muted mt-1">
                केवल {school.subdomain} स्कूल की लीड्स
              </div>
            </div>
          </div>
        </div>

        <div className="pm-card pm-kpi-accent pm-kpi-green pm-tilt p-5">
          <div className="flex items-start gap-3.5">
            <span className="pm-kpi-icon pm-kpi-icon-green">
              <BadgeCheck className="h-5 w-5" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <div className="text-caption font-semibold uppercase tracking-wide text-fg-muted">{t.kpiAdmitted}</div>
              <div
                className="text-3xl font-bold font-mono tabular-nums text-success-700 mt-1"
                data-testid="count-admitted"
              >
                {counts.byStatus.ADMITTED}
              </div>
              <div className="text-caption text-fg-muted mt-1">
                एडमिटेड स्टेटस वाली लीड्स
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* स्टेटस के अनुसार और क्लास के अनुसार काउंट्स (Interactive Filter Breakdown) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-6 pm-card p-5">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-sm font-bold text-fg">
              {t.byStatusHeading}
            </h2>
            <span className="text-xs text-fg-muted">
              न्यू → कॉन्टैक्टेड → विज़िटेड → एडमिटेड → लॉस्ट
            </span>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
            {LEAD_STATUS_ORDER.map((statusKey, statusIndex) => {
              const isSelected = selectedStatus === statusKey;
              return (
                <button
                  key={statusKey}
                  type="button"
                  aria-pressed={isSelected}
                  onClick={() =>
                    setSelectedStatus(isSelected ? 'ALL' : statusKey)
                  }
                  className={`min-h-11 p-3 rounded-lg border text-left transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus ${
                    isSelected
                      ? 'pm-selected-dark'
                      : `text-fg ${STATUS_TILE_TINTS[statusIndex % STATUS_TILE_TINTS.length]}`
                  }`}
                >
                  <div
                    className={`text-xs font-medium truncate ${
                      isSelected ? 'text-navy-100' : 'text-fg-muted'
                    }`}
                  >
                    {lang === 'hi'
                      ? LEAD_STATUS_LABELS[statusKey].hi
                      : LEAD_STATUS_LABELS[statusKey].en}
                  </div>
                  <div className="text-xl font-bold font-mono tabular-nums mt-1">
                    {counts.byStatus[statusKey] || 0}
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        <div className="lg:col-span-6 pm-card p-5">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-sm font-bold text-fg">
              {t.byClassHeading}
            </h2>
            <span className="text-xs text-fg-muted">
              फ़िल्टर करने के लिए कक्षा चुनें
            </span>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
            {Object.entries(counts.byClass).map(([clsName, count]) => {
              const isSelected = selectedClass === clsName;
              return (
                <button
                  key={clsName}
                  type="button"
                  aria-pressed={isSelected}
                  onClick={() =>
                    setSelectedClass(isSelected ? 'ALL' : clsName)
                  }
                  className={`min-h-11 px-3 py-2.5 rounded-lg border text-left flex items-center justify-between gap-2 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus ${
                    isSelected
                      ? 'pm-selected-dark'
                      : 'bg-surface-muted text-fg border-border'
                  }`}
                >
                  <span className="text-xs font-medium truncate">{clsName}</span>
                  <span className="text-sm font-bold font-mono tabular-nums shrink-0">
                    {count}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* एडमिन फ़िल्टर बार: नाम या फोन से सर्च; क्लास, स्टेटस, डेट के अनुसार फ़िल्टर */}
      <div className="pm-card p-5 space-y-4">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-center">
          <div className="md:col-span-4">
            <label className="pm-label" htmlFor="filter-search">
              {t.filterSearchPlaceholder}
            </label>
            <div className="relative">
              <Search aria-hidden="true" className="w-4 h-4 text-fg-muted absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                id="filter-search"
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={t.filterSearchPlaceholder}
                className="pm-input pl-11"
              />
            </div>
          </div>

          <div className="md:col-span-3">
            <label className="pm-label" htmlFor="filter-class">
              कक्षा के अनुसार फ़िल्टर करें
            </label>
            <select
              id="filter-class"
              value={selectedClass}
              onChange={(e) => setSelectedClass(e.target.value)}
              className="pm-input"
            >
              <option value="ALL">{t.filterAllClasses}</option>
              {school.classes.map((cls) => (
                <option key={cls} value={cls}>
                  {cls}
                </option>
              ))}
            </select>
          </div>

          <div className="md:col-span-2">
            <label className="pm-label" htmlFor="filter-status">
              स्टेटस के अनुसार फ़िल्टर करें
            </label>
            <select
              id="filter-status"
              value={selectedStatus}
              onChange={(e) =>
                setSelectedStatus(e.target.value as LeadStatus | 'ALL')
              }
              className="pm-input"
            >
              <option value="ALL">{t.filterAllStatuses}</option>
              {LEAD_STATUS_ORDER.map((st) => (
                <option key={st} value={st}>
                  {LEAD_STATUS_LABELS[st].bilingual}
                </option>
              ))}
            </select>
          </div>

          <div className="md:col-span-3">
            <label className="pm-label" htmlFor="filter-date">
              तारीख के अनुसार फ़िल्टर करें
            </label>
            <div className="flex items-center gap-2">
              <select
                id="filter-date"
                value={selectedDateMode}
                onChange={(e) => setSelectedDateMode(e.target.value)}
                className="pm-input flex-1"
              >
                <option value="ALL">{t.filterDateAll}</option>
                <option value="TODAY">{t.filterDateToday}</option>
                <option value="THIS_WEEK">{t.filterDateWeek}</option>
                <option value="CUSTOM">विशेष तारीख (Specific Date)</option>
              </select>

              <button
                type="button"
                onClick={handleResetFilters}
                title={t.resetFiltersBtn}
                className="pm-btn-ghost min-h-11 px-3 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>रीसेट</span>
              </button>
            </div>
          </div>
        </div>

        {selectedDateMode === 'CUSTOM' && (
          <div className="flex items-center gap-3 pt-1">
            <label
              htmlFor="custom-date-filter"
              className="pm-label"
            >
              तारीख चुनें (YYYY-MM-DD):
            </label>
            <input
              id="custom-date-filter"
              type="date"
              value={customDate}
              onChange={(e) => setCustomDate(e.target.value)}
              className="pm-input w-auto"
            />
          </div>
        )}
      </div>

      {/* लीड्स की मुख्य तालिका (Leads Pipeline Table) */}
      <div className="pm-card overflow-hidden">
        <div className="px-5 py-3.5 border-b border-border flex items-center justify-between">
          <div className="text-sm font-bold text-fg">
            सभी एडमिशन लीड्स ({filteredLeads.length} / {isolatedLeads.length})
          </div>
          <div className="text-xs text-fg-muted font-mono">
            टेनेंट: {school.subdomain}
          </div>
        </div>

        {filteredLeads.length === 0 ? (
          <div className="p-10 text-center">
            <p className="text-small font-medium text-fg-muted">
              चयनित फ़िल्टर के अनुसार कोई एडमिशन लीड नहीं मिली।
            </p>
            <p className="text-small text-fg-muted mt-1">
              आप फ़िल्टर रीसेट कर सकते हैं या पब्लिक एडमिशन फॉर्म से नई इन्क्वायरी जोड़ सकते हैं।
            </p>
            <button
              type="button"
              onClick={handleResetFilters}
              className="pm-btn-primary min-h-11 mt-4"
            >
              {t.resetFiltersBtn}
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="pm-table w-full min-w-[680px] text-left border-collapse">
              <thead>
                <tr className="border-b border-border bg-surface-muted text-caption font-semibold text-fg-muted">
                  <th className="py-3 px-4">{t.tableColRef}</th>
                  <th className="py-3 px-4">{t.tableColStudent}</th>
                  <th className="py-3 px-4">{t.tableColPhone}</th>
                  <th className="py-3 px-4">{t.tableColClass}</th>
                  <th className="py-3 px-4">{t.tableColStatus}</th>
                  <th className="py-3 px-4 min-w-[260px]">{t.tableColNotes}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border text-xs">
                {filteredLeads.map((lead) => {
                  const nextStatus = getNextStatus(lead.status);
                  const currentNoteValue =
                    noteDrafts[lead.id] !== undefined
                      ? noteDrafts[lead.id]
                      : lead.notes;

                  return (
                    <tr
                      key={lead.id}
                      className="hover:bg-surface-muted/70 transition-colors align-top"
                    >
                      <td className="py-3.5 px-4 font-mono tabular-nums whitespace-nowrap">
                        <div className="font-bold text-fg">
                          {lead.referenceNumber}
                        </div>
                        <div className="text-fg-muted mt-0.5">
                          {toDateKey(lead.createdAt)}
                        </div>
                      </td>

                      <td className="py-3.5 px-4">
                        <div className="font-bold text-fg text-sm">
                          {lead.studentName}
                        </div>
                        {lead.parentName && (
                          <div className="text-fg-muted mt-0.5">
                            अभिभावक: {lead.parentName}
                          </div>
                        )}
                        {lead.message && (
                          <div className="text-fg-muted mt-1 max-w-xs leading-relaxed">
                            संदेश: &ldquo;{lead.message}&rdquo;
                          </div>
                        )}
                      </td>

                      <td className="py-3.5 px-4 font-mono tabular-nums whitespace-nowrap">
                        <div className="font-semibold text-fg">
                          {lead.phone}
                        </div>
                        <a
                          href={lead.whatsappUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex min-h-11 items-center gap-1 text-success-700 hover:underline mt-1 font-sans"
                        >
                          <span>व्हाट्सएप चैट</span>
                          <ExternalLink className="w-3 h-3" />
                        </a>
                      </td>

                      <td className="py-3.5 px-4 font-medium text-fg whitespace-nowrap">
                        {lead.className}
                      </td>

                      <td className="py-3.5 px-4">
                        <div className="space-y-2">
                          <select
                            aria-label={`${lead.studentName} का स्टेटस बदलें`}
                            value={lead.status}
                            onChange={(e) =>
                              void handleChangeStatus(lead, e.target.value as LeadStatus)
                            }
                            className="pm-input min-h-11"
                          >
                            {LEAD_STATUS_ORDER.map((st) => (
                              <option key={st} value={st}>
                                {LEAD_STATUS_LABELS[st].bilingual}
                              </option>
                            ))}
                          </select>

                          {nextStatus && (
                            <button
                              type="button"
                              onClick={() => void handleChangeStatus(lead, nextStatus)}
                              className="min-h-11 px-3 text-small text-warning-800 bg-warning-50 border border-warning-200 hover:bg-warning-100 inline-flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
                            >
                              <span>
                                अगला: {LEAD_STATUS_LABELS[nextStatus].hi}
                              </span>
                              <ArrowRight className="w-3 h-3" />
                            </button>
                          )}

                          {onConvertLeadToStudent &&
                            (convertedByLead[lead.id] ? (
                              <span
                                role="status"
                                className="inline-flex min-h-11 items-center text-caption font-semibold text-success-700"
                              >
                                ✓ छात्र बना · {convertedByLead[lead.id]}
                              </span>
                            ) : (
                              <button
                                type="button"
                                disabled={convertingLeadId === lead.id}
                                onClick={() => void handleConvertLead(lead)}
                                className="min-h-11 px-3 text-small font-medium text-navy-800 bg-navy-50 border border-navy-200 hover:bg-navy-100 inline-flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer rounded-control focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus disabled:opacity-60"
                              >
                                <UserPlus className="w-3.5 h-3.5" aria-hidden="true" />
                                <span>
                                  {convertingLeadId === lead.id ? 'बन रहा है...' : 'छात्र बनाएं'}
                                </span>
                              </button>
                            ))}
                        </div>
                      </td>

                      <td className="py-3.5 px-4">
                        <div className="flex flex-col gap-1.5">
                          <textarea
                            rows={2}
                            aria-label={`${lead.studentName} के लिए फ्री-टेक्स्ट नोट`}
                            value={currentNoteValue}
                            onChange={(e) =>
                              setNoteDrafts((prev) => ({
                                ...prev,
                                [lead.id]: e.target.value,
                              }))
                            }
                            placeholder="काउंसलर / फॉलो-अप नोट लिखें..."
                            className="pm-input"
                          />
                          <div className="flex items-center justify-between">
                            <button
                              type="button"
                              onClick={() => handleSaveNote(lead)}
                              className="pm-btn-primary min-h-11"
                            >
                              <Save className="w-3 h-3" />
                              <span>{t.saveNoteBtn}</span>
                            </button>
                            {savedLeadId === lead.id && (
                              <span role="status" className="text-caption font-medium text-success-700">
                                ✓ {t.noteSavedLabel}
                              </span>
                            )}
                          </div>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        {hasMoreLeads && onLoadMoreLeads && (
          <div className="px-5 py-4 border-t border-navy-100 bg-navy-50/60 flex flex-col sm:flex-row items-center justify-between gap-3">
            <p className="text-xs text-fg-muted">
              {filteredLeads.length} लीड्स लोड हैं — बाकी देखने के लिए और लोड करें।
            </p>
            <button
              type="button"
              onClick={() => void onLoadMoreLeads()}
              disabled={loadingMoreLeads}
              className="pm-btn-primary px-4 cursor-pointer"
            >
              {loadingMoreLeads ? 'लोड हो रहा है...' : 'और लोड करें'}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
