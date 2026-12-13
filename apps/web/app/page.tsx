'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AdmissionLead,
  CreateLeadInput,
  DashboardCounts,
  LeadQueryInput,
  LeadStatus,
  PublicSchool,
  SchoolAnnouncement,
  SchoolStudent,
  RegisterSchoolApiInput,
  SignupApiInput,
  UpdateSchoolApiInput,
  normalizeSubdomain,
} from '@pragya/shared';
import {
  ApiError,
  changePassword,
  forgotPassword as apiForgotPassword,
  resetPassword as apiResetPassword,
  currentSession,
  invalidateSchoolsCache,
  createInquiry,
  convertLeadToStudent,
  listPublicAnnouncements,
  createSchool,
  exportLeadsCsv,
  listLeads,
  listSchools,
  login,
  logout,
  lookupReference,
  saveSchoolSettings,
  signupSchool,
  updateLead,
} from '../lib/api-client';
import { LanguageMode, UI_TEXT } from '../lib/i18n';
import { PublicAdmissionForm } from '../components/public-admission-form';
import { AdminDashboard } from '../components/admin-dashboard';
import { StudentsPanel } from '../components/students-panel';
import { SchoolsDirectory } from '../components/schools-directory';
import { AttendancePanel } from '../components/attendance-panel';
import { AnnouncementsPanel } from '../components/announcements-panel';
import { StaffPanel } from '../components/staff-panel';
import { ExamsPanel } from '../components/exams-panel';
import { TimetablePanel } from '../components/timetable-panel';
import { ParentsPanel } from '../components/parents-panel';
import { SchoolSettingsPanel } from '../components/school-settings-panel';
import { NewSchoolConfigPanel } from '../components/new-school-config-panel';
import { SchoolSignupPanel } from '../components/school-signup-panel';
import { AuditTrailPanel } from '../components/audit-trail-panel';
import { Globe, GraduationCap, Loader2, Phone, Shield } from 'lucide-react';
import { schoolFromPath, schoolLabel, schoolUrl } from '../lib/app-config';
import { BrandLogo } from '../components/brand-logo';

type ActiveTab =
  | 'schools'
  | 'public_form'
  | 'admin_leads'
  | 'students'
  | 'attendance'
  | 'announcements'
  | 'staff'
  | 'exams'
  | 'timetable'
  | 'parents'
  | 'school_settings'
  | 'new_school'
  | 'signup'
  | 'activity';

const STORAGE_KEYS = {
  ACTIVE_SUBDOMAIN: 'pragya_mitra_active_subdomain_v2',
  LANG: 'pragya_mitra_lang_v2',
};

