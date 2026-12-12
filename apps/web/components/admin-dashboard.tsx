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
  computeDashboardCounts,
  filterSchoolLeads,
  toDateKey,
} from '@pragya/shared';
import { LanguageMode, UI_TEXT } from '../lib/i18n';
import {
  ArrowRight,
  Download,
  ExternalLink,
  KeyRound,
  Lock,
  RotateCcw,
  Save,
  Search,
  ShieldCheck,
} from 'lucide-react';
import { schoolLabel } from '../lib/app-config';

interface AdminDashboardProps {
  school: PublicSchool;
  authenticatedSchoolSubdomain: string | null;
  isolatedLeads: AdmissionLead[];
  serverCounts?: DashboardCounts | null;
  lang: LanguageMode;
  onLoginAdmin: (subdomain: string, pin: string) => Promise<boolean>;
  onLogoutAdmin: () => Promise<void>;
  onUpdateLead: (
    leadId: string,
    updates: { status?: LeadStatus; notes?: string }
  ) => Promise<void>;
  onExportCsv: (query: LeadQueryInput) => Promise<void>;
  hasMoreLeads?: boolean;
  loadingMoreLeads?: boolean;
  onLoadMoreLeads?: () => Promise<void>;
}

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
  hasMoreLeads = false,
  loadingMoreLeads = false,
  onLoadMoreLeads,
}: AdminDashboardProps) {
  const t = UI_TEXT[lang];

  const isAuthenticatedForThisSchool =
    authenticatedSchoolSubdomain === school.subdomain;

  const [pinInput, setPinInput] = useState('');
  const [loginError, setLoginError] = useState<string | null>(null);
  const [loginLoading, setLoginLoading] = useState(false);
  const [csvLoading, setCsvLoading] = useState(false);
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

  const handlePinSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoginError(null);
    setLoginLoading(true);
    try {
      const ok = await onLoginAdmin(school.subdomain, pinInput.trim());
      if (!ok) {
        setLoginError('अमान्य सबडोमेन या पिन। कृपया पुनः प्रयास करें।');
      } else {
        setPinInput('');
      }
    } catch (err) {
      setLoginError(err instanceof Error ? err.message : 'लॉगिन नहीं हो सका।');
    } finally {
      setLoginLoading(false);
    }
  };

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
      await onUpdateLead(lead.id, { notes: noteText });
      setSavedLeadId(lead.id);
      setTimeout(() => {
        setSavedLeadId((prev) => (prev === lead.id ? null : prev));
      }, 2000);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'नोट सेव नहीं हो सका।');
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
      <div className="max-w-xl mx-auto my-6 pm-card p-6 sm:p-8">
        <div className="flex items-center gap-2.5 text-amber-800 text-xs font-semibold mb-2">
          <Lock className="w-4 h-4" />
          <span>
            मल्टी-टेनेंट सुरक्षा गेट · {schoolLabel(school.subdomain)}
          </span>
        </div>
        <h1 className="text-2xl font-bold text-slate-900">
          {t.adminLoginTitle} — {lang === 'hi' ? school.displayNameHi : school.displayNameEn}
        </h1>
        <p className="mt-2 text-sm text-slate-600 leading-relaxed">
          {t.adminLoginSubtitle}
        </p>

        {authenticatedSchoolSubdomain &&
          authenticatedSchoolSubdomain !== school.subdomain && (
            <div className="mt-4 p-3.5 bg-amber-50 border border-amber-200 rounded-lg text-xs text-amber-900">
              आप वर्तमान में <strong>{authenticatedSchoolSubdomain}</strong> के एडमिन के रूप में लॉग इन हैं।{' '}
              <strong>{school.subdomain}</strong> की लीड्स देखने के लिए आपको{' '}
              <strong>{school.subdomain}</strong> के एडमिन पिन से प्रमाणित करना होगा (कोई भी स्कूल दूसरे स्कूल का डेटा नहीं देख सकता)।
            </div>
          )}

        <form onSubmit={handlePinSubmit} className="mt-6 space-y-4">
          {loginError && (
            <div
              role="alert"
              className="p-3 bg-red-50 border border-red-200 rounded-lg text-xs font-medium text-red-800"
            >
              {loginError}
            </div>
          )}

          <div>
            <label
              htmlFor="admin-pin-input"
              className="block text-sm font-medium text-slate-800 mb-1.5"
            >
              {t.adminPinLabel} ({school.adminEmail})
            </label>
            <input
              id="admin-pin-input"
              type="password"
              value={pinInput}
              onChange={(e) => setPinInput(e.target.value)}
              placeholder="एडमिन पिन दर्ज करें"
              className="w-full px-3.5 py-2.5 text-sm font-mono bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-amber-600"
            />
          </div>

          <div className="flex flex-wrap items-center gap-3 pt-1">
            <button
              type="submit"
              disabled={loginLoading}
              className="pm-btn-primary px-5 py-2.5 text-xs whitespace-nowrap cursor-pointer"
            >
              <KeyRound className="w-3.5 h-3.5" />
              <span>{loginLoading ? 'लॉगिन हो रहा है...' : t.adminLoginBtn}</span>
            </button>

            <span className="text-xs text-slate-500">
              पिन भूल गए? अपने प्लेटफ़ॉर्म एडमिन से संपर्क करें।
            </span>
          </div>
        </form>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* टेनेंट आइसोलेशन और स्कूल हेडर बार */}
      <div className="pm-card p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-xs text-emerald-800 font-medium">
            <ShieldCheck className="w-4 h-4 text-emerald-700 shrink-0" />
            <span>{t.isolationBadgeText}</span>
          </div>
          <h1 className="text-xl sm:text-2xl font-bold text-slate-900 mt-1">
            {lang === 'hi' ? school.displayNameHi : school.displayNameEn} — एडमिन लीड डैशबोर्ड
          </h1>
          <div className="text-xs text-slate-500 mt-0.5 font-mono">
            सबडोमेन: {schoolLabel(school.subdomain)} · व्हाट्सएप: +{school.whatsappNumber} · एडमिन: {school.adminEmail}
          </div>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={() => void handleExportCsv()}
            disabled={csvLoading}
            className="pm-btn-primary px-4 py-2 text-xs whitespace-nowrap cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>{csvLoading ? 'एक्सपोर्ट हो रहा है...' : t.exportCsvBtn}</span>
          </button>
          <button
            type="button"
            onClick={onLogoutAdmin}
            className="pm-btn-ghost px-3.5 py-2 whitespace-nowrap cursor-pointer"
          >
            {t.adminLogoutBtn}
          </button>
        </div>
      </div>

      {csvExportNotice && (
        <div
          role="status"
          className="p-3.5 bg-emerald-50 border border-emerald-200 rounded-lg text-xs font-medium text-emerald-900"
        >
          {csvExportNotice}
        </div>
      )}

      {actionError && (
        <div
          role="alert"
          className="p-3.5 bg-red-50 border border-red-200 rounded-lg text-xs font-medium text-red-800"
        >
          {actionError}
        </div>
      )}

      {/* डैशबोर्ड काउंट्स: आज, इस सप्ताह, कुल, प्रवेश पूर्ण */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="pm-card pm-kpi-accent p-5">
          <div className="text-xs font-semibold uppercase tracking-wide text-slate-500">{t.kpiToday}</div>
          <div
            className="text-3xl font-bold font-mono tabular-nums text-slate-900 mt-2"
            data-testid="count-today"
          >
            {counts.todayCount}
          </div>
          <div className="text-xs text-slate-500 mt-1">
            आज प्राप्त नई इन्क्वायरी
          </div>
        </div>

        <div className="pm-card pm-kpi-accent p-5">
          <div className="text-xs font-semibold uppercase tracking-wide text-slate-500">{t.kpiThisWeek}</div>
          <div
            className="text-3xl font-bold font-mono tabular-nums text-slate-900 mt-2"
            data-testid="count-this-week"
          >
            {counts.thisWeekCount}
          </div>
          <div className="text-xs text-slate-500 mt-1">
            पिछले 7 दिनों में प्राप्त लीड्स
          </div>
        </div>

        <div className="pm-card pm-kpi-accent p-5">
          <div className="text-xs font-semibold uppercase tracking-wide text-slate-500">{t.kpiTotal}</div>
          <div
            className="text-3xl font-bold font-mono tabular-nums text-slate-900 mt-2"
            data-testid="count-total"
          >
            {counts.totalCount}
          </div>
          <div className="text-xs text-slate-500 mt-1">
            केवल {school.subdomain} स्कूल की लीड्स
          </div>
        </div>

        <div className="pm-card pm-kpi-accent p-5">
          <div className="text-xs font-semibold uppercase tracking-wide text-slate-500">{t.kpiAdmitted}</div>
          <div
            className="text-3xl font-bold font-mono tabular-nums text-emerald-700 mt-2"
            data-testid="count-admitted"
          >
            {counts.byStatus.ADMITTED}
          </div>
          <div className="text-xs text-slate-500 mt-1">
            एडमिटेड स्टेटस वाली लीड्स
          </div>
        </div>
      </div>

      {/* स्टेटस के अनुसार और क्लास के अनुसार काउंट्स (Interactive Filter Breakdown) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-6 bg-white border border-slate-200 rounded-xl p-5">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-sm font-bold text-slate-900">
              {t.byStatusHeading}
            </h2>
            <span className="text-xs text-slate-500">
              न्यू → कॉन्टैक्टेड → विज़िटेड → एडमिटेड → लॉस्ट
            </span>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
            {LEAD_STATUS_ORDER.map((statusKey) => {
              const isSelected = selectedStatus === statusKey;
              return (
                <button
                  key={statusKey}
                  type="button"
                  onClick={() =>
                    setSelectedStatus(isSelected ? 'ALL' : statusKey)
                  }
                  className={`p-3 rounded-lg border text-left transition-colors cursor-pointer ${
                    isSelected
                      ? 'bg-navy-900 text-white border-navy-900 shadow-sm'
                      : 'bg-slate-50/70 hover:bg-slate-100 text-slate-900 border-slate-200'
                  }`}
                >
                  <div
                    className={`text-xs font-medium truncate ${
                      isSelected ? 'text-slate-200' : 'text-slate-600'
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

        <div className="lg:col-span-6 bg-white border border-slate-200 rounded-xl p-5">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-sm font-bold text-slate-900">
              {t.byClassHeading}
            </h2>
            <span className="text-xs text-slate-500">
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
                  onClick={() =>
                    setSelectedClass(isSelected ? 'ALL' : clsName)
                  }
                  className={`px-3 py-2.5 rounded-lg border text-left flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                    isSelected
                      ? 'bg-navy-900 text-white border-navy-900 shadow-sm'
                      : 'bg-slate-50/70 hover:bg-slate-100 text-slate-800 border-slate-200'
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
          <div className="md:col-span-4 relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              aria-label={t.filterSearchPlaceholder}
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={t.filterSearchPlaceholder}
              className="w-full pl-9 pr-3.5 py-2 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-amber-600"
            />
          </div>

          <div className="md:col-span-3">
            <select
              aria-label="कक्षा के अनुसार फ़िल्टर करें"
              value={selectedClass}
              onChange={(e) => setSelectedClass(e.target.value)}
              className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-amber-600"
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
            <select
              aria-label="स्टेटस के अनुसार फ़िल्टर करें"
              value={selectedStatus}
              onChange={(e) =>
                setSelectedStatus(e.target.value as LeadStatus | 'ALL')
              }
              className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-amber-600"
            >
              <option value="ALL">{t.filterAllStatuses}</option>
              {LEAD_STATUS_ORDER.map((st) => (
                <option key={st} value={st}>
                  {LEAD_STATUS_LABELS[st].bilingual}
                </option>
              ))}
            </select>
          </div>

          <div className="md:col-span-3 flex items-center gap-2">
            <select
              aria-label="तारीख के अनुसार फ़िल्टर करें"
              value={selectedDateMode}
              onChange={(e) => setSelectedDateMode(e.target.value)}
              className="flex-1 px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-amber-600"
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
              className="inline-flex items-center gap-1 px-3 py-2 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>रीसेट</span>
            </button>
          </div>
        </div>

        {selectedDateMode === 'CUSTOM' && (
          <div className="flex items-center gap-3 pt-1">
            <label
              htmlFor="custom-date-filter"
              className="text-xs font-medium text-slate-700"
            >
              तारीख चुनें (YYYY-MM-DD):
            </label>
            <input
              id="custom-date-filter"
              type="date"
              value={customDate}
              onChange={(e) => setCustomDate(e.target.value)}
              className="px-3 py-1.5 text-xs font-mono bg-white border border-slate-300 rounded-lg"
            />
          </div>
        )}
      </div>

      {/* लीड्स की मुख्य तालिका (Leads Pipeline Table) */}
      <div className="pm-card overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
          <div className="text-sm font-bold text-slate-900">
            सभी एडमिशन लीड्स ({filteredLeads.length} / {isolatedLeads.length})
          </div>
          <div className="text-xs text-slate-500 font-mono">
            टेनेंट: {school.subdomain}
          </div>
        </div>

        {filteredLeads.length === 0 ? (
          <div className="p-10 text-center">
            <p className="text-sm font-medium text-slate-800">
              चयनित फ़िल्टर के अनुसार कोई एडमिशन लीड नहीं मिली।
            </p>
            <p className="text-xs text-slate-500 mt-1">
              आप फ़िल्टर रीसेट कर सकते हैं या पब्लिक एडमिशन फॉर्म से नई इन्क्वायरी जोड़ सकते हैं।
            </p>
            <button
              type="button"
              onClick={handleResetFilters}
              className="mt-4 px-4 py-2 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg transition-colors"
            >
              {t.resetFiltersBtn}
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/80 text-xs font-semibold text-slate-600">
                  <th className="py-3 px-4">{t.tableColRef}</th>
                  <th className="py-3 px-4">{t.tableColStudent}</th>
                  <th className="py-3 px-4">{t.tableColPhone}</th>
                  <th className="py-3 px-4">{t.tableColClass}</th>
                  <th className="py-3 px-4">{t.tableColStatus}</th>
                  <th className="py-3 px-4 min-w-[260px]">{t.tableColNotes}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 text-xs">
                {filteredLeads.map((lead) => {
                  const nextStatus = getNextStatus(lead.status);
                  const currentNoteValue =
                    noteDrafts[lead.id] !== undefined
                      ? noteDrafts[lead.id]
                      : lead.notes;

                  return (
                    <tr
                      key={lead.id}
                      className="hover:bg-slate-50/70 transition-colors align-top"
                    >
                      <td className="py-3.5 px-4 font-mono tabular-nums whitespace-nowrap">
                        <div className="font-bold text-slate-900">
                          {lead.referenceNumber}
                        </div>
                        <div className="text-slate-500 mt-0.5">
                          {toDateKey(lead.createdAt)}
                        </div>
                      </td>

                      <td className="py-3.5 px-4">
                        <div className="font-bold text-slate-900 text-sm">
                          {lead.studentName}
                        </div>
                        {lead.parentName && (
                          <div className="text-slate-600 mt-0.5">
                            अभिभावक: {lead.parentName}
                          </div>
                        )}
                        {lead.message && (
                          <div className="text-slate-500 mt-1 max-w-xs leading-relaxed">
                            संदेश: &ldquo;{lead.message}&rdquo;
                          </div>
                        )}
                      </td>

                      <td className="py-3.5 px-4 font-mono tabular-nums whitespace-nowrap">
                        <div className="font-semibold text-slate-900">
                          {lead.phone}
                        </div>
                        <a
                          href={lead.whatsappUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-emerald-700 hover:underline mt-1 font-sans"
                        >
                          <span>व्हाट्सएप चैट</span>
                          <ExternalLink className="w-3 h-3" />
                        </a>
                      </td>

                      <td className="py-3.5 px-4 font-medium text-slate-900 whitespace-nowrap">
                        {lead.className}
                      </td>

                      <td className="py-3.5 px-4">
                        <div className="space-y-2">
                          <select
                            aria-label={`${lead.studentName} का स्टेटस बदलें`}
                            value={lead.status}
                            onChange={(e) =>
                              void onUpdateLead(lead.id, {
                                status: e.target.value as LeadStatus,
                              })
                            }
                            className="w-full px-2.5 py-1.5 text-xs font-semibold bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-amber-600"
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
                              onClick={() =>
                                void onUpdateLead(lead.id, { status: nextStatus })
                              }
                              className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-amber-900 bg-amber-50 hover:bg-amber-100 border border-amber-200 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                            >
                              <span>
                                अगला: {LEAD_STATUS_LABELS[nextStatus].hi}
                              </span>
                              <ArrowRight className="w-3 h-3" />
                            </button>
                          )}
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
                            className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-amber-600"
                          />
                          <div className="flex items-center justify-between">
                            <button
                              type="button"
                              onClick={() => handleSaveNote(lead)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                            >
                              <Save className="w-3 h-3" />
                              <span>{t.saveNoteBtn}</span>
                            </button>
                            {savedLeadId === lead.id && (
                              <span className="text-xs font-medium text-emerald-700">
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
            <p className="text-xs text-slate-500">
              {filteredLeads.length} लीड्स लोड हैं — बाकी देखने के लिए और लोड करें।
            </p>
            <button
              type="button"
              onClick={() => void onLoadMoreLeads()}
              disabled={loadingMoreLeads}
              className="pm-btn-primary px-4 py-2 text-xs cursor-pointer"
            >
              {loadingMoreLeads ? 'लोड हो रहा है...' : 'और लोड करें'}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
