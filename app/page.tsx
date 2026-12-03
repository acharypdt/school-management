'use client';

import React, { useState, useEffect, useMemo } from 'react';
import {
  AdmissionLead,
  LeadStatus,
  SchoolConfig,
  normalizeSubdomain,
} from '../rules/tenant-rules';
import {
  CreateLeadInput,
  NewSchoolConfigInput,
  createAdmissionLead,
  getIsolatedSchoolLeads,
  registerSchoolByConfig,
  updateLeadStatusAndNote,
} from '../lib/pragya-engine';
import { getInitialLeads, getInitialSchools } from '../lib/seed-data';
import { LanguageMode, UI_TEXT } from '../lib/i18n';
import { PublicAdmissionForm } from '../components/public-admission-form';
import { AdminDashboard } from '../components/admin-dashboard';
import { SchoolSettingsPanel } from '../components/school-settings-panel';
import { NewSchoolConfigPanel } from '../components/new-school-config-panel';
import { Globe, Shield } from 'lucide-react';

type ActiveTab = 'public_form' | 'admin_leads' | 'school_settings' | 'new_school';

const STORAGE_KEYS = {
  SCHOOLS: 'pragya_mitra_schools_v1',
  LEADS: 'pragya_mitra_leads_v1',
  ACTIVE_SUBDOMAIN: 'pragya_mitra_active_subdomain_v1',
  AUTH_SUBDOMAIN: 'pragya_mitra_auth_subdomain_v1',
};