export default function PragyaMitraApp() {
  const [schools, setSchools] = useState<PublicSchool[]>([]);
  const [leads, setLeads] = useState<AdmissionLead[]>([]);
  const [leadsHasMore, setLeadsHasMore] = useState(false);
  const [leadsLoadingMore, setLeadsLoadingMore] = useState(false);
  const [dashboardCounts, setDashboardCounts] = useState<DashboardCounts | null>(null);
  const [activeSubdomain, setActiveSubdomain] = useState<string>('');
  const [sessionSchool, setSessionSchool] = useState<PublicSchool | null>(null);
  const [activeTab, setActiveTab] = useState<ActiveTab>('public_form');
  const [lang, setLang] = useState<LanguageMode>('hi');
  const [loading, setLoading] = useState(true);
  const [globalError, setGlobalError] = useState<string | null>(null);
  const [resetToken, setResetToken] = useState<string>('');

  const refreshLeads = useCallback(async () => {
    try {
      const response = await listLeads();
      setLeads(response.leads);
      setLeadsHasMore(response.hasMore);
      setDashboardCounts(response.counts);
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) {
        setSessionSchool(null);
        setLeads([]);
        setLeadsHasMore(false);
        return;
      }
      throw error;
    }
  }, []);

  const handleLoadMoreLeads = useCallback(async () => {
    if (leadsLoadingMore || !leadsHasMore) return;
    setLeadsLoadingMore(true);
    try {
      const response = await listLeads({ limit: 200, offset: leads.length });
      setLeads((previous) => {
        const seen = new Set(previous.map((l) => l.id));
        return [...previous, ...response.leads.filter((l) => !seen.has(l.id))];
      });
      setLeadsHasMore(response.hasMore);
      setDashboardCounts(response.counts);
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) {
        setSessionSchool(null);
        setLeads([]);
        setLeadsHasMore(false);
        return;
      }
      throw error;
    } finally {
      setLeadsLoadingMore(false);
    }
  }, [leads.length, leadsHasMore, leadsLoadingMore]);

  useEffect(() => {
    let cancelled = false;

    void (async () => {
      const savedLang = localStorage.getItem(STORAGE_KEYS.LANG);
      if (savedLang === 'en' || savedLang === 'hi') setLang(savedLang);

      try {
        // Schools + session parallel me lao (waterfall nahi) — pehla paint jaldi.
        const [loadedSchools, session] = await Promise.all([
          listSchools(),
          currentSession().catch(() => null),
        ]);
        if (cancelled) return;
        setSchools(loadedSchools);

        const params = new URLSearchParams(window.location.search);
        const resetTokenParam = params.get('reset_token') ?? '';
        if (resetTokenParam) {
          setResetToken(resetTokenParam);
          // Email link se seedha password-set screen par le jao (Settings ka
          // password section reset-mode me khulega).
          setActiveTab('school_settings');
        }
        const pathSchool = schoolFromPath(window.location.pathname);
        const querySchool = normalizeSubdomain(params.get('school') || '');
        const savedSubdomain = localStorage.getItem(STORAGE_KEYS.ACTIVE_SUBDOMAIN) || '';
        const hostSchool = resolveHostSchool(window.location.hostname, loadedSchools);
        // Canonical: /@handle seedha. Phir legacy ?school=, phir subdomain host,
        // phir pehle saved school. (Pehele wale dono purane links chalate rahenge.)
        const candidate = [pathSchool, querySchool, hostSchool, savedSubdomain].find((value) =>
          loadedSchools.some((school) => school.subdomain === normalizeSubdomain(value))
        );

        setActiveSubdomain(
          normalizeSubdomain(candidate || '') || loadedSchools[0]?.subdomain || ''
        );

        // Koi specific school URL/saved se nahi mila (bare domain) to homepage
        // schools directory hai — JustDial-style discovery. Deep links par
        // seedha usi school ka form khulta rahega (candidate mila to yahan nahi aate).
        if (!candidate && !resetTokenParam) {
          setActiveTab('schools');
        }

        if (cancelled) return;
        if (session) {
          setSessionSchool(session);
          setActiveSubdomain(session.subdomain);
          const response = await listLeads();
          if (!cancelled) {
            setLeads(response.leads);
            setLeadsHasMore(response.hasMore);
            setDashboardCounts(response.counts);
          }
        }
      } catch (error) {
        if (!cancelled) {
          setGlobalError(
            error instanceof Error
              ? error.message
              : 'सिस्टम से कनेक्ट नहीं हो सका। कृपया पुनः प्रयास करें।'
          );
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, []);

  const activeSchool = useMemo(
    () =>
      schools.find(
        (school) => normalizeSubdomain(school.subdomain) === normalizeSubdomain(activeSubdomain)
      ) ||
      schools[0] ||
      null,
    [schools, activeSubdomain]
  );

  const [publicAnnouncements, setPublicAnnouncements] = useState<SchoolAnnouncement[]>([]);

  useEffect(() => {
    if (!activeSchool) return;
    let cancelled = false;
    const subdomain = activeSchool.subdomain;
    void (async () => {
      try {
        const items = await listPublicAnnouncements(subdomain, 'PARENTS');
        if (!cancelled) setPublicAnnouncements(items);
      } catch {
        if (!cancelled) setPublicAnnouncements([]);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [activeSchool]);

  const handleSwitchSubdomain = (newSubdomain: string) => {
    const normalized = normalizeSubdomain(newSubdomain);
    setActiveSubdomain(normalized);
    localStorage.setItem(STORAGE_KEYS.ACTIVE_SUBDOMAIN, normalized);
  };

  const handleToggleLang = () => {
    const next = lang === 'hi' ? 'en' : 'hi';
    setLang(next);
    localStorage.setItem(STORAGE_KEYS.LANG, next);
  };

  // Document language ko UI language ke saath sync rakho: screen readers,
  // browser spellcheck aur translation tools isi se bhasha pahchante hain.
  // Layout ka server default 'hi' hai, isliye effect se override karte hain.
  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);

  const handleSubmitPublicInquiry = async (input: CreateLeadInput): Promise<AdmissionLead> => {
    if (!activeSchool) throw new Error('कोई स्कूल चयनित नहीं है।');
    return createInquiry({ ...input, schoolSubdomain: activeSchool.subdomain });
  };

  const handleLoginAdmin = async (email: string, password: string): Promise<boolean> => {
    try {
      const authenticated = await login(email, password);
      setSessionSchool(authenticated);
      setActiveSubdomain(authenticated.subdomain);
      localStorage.setItem(STORAGE_KEYS.ACTIVE_SUBDOMAIN, authenticated.subdomain);
      await refreshLeads();
      return true;
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) return false;
      throw error;
    }
  };

  const handleLogoutAdmin = async (): Promise<void> => {
    await logout();
    setSessionSchool(null);
    setLeads([]);
    setLeadsHasMore(false);
  };

  const handleUpdateLead = async (
    leadId: string,
    updates: { status?: LeadStatus; notes?: string; expectedVersion?: number }
  ): Promise<void> => {
    if (!sessionSchool) throw new Error('कृपया पहले एडमिन लॉगिन करें।');
    try {
      const updated = await updateLead(leadId, updates);
      setLeads((previous) =>
        previous.map((lead) => (lead.id === updated.id ? updated : lead))
      );
    } catch (error) {
      // Kisi aur ne saath hi lead badal di: taza list lao, taaki agla try naye
      // version par ho (warna user baar-baar 409 dekhta rahega).
      if (error instanceof ApiError && error.code === 'LEAD_CONFLICT') {
        await refreshLeads().catch(() => undefined);
        throw new Error(
          'यह लीड अभी किसी और ने बदल दी थी। ताज़ा जानकारी लोड कर दी गई है — कृपया फिर से बदलें।'
        );
      }
      throw error;
    }
  };

  const handleConvertLeadToStudent = async (leadId: string): Promise<SchoolStudent> =>
    convertLeadToStudent(leadId);

  const handleSaveSchoolSettings = async (input: UpdateSchoolApiInput): Promise<void> => {
    if (!activeSchool || sessionSchool?.subdomain !== activeSchool.subdomain) {
      throw new Error('आपको इस स्कूल के एडमिन के रूप में लॉग इन होना चाहिए।');
    }
    const updated = await saveSchoolSettings(activeSchool.subdomain, input);
    setSchools((previous) =>
      previous.map((school) => (school.subdomain === updated.subdomain ? updated : school))
    );
    setSessionSchool((previous) =>
      previous?.subdomain === updated.subdomain ? updated : previous
    );
  };

  const handleCreateSchoolByConfig = async (
    input: RegisterSchoolApiInput,
    platformToken: string
  ): Promise<PublicSchool> => {
    const created = await createSchool(input, platformToken);
    invalidateSchoolsCache();
    setSchools((previous) => [...previous, created]);
    handleSwitchSubdomain(created.subdomain);
    return created;
  };

  const handleSignupSchool = async (input: SignupApiInput): Promise<PublicSchool> => {
    const created = await signupSchool(input);
    invalidateSchoolsCache();
    setSchools((previous) => [...previous, created]);
    setSessionSchool(created);
    setActiveSubdomain(created.subdomain);
    localStorage.setItem(STORAGE_KEYS.ACTIVE_SUBDOMAIN, created.subdomain);
    return created;
  };

  const handleChangePassword = async (currentPassword: string, newPassword: string): Promise<void> => {
    await changePassword(currentPassword, newPassword);
  };

  const handleForgotPassword = async (email: string): Promise<void> => {
    await apiForgotPassword(email);
  };

  const handleResetPassword = async (newPassword: string): Promise<void> => {
    if (!resetToken) throw new Error('Reset link नहीं मिला।');
    await apiResetPassword(resetToken, newPassword);
    setResetToken('');
  };

  if (loading) {
    return (
      <div role="status" className="min-h-screen flex items-center justify-center pm-hero">
        <div className="inline-flex items-center gap-3 text-sm font-medium text-white/85">
          <BrandLogo size={36} />
          <Loader2 className="w-4 h-4 animate-spin text-brand-400" />
          <span>प्रज्ञा मित्र लोड हो रहा है...</span>
        </div>
      </div>
    );
  }

  if (!activeSchool) {
    return (
      <div className="min-h-screen bg-surface-muted">
        {globalError && (
          <div className="max-w-3xl mx-auto pt-6 px-4">
            <p role="alert" className="pm-alert-error">
              {globalError}
            </p>
          </div>
        )}
        <SchoolSignupPanel
          existingSchools={schools}
          onSignup={handleSignupSchool}
          onSelectSchool={(subdomain) => {
            handleSwitchSubdomain(subdomain);
            setActiveTab('school_settings');
          }}
        />
      </div>
    );
  }

  const t = UI_TEXT[lang];

  return (
    <div className="min-h-screen flex flex-col bg-surface-muted text-fg">
      <header className="pm-glass-bar text-white shadow-header">
        <div className="mx-auto flex w-full max-w-shell flex-wrap items-center gap-x-4 px-4 py-2 sm:px-6 sm:py-3 lg:flex-nowrap">
          <a
            href="#top"
            onClick={(event) => {
              event.preventDefault();
              setActiveTab('public_form');
            }}
            className="inline-flex min-h-11 items-center gap-3 whitespace-nowrap shrink-0 group"
          >
            <BrandLogo size={42} />
            <span className="leading-tight">
              <span className="block font-display text-xl font-bold tracking-tight text-white group-hover:text-brand-100 transition-colors">प्रज्ञा मित्र</span>
              <span className="block text-[11px] font-semibold uppercase tracking-[0.18em] text-brand-400">Pragya Mitra</span>
            </span>
          </a>

          <nav
            aria-label="मुख्य नेविगेशन"
            className="order-3 flex w-full items-center gap-1 overflow-x-auto px-4 [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden sm:order-none sm:w-auto sm:px-0 -mx-4 sm:mx-0 lg:min-w-0 lg:flex-1 lg:justify-center"
          >
            <NavButton
              active={activeTab === 'schools'}
              onClick={() => setActiveTab('schools')}
              label={t.navSchools}
            />
            <NavButton
              active={activeTab === 'public_form'}
              onClick={() => setActiveTab('public_form')}
              label={t.navPublicForm}
            />
            <NavButton
              active={activeTab === 'admin_leads'}
              onClick={() => setActiveTab('admin_leads')}
              label={t.navAdminLeads}
            />
            <NavButton
              active={activeTab === 'students'}
              onClick={() => setActiveTab('students')}
              label={t.navStudents}
            />
            <NavButton
              active={activeTab === 'attendance'}
              onClick={() => setActiveTab('attendance')}
              label={t.navAttendance}
            />
            <NavButton
              active={activeTab === 'announcements'}
              onClick={() => setActiveTab('announcements')}
              label={t.navAnnouncements}
            />
            <NavButton
              active={activeTab === 'staff'}
              onClick={() => setActiveTab('staff')}
              label={t.navStaff}
            />
            <NavButton
              active={activeTab === 'exams'}
              onClick={() => setActiveTab('exams')}
              label={t.navExams}
            />
            <NavButton
              active={activeTab === 'timetable'}
              onClick={() => setActiveTab('timetable')}
              label={t.navTimetable}
            />
            <NavButton
              active={activeTab === 'parents'}
              onClick={() => setActiveTab('parents')}
              label={t.navParents}
            />
            <NavButton
              active={activeTab === 'school_settings'}
              onClick={() => setActiveTab('school_settings')}
              label={t.navSchoolSettings}
            />
            <NavButton
              active={activeTab === 'activity'}
              onClick={() => setActiveTab('activity')}
              label={t.navActivity}
            />
            <NavButton
              active={activeTab === 'new_school'}
              onClick={() => setActiveTab('new_school')}
              label={t.navNewSchoolConfig}
            />
            <NavButton
              active={activeTab === 'signup'}
              onClick={() => setActiveTab('signup')}
              label={t.navSignup}
            />
          </nav>

          <div className="ml-auto flex shrink-0 items-center lg:ml-0">
            <button
              type="button"
              onClick={handleToggleLang}
              className="inline-flex min-h-11 items-center justify-center px-4 text-small font-bold text-navy-950 bg-brand-500 hover:bg-brand-400 rounded-xl shadow-sm transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-on-dark"
            >
              {t.langToggleLabel}
            </button>
          </div>
        </div>
      </header>

      {/* School identity hero: naam, sheher, official link, helpline aur
          khuli kakshayein ek professional band me; switcher bhi yahin hai. */}
      <div
        className={`pm-hero text-white border-b border-white/10 shadow-header ${
          activeTab === 'schools' ? 'hidden' : ''
        }`}
      >
        <div className="mx-auto flex w-full max-w-shell flex-col gap-5 px-4 py-6 sm:px-6 lg:flex-row lg:items-end lg:justify-between">
          <div className="min-w-0">
            <div className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.18em] text-brand-400">
              <Globe className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{t.activeSubdomainLabel}:</span>
            </div>
            <p className="mt-2 font-display text-3xl font-bold leading-tight text-white">
              {lang === 'hi' ? activeSchool.displayNameHi : activeSchool.displayNameEn}
            </p>
            <p className="mt-1.5 text-sm text-navy-100/85">
              {lang === 'hi' ? activeSchool.cityHi : activeSchool.cityEn}
            </p>
            <span
              className="mt-3 inline-block rounded-md bg-white/10 px-2.5 py-1 font-mono text-xs font-semibold text-white"
              data-testid="active-subdomain-host"
            >
              {schoolUrl(activeSchool.subdomain)}
            </span>
          </div>

          <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-sm lg:justify-end">
              <span className="inline-flex items-center gap-1.5 text-navy-100">
                <Phone className="w-4 h-4 text-brand-400" aria-hidden="true" />
                <span className="text-navy-100/75">आधिकारिक व्हाट्सएप हेल्पलाइन</span>
                <span className="font-mono font-semibold tabular-nums text-white">
                  +{activeSchool.whatsappNumber}
                </span>
              </span>
              <span className="inline-flex items-start gap-1.5 text-navy-100">
                <GraduationCap className="w-4 h-4 shrink-0 text-brand-400 mt-0.5" aria-hidden="true" />
                <span>
                  <span className="text-navy-100/75">सत्र 2026-27 के लिए खुली कक्षाएं: </span>
                  <span className="font-semibold text-white">{activeSchool.classes.join(' · ')}</span>
                </span>
              </span>
            </div>

            <div className="flex flex-nowrap items-center gap-2 overflow-x-auto py-1 [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden sm:flex-wrap sm:overflow-visible lg:justify-end">
              <span className="shrink-0 text-xs font-semibold text-brand-400 mr-1">
                {t.switchSchoolLabel}:
              </span>
              {schools.map((school) => {
                const isCurrent = school.subdomain === activeSchool.subdomain;
                return (
                  <button
                    key={school.subdomain}
                    type="button"
                    onClick={() => handleSwitchSubdomain(school.subdomain)}
                    className={`inline-flex min-h-11 shrink-0 items-center justify-center px-3.5 text-caption font-mono rounded-md transition-colors whitespace-nowrap cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-on-dark ${
                      isCurrent
                        ? 'bg-brand-500 text-navy-950 font-bold shadow-sm'
                        : 'bg-white/10 text-white hover:bg-white/20'
                    }`}
                  >
                    {schoolLabel(school.subdomain)}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>

      <main className="mx-auto w-full max-w-shell flex-1 px-4 py-6 sm:px-6 sm:py-8">
        {globalError && (
          <div
            role="alert"
            className="pm-alert-error mb-6"
          >
            {globalError}
          </div>
        )}

        {activeTab === 'schools' && (
          <SchoolsDirectory
            schools={schools}
            lang={lang}
            onSelectSchool={(subdomain) => {
              handleSwitchSubdomain(subdomain);
              setActiveTab('public_form');
            }}
          />
        )}

        {activeTab === 'public_form' && (
          <PublicAdmissionForm
            key={activeSchool.subdomain}
            school={activeSchool}
            lang={lang}
            announcements={publicAnnouncements}
            onSubmitInquiry={handleSubmitPublicInquiry}
            onLookupReference={async ({ schoolSubdomain, referenceNumber, phone }) =>
              lookupReference({ schoolSubdomain, referenceNumber, phone })
            }
          />
        )}

        {activeTab === 'admin_leads' && (
          <AdminDashboard
            key={`${activeSchool.subdomain}-${sessionSchool?.subdomain ?? 'guest'}`}
            school={activeSchool}
            authenticatedSchoolSubdomain={sessionSchool?.subdomain ?? null}
            isolatedLeads={leads}
            serverCounts={dashboardCounts}
            lang={lang}
            onLoginAdmin={handleLoginAdmin}
            onLogoutAdmin={handleLogoutAdmin}
            onUpdateLead={handleUpdateLead}
            onConvertLeadToStudent={handleConvertLeadToStudent}
            onExportCsv={async (query: LeadQueryInput) => exportLeadsCsv(query, lang)}
            hasMoreLeads={leadsHasMore}
            loadingMoreLeads={leadsLoadingMore}
            onLoadMoreLeads={handleLoadMoreLeads}
          />
        )}

        {activeTab === 'students' && (
          <StudentsPanel
            key={activeSchool.subdomain}
            school={activeSchool}
            authenticatedSchoolSubdomain={sessionSchool?.subdomain ?? null}
            lang={lang}
            onLoginAdmin={handleLoginAdmin}
          />
        )}

        {activeTab === 'attendance' && (
          <AttendancePanel
            key={activeSchool.subdomain}
            school={activeSchool}
            authenticatedSchoolSubdomain={sessionSchool?.subdomain ?? null}
            lang={lang}
            onLoginAdmin={handleLoginAdmin}
          />
        )}

        {activeTab === 'announcements' && (
          <AnnouncementsPanel
            key={activeSchool.subdomain}
            school={activeSchool}
            authenticatedSchoolSubdomain={sessionSchool?.subdomain ?? null}
            lang={lang}
            onLoginAdmin={handleLoginAdmin}
          />
        )}

        {activeTab === 'staff' && (
          <StaffPanel
            key={activeSchool.subdomain}
            school={activeSchool}
            authenticatedSchoolSubdomain={sessionSchool?.subdomain ?? null}
            lang={lang}
            onLoginAdmin={handleLoginAdmin}
          />
        )}

        {activeTab === 'exams' && (
          <ExamsPanel
            key={activeSchool.subdomain}
            school={activeSchool}
            authenticatedSchoolSubdomain={sessionSchool?.subdomain ?? null}
            lang={lang}
            onLoginAdmin={handleLoginAdmin}
          />
        )}

        {activeTab === 'timetable' && (
          <TimetablePanel
            key={activeSchool.subdomain}
            school={activeSchool}
            authenticatedSchoolSubdomain={sessionSchool?.subdomain ?? null}
            lang={lang}
            onLoginAdmin={handleLoginAdmin}
          />
        )}

        {activeTab === 'parents' && (
          <ParentsPanel
            key={activeSchool.subdomain}
            school={activeSchool}
            authenticatedSchoolSubdomain={sessionSchool?.subdomain ?? null}
            lang={lang}
            onLoginAdmin={handleLoginAdmin}
          />
        )}

        {activeTab === 'school_settings' && (
          <SchoolSettingsPanel
            key={activeSchool.subdomain}
            school={activeSchool}
            authenticatedSchoolSubdomain={sessionSchool?.subdomain ?? null}
            lang={lang}
            onLoginAdmin={handleLoginAdmin}
            onSaveSchoolSettings={handleSaveSchoolSettings}
            resetToken={resetToken}
            onResetPassword={handleResetPassword}
            onChangePassword={handleChangePassword}
          />
        )}

        {activeTab === 'new_school' && (
          <NewSchoolConfigPanel
            existingSchools={schools}
            onCreateSchoolByConfig={handleCreateSchoolByConfig}
            onSelectSchoolSubdomain={(subdomain) => {
              handleSwitchSubdomain(subdomain);
              setActiveTab('public_form');
            }}
          />
        )}
        {activeTab === 'activity' && (
          <AuditTrailPanel
            key={`${activeSchool.subdomain}-${sessionSchool?.subdomain ?? 'guest'}`}
            school={activeSchool}
            isAuthenticated={sessionSchool?.subdomain === activeSchool.subdomain}
            lang={lang}
          />
        )}

        {activeTab === 'signup' && (
          <SchoolSignupPanel
            existingSchools={schools}
            onSignup={handleSignupSchool}
            onSelectSchool={(subdomain) => {
              handleSwitchSubdomain(subdomain);
              setActiveTab('school_settings');
            }}
          />
        )}
      </main>

      <footer className="bg-navy-950 text-caption text-white/75 py-4 border-t border-white/10">
        <div className="mx-auto flex w-full max-w-shell flex-col items-center justify-between gap-2 px-4 sm:px-6 sm:flex-row">
          <div className="flex items-center gap-2">
            <Shield className="w-3.5 h-3.5 text-brand-400" />
            <span>
              प्रज्ञा मित्र (Pragya Mitra) — मल्टी-टेनेंट स्कूल एडमिशन इन्क्वायरी सिस्टम · प्रत्येक
              स्कूल का सबडोमेन और डेटा पूर्णतः स्वतंत्र है
            </span>
          </div>
          <div className="font-mono">
            सक्रिय सबडोमेन: {schoolLabel(activeSchool.subdomain)}
          </div>
        </div>
      </footer>
    </div>
  );
}

function NavButton({
  active,
  onClick,
  label,
}: {
  active: boolean;
  onClick: () => void;
  label: string;
}) {
  return (
    <button
      type="button"
      aria-current={active ? 'page' : undefined}
      onClick={onClick}
      className={`inline-flex min-h-11 shrink-0 items-center rounded-control px-3 text-small transition-colors whitespace-nowrap cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-on-dark ${
        active
          ? 'bg-brand-500 font-bold text-navy-950 shadow-sm'
          : 'text-white/80 hover:bg-white/10 hover:text-white'
      }`}
    >
      {label}
    </button>
  );
}

function resolveHostSchool(hostname: string, schools: PublicSchool[]): string {
  const host = hostname.split(':')[0]?.toLowerCase() ?? '';
  const firstLabel = host.split('.')[0] ?? '';
  return schools.some((school) => school.subdomain === firstLabel) ? firstLabel : '';
}