export default function PragyaMitraApp() {
  const [schools, setSchools] = useState<SchoolConfig[]>(() => getInitialSchools());
  const [allLeads, setAllLeads] = useState<AdmissionLead[]>(() => getInitialLeads());
  const [activeSubdomain, setActiveSubdomain] = useState<string>('vidyamandir');
  const [authenticatedSchoolSubdomain, setAuthenticatedSchoolSubdomain] = useState<
    string | null
  >('vidyamandir');
  const [activeTab, setActiveTab] = useState<ActiveTab>('public_form');
  const [lang, setLang] = useState<LanguageMode>('hi');
  const [isHydrated, setIsHydrated] = useState(false);

  // Hydrate from localStorage and URL subdomain/query parameter on mount
  useEffect(() => {
    queueMicrotask(() => {
      try {
        const savedSchools = localStorage.getItem(STORAGE_KEYS.SCHOOLS);
        const parsedSchools: SchoolConfig[] = savedSchools
          ? JSON.parse(savedSchools)
          : getInitialSchools();
        if (Array.isArray(parsedSchools) && parsedSchools.length > 0) {
          setSchools(parsedSchools);
        }

        const savedLeads = localStorage.getItem(STORAGE_KEYS.LEADS);
        const parsedLeads: AdmissionLead[] = savedLeads
          ? JSON.parse(savedLeads)
          : getInitialLeads();
        if (Array.isArray(parsedLeads) && parsedLeads.length > 0) {
          setAllLeads(parsedLeads);
        }

        // Check URL query parameter ?school=<subdomain> or hostname subdomain
        const params = new URLSearchParams(window.location.search);
        const urlSchool = normalizeSubdomain(params.get('school') || '');
        const savedSub = localStorage.getItem(STORAGE_KEYS.ACTIVE_SUBDOMAIN);

        if (
          urlSchool &&
          parsedSchools.some((s) => normalizeSubdomain(s.subdomain) === urlSchool)
        ) {
          setActiveSubdomain(urlSchool);
        } else if (
          savedSub &&
          parsedSchools.some((s) => normalizeSubdomain(s.subdomain) === savedSub)
        ) {
          setActiveSubdomain(savedSub);
        }

        const savedAuth = localStorage.getItem(STORAGE_KEYS.AUTH_SUBDOMAIN);
        if (savedAuth !== null) {
          setAuthenticatedSchoolSubdomain(savedAuth || null);
        }
      } catch {
        // Ignore storage read errors in restricted frames
      } finally {
        setIsHydrated(true);
      }
    });
  }, []);

  // Persist schools & leads to localStorage after hydration
  useEffect(() => {
    if (!isHydrated) return;
    try {
      localStorage.setItem(STORAGE_KEYS.SCHOOLS, JSON.stringify(schools));
      localStorage.setItem(STORAGE_KEYS.LEADS, JSON.stringify(allLeads));
      localStorage.setItem(STORAGE_KEYS.ACTIVE_SUBDOMAIN, activeSubdomain);
      localStorage.setItem(
        STORAGE_KEYS.AUTH_SUBDOMAIN,
        authenticatedSchoolSubdomain || ''
      );
    } catch {
      // Ignore storage quota errors
    }
  }, [schools, allLeads, activeSubdomain, authenticatedSchoolSubdomain, isHydrated]);

  const currentSchool = useMemo(
    () =>
      schools.find((s) => normalizeSubdomain(s.subdomain) === activeSubdomain) ||
      schools[0],
    [schools, activeSubdomain]
  );

  // Strictly isolated leads for the current school
  // If admin is authenticated for this school, use getIsolatedSchoolLeads which enforces assertTenantAccess
  const isolatedLeadsForAdmin = useMemo(() => {
    if (authenticatedSchoolSubdomain !== currentSchool.subdomain) {
      return [];
    }
    return getIsolatedSchoolLeads(
      allLeads,
      authenticatedSchoolSubdomain,
      currentSchool.subdomain
    );
  }, [allLeads, authenticatedSchoolSubdomain, currentSchool.subdomain]);

  // Scoped leads for parent reference number lookup within the current school subdomain only
  const currentSchoolLeadsForLookup = useMemo(
    () =>
      allLeads.filter(
        (l) => normalizeSubdomain(l.schoolSubdomain) === currentSchool.subdomain
      ),
    [allLeads, currentSchool.subdomain]
  );

  const handleSubmitPublicInquiry = (input: CreateLeadInput): AdmissionLead => {
    const newLead = createAdmissionLead(currentSchool, input);
    setAllLeads((prev) => [newLead, ...prev]);
    return newLead;
  };

  const handleLoginAdmin = (subdomain: string, pin: string): boolean => {
    const targetSchool = schools.find(
      (s) => normalizeSubdomain(s.subdomain) === normalizeSubdomain(subdomain)
    );
    if (!targetSchool) return false;
    if (targetSchool.adminPin === pin) {
      setAuthenticatedSchoolSubdomain(targetSchool.subdomain);
      return true;
    }
    return false;
  };

  const handleLogoutAdmin = () => {
    setAuthenticatedSchoolSubdomain(null);
  };

  const handleUpdateLead = (
    leadId: string,
    updates: { status?: LeadStatus; notes?: string }
  ) => {
    if (!authenticatedSchoolSubdomain) return;
    setAllLeads((prev) =>
      updateLeadStatusAndNote(prev, authenticatedSchoolSubdomain, leadId, updates)
    );
  };

  const handleSaveSchoolSettings = (updatedSchool: SchoolConfig) => {
    if (authenticatedSchoolSubdomain !== updatedSchool.subdomain) return;
    setSchools((prev) =>
      prev.map((s) =>
        s.subdomain === updatedSchool.subdomain ? updatedSchool : s
      )
    );
  };

  const handleCreateSchoolByConfig = (
    configInput: NewSchoolConfigInput
  ): SchoolConfig => {
    const nextSchools = registerSchoolByConfig(schools, configInput);
    const created = nextSchools[nextSchools.length - 1];
    setSchools(nextSchools);
    return created;
  };

  const handleSwitchSubdomain = (newSubdomain: string) => {
    const normalized = normalizeSubdomain(newSubdomain);
    setActiveSubdomain(normalized);
  };

  const t = UI_TEXT[lang];

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900">
      {/* Top Bar Contract: Zone 1 (Single wordmark) — Zone 2 (4 single-line nav links) — Zone 3 (1 primary action) */}
      <header className="bg-white border-b border-slate-200 px-6 py-4 flex items-center justify-between gap-8">
        <a
          href="#top"
          onClick={(e) => {
            e.preventDefault();
            setActiveTab('public_form');
          }}
          className="text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0"
        >
          प्रज्ञा मित्र · Pragya Mitra
        </a>

        <nav
          aria-label="मुख्य नेविगेशन"
          className="flex items-center gap-6 text-sm font-medium text-slate-600 overflow-x-auto"
        >
          <button
            type="button"
            onClick={() => setActiveTab('public_form')}
            className={`py-1 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              activeTab === 'public_form'
                ? 'text-slate-900 font-bold underline underline-offset-8 decoration-2 decoration-amber-600'
                : 'hover:text-slate-900'
            }`}
          >
            {t.navPublicForm}
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('admin_leads')}
            className={`py-1 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              activeTab === 'admin_leads'
                ? 'text-slate-900 font-bold underline underline-offset-8 decoration-2 decoration-amber-600'
                : 'hover:text-slate-900'
            }`}
          >
            {t.navAdminLeads}
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('school_settings')}
            className={`py-1 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              activeTab === 'school_settings'
                ? 'text-slate-900 font-bold underline underline-offset-8 decoration-2 decoration-amber-600'
                : 'hover:text-slate-900'
            }`}
          >
            {t.navSchoolSettings}
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('new_school')}
            className={`py-1 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              activeTab === 'new_school'
                ? 'text-slate-900 font-bold underline underline-offset-8 decoration-2 decoration-amber-600'
                : 'hover:text-slate-900'
            }`}
          >
            {t.navNewSchoolConfig}
          </button>
        </nav>

        <div className="flex items-center shrink-0">
          <button
            type="button"
            onClick={() => setLang((prev) => (prev === 'hi' ? 'en' : 'hi'))}
            className="px-4 py-2 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {t.langToggleLabel}
          </button>
        </div>
      </header>

      {/* Workspace Subdomain & Multi-Tenant Context Toolbar (Below Top Header) */}
      <div className="bg-slate-900 text-slate-100 px-6 py-3 border-b border-slate-800">
        <div className="max-w-7xl mx-auto flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-3 text-xs">
            <span className="inline-flex items-center gap-1.5 text-amber-400 font-semibold">
              <Globe className="w-3.5 h-3.5" />
              <span>{t.activeSubdomainLabel}:</span>
            </span>
            <span
              className="font-mono font-bold text-white"
              data-testid="active-subdomain-host"
            >
              https://{currentSchool.subdomain}.pragyamitra.in
            </span>
            <span aria-hidden="true" className="text-slate-500">
              ·
            </span>
            <span className="text-slate-300">
              {lang === 'hi'
                ? currentSchool.displayNameHi
                : currentSchool.displayNameEn}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs text-slate-400 mr-1">
              {t.switchSchoolLabel}:
            </span>
            {schools.map((s) => {
              const isCurrent = s.subdomain === currentSchool.subdomain;
              return (
                <button
                  key={s.subdomain}
                  type="button"
                  onClick={() => handleSwitchSubdomain(s.subdomain)}
                  className={`px-3 py-1 text-xs font-mono rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    isCurrent
                      ? 'bg-amber-500 text-slate-950 font-bold'
                      : 'bg-slate-800 text-slate-300 hover:bg-slate-700 hover:text-white'
                  }`}
                >
                  {s.subdomain}.pragyamitra.in
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Main Content Workspace */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-8">
        {activeTab === 'public_form' && (
          <PublicAdmissionForm
            key={currentSchool.subdomain}
            school={currentSchool}
            schoolLeadsForLookup={currentSchoolLeadsForLookup}
            lang={lang}
            onSubmitInquiry={handleSubmitPublicInquiry}
          />
        )}

        {activeTab === 'admin_leads' && (
          <AdminDashboard
            key={currentSchool.subdomain}
            school={currentSchool}
            authenticatedSchoolSubdomain={authenticatedSchoolSubdomain}
            isolatedLeads={isolatedLeadsForAdmin}
            lang={lang}
            onLoginAdmin={handleLoginAdmin}
            onLogoutAdmin={handleLogoutAdmin}
            onUpdateLead={handleUpdateLead}
          />
        )}

        {activeTab === 'school_settings' && (
          <SchoolSettingsPanel
            key={currentSchool.subdomain}
            school={currentSchool}
            authenticatedSchoolSubdomain={authenticatedSchoolSubdomain}
            lang={lang}
            onLoginAdmin={handleLoginAdmin}
            onSaveSchoolSettings={handleSaveSchoolSettings}
          />
        )}

        {activeTab === 'new_school' && (
          <NewSchoolConfigPanel
            existingSchools={schools}
            onCreateSchoolByConfig={handleCreateSchoolByConfig}
            onSelectSchoolSubdomain={(sub) => {
              handleSwitchSubdomain(sub);
              setActiveTab('public_form');
            }}
          />
        )}
      </main>

      {/* Quiet Footer */}
      <footer className="bg-white border-t border-slate-200 px-6 py-4 text-xs text-slate-500">
        <div className="max-w-7xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Shield className="w-3.5 h-3.5 text-slate-400" />
            <span>
              प्रज्ञा मित्र (Pragya Mitra) — मल्टी-टेनेंट स्कूल एडमिशन इन्क्वायरी सिस्टम · प्रत्येक स्कूल का सबडोमेन और डेटा पूर्णतः स्वतंत्र है
            </span>
          </div>
          <div className="font-mono">
            सक्रिय सबडोमेन: {currentSchool.subdomain}.pragyamitra.in
          </div>
        </div>
      </footer>
    </div>
  );
}
