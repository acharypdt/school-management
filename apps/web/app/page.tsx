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
import { LanguageMode } from '../lib/i18n';
import {
  resolveModuleForRole,
  type DashboardModule,
  type PortalRole,
  type PublicSection,
} from '../lib/portal-roles';
import { schoolFromPath } from '../lib/app-config';
import { BrandLogo } from '../components/brand-logo';
import { PublicAdmissionForm } from '../components/public-admission-form';
import { AdminDashboard } from '../components/admin-dashboard';
import { StudentsPanel } from '../components/students-panel';
import { SchoolsDirectory } from '../components/schools-directory';
import { AttendancePanel } from '../components/attendance-panel';
import { AnnouncementsPanel } from '../components/announcements-panel';
import { StaffPanel } from '../components/staff-panel';
import { ExamsPanel } from '../components/exams-panel';
import { FeesPanel } from '../components/fees-panel';
import { TimetablePanel } from '../components/timetable-panel';
import { ParentsPanel } from '../components/parents-panel';
import { SchoolSettingsPanel } from '../components/school-settings-panel';
import { NewSchoolConfigPanel } from '../components/new-school-config-panel';
import { SchoolSignupPanel } from '../components/school-signup-panel';
import { AuditTrailPanel } from '../components/audit-trail-panel';
import { SchoolNavbar } from '../components/site/school-navbar';
import { SchoolHome } from '../components/site/school-home';
import { SchoolAboutPage, SchoolContactPage } from '../components/site/school-about-contact';
import { SchoolAcademicsPage } from '../components/site/school-academics';
import { SchoolFooter } from '../components/site/school-footer';
import { RolePortalGate } from '../components/portal/role-portal-gate';
import { ParentStudentPortal } from '../components/portal/parent-student-portal';
import { RoleDashboardShell } from '../components/portal/role-dashboard-shell';
import { Loader2 } from 'lucide-react';

type ViewMode = 'website' | 'portal';

const STORAGE_KEYS = {
  ACTIVE_SUBDOMAIN: 'pragya_mitra_active_subdomain_v2',
  LANG: 'pragya_mitra_lang_v2',
  PORTAL_ROLE: 'pragya_mitra_portal_role_v1',
};

export default function PragyaMitraApp() {
  const [schools, setSchools] = useState<PublicSchool[]>([]);
  const [leads, setLeads] = useState<AdmissionLead[]>([]);
  const [leadsHasMore, setLeadsHasMore] = useState(false);
  const [leadsLoadingMore, setLeadsLoadingMore] = useState(false);
  const [dashboardCounts, setDashboardCounts] = useState<DashboardCounts | null>(null);
  const [activeSubdomain, setActiveSubdomain] = useState<string>('');
  const [sessionSchool, setSessionSchool] = useState<PublicSchool | null>(null);

  // Two-mode architecture: Institutional Website vs Role-Based Portal
  const [viewMode, setViewMode] = useState<ViewMode>('website');
  const [publicSection, setPublicSection] = useState<PublicSection>('home');
  const [portalRole, setPortalRole] = useState<PortalRole>('principal');
  const [parentPortalEntered, setParentPortalEntered] = useState(false);
  const [dashboardModule, setDashboardModule] = useState<DashboardModule>('overview');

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

      const savedRole = localStorage.getItem(STORAGE_KEYS.PORTAL_ROLE);
      if (savedRole === 'principal' || savedRole === 'teacher' || savedRole === 'parent') {
        setPortalRole(savedRole);
      }

      try {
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
          setViewMode('portal');
          setPortalRole('principal');
          setParentPortalEntered(false);
          // Token URL se turant hatao — browser history / Referer me live token
          // pada rehna reset window ke dauraan leak hai.
          params.delete('reset_token');
          const query = params.toString();
          window.history.replaceState(
            {},
            '',
            `${window.location.pathname}${query ? `?${query}` : ''}${window.location.hash}`
          );
        }

        const pathSchool = schoolFromPath(window.location.pathname);
        const querySchool = normalizeSubdomain(params.get('school') || '');
        const savedSubdomain = localStorage.getItem(STORAGE_KEYS.ACTIVE_SUBDOMAIN) || '';
        const hostSchool = resolveHostSchool(window.location.hostname, loadedSchools);

        const candidate = [pathSchool, querySchool, hostSchool, savedSubdomain].find((value) =>
          loadedSchools.some((school) => school.subdomain === normalizeSubdomain(value))
        );

        setActiveSubdomain(
          normalizeSubdomain(candidate || '') || loadedSchools[0]?.subdomain || ''
        );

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

  const isAdminForActiveSchool =
    !!activeSchool && sessionSchool?.subdomain === activeSchool.subdomain;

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

  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);

  const handleSelectRole = (role: PortalRole) => {
    setPortalRole(role);
    localStorage.setItem(STORAGE_KEYS.PORTAL_ROLE, role);
    setDashboardModule((prev) => resolveModuleForRole(role, prev));
  };

  const handleOpenPortalRole = (role: PortalRole) => {
    handleSelectRole(role);
    setParentPortalEntered(role === 'parent');
    setViewMode('portal');
    if (typeof window !== 'undefined') {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const handleOpenPortalFromNavbar = () => {
    if (isAdminForActiveSchool) {
      if (portalRole === 'parent') {
        handleSelectRole('principal');
      }
      setParentPortalEntered(false);
    } else {
      setParentPortalEntered(false);
    }
    setViewMode('portal');
    if (typeof window !== 'undefined') {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const handleNavigateSection = (section: PublicSection) => {
    setPublicSection(section);
    setViewMode('website');
    if (typeof window !== 'undefined') {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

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
      setDashboardModule('overview');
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
    setDashboardCounts(null);
    setDashboardModule('overview');
    setViewMode('website');
    setPublicSection('home');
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
    setPortalRole('principal');
    setDashboardModule('overview');
    setViewMode('portal');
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
      <div role="status" className="min-h-screen flex items-center justify-center bg-navy-950">
        <div className="inline-flex items-center gap-3 text-sm font-medium text-white/90">
          <BrandLogo size={38} />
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
            setViewMode('website');
            setPublicSection('home');
          }}
        />
      </div>
    );
  }

  // ─── MODE 2: ROLE-BASED PORTAL & DASHBOARDS ───
  if (viewMode === 'portal') {
    if (portalRole === 'parent' && parentPortalEntered) {
      return (
        <ParentStudentPortal
          school={activeSchool}
          announcements={publicAnnouncements}
          lang={lang}
          onToggleLang={handleToggleLang}
          onSwitchRole={() => setParentPortalEntered(false)}
          onBackToWebsite={() => handleNavigateSection('home')}
          onOpenAdmissions={() => handleNavigateSection('admissions')}
        />
      );
    }

    if ((portalRole === 'principal' || portalRole === 'teacher') && isAdminForActiveSchool) {
      const safeModule = resolveModuleForRole(portalRole, dashboardModule);

      return (
        <RoleDashboardShell
          role={portalRole}
          school={activeSchool}
          activeModule={safeModule}
          lang={lang}
          leads={leads}
          counts={dashboardCounts}
          announcements={publicAnnouncements}
          onSelectModule={(mod) => setDashboardModule(resolveModuleForRole(portalRole, mod))}
          onSwitchRole={(nextRole) => {
            handleSelectRole(nextRole);
            if (nextRole === 'parent') {
              setParentPortalEntered(true);
            } else {
              setParentPortalEntered(false);
            }
          }}
          onToggleLang={handleToggleLang}
          onBackToWebsite={() => handleNavigateSection('home')}
          onLogout={handleLogoutAdmin}
        >
          {safeModule === 'admin_leads' && (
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

          {safeModule === 'students' && (
            <StudentsPanel
              key={activeSchool.subdomain}
              school={activeSchool}
              authenticatedSchoolSubdomain={sessionSchool?.subdomain ?? null}
              lang={lang}
              onLoginAdmin={handleLoginAdmin}
            />
          )}

          {safeModule === 'attendance' && (
            <AttendancePanel
              key={activeSchool.subdomain}
              school={activeSchool}
              authenticatedSchoolSubdomain={sessionSchool?.subdomain ?? null}
              lang={lang}
              onLoginAdmin={handleLoginAdmin}
            />
          )}

          {safeModule === 'announcements' && (
            <AnnouncementsPanel
              key={activeSchool.subdomain}
              school={activeSchool}
              authenticatedSchoolSubdomain={sessionSchool?.subdomain ?? null}
              lang={lang}
              onLoginAdmin={handleLoginAdmin}
            />
          )}

          {safeModule === 'staff' && (
            <StaffPanel
              key={activeSchool.subdomain}
              school={activeSchool}
              authenticatedSchoolSubdomain={sessionSchool?.subdomain ?? null}
              lang={lang}
              onLoginAdmin={handleLoginAdmin}
            />
          )}

          {safeModule === 'exams' && (
            <ExamsPanel
              key={activeSchool.subdomain}
              school={activeSchool}
              authenticatedSchoolSubdomain={sessionSchool?.subdomain ?? null}
              lang={lang}
              onLoginAdmin={handleLoginAdmin}
            />
          )}

          {safeModule === 'fees' && (
            <FeesPanel
              key={activeSchool.subdomain}
              school={activeSchool}
              authenticatedSchoolSubdomain={sessionSchool?.subdomain ?? null}
              lang={lang}
              onLoginAdmin={handleLoginAdmin}
            />
          )}

          {safeModule === 'timetable' && (
            <TimetablePanel
              key={activeSchool.subdomain}
              school={activeSchool}
              authenticatedSchoolSubdomain={sessionSchool?.subdomain ?? null}
              lang={lang}
              onLoginAdmin={handleLoginAdmin}
            />
          )}

          {safeModule === 'parents' && (
            <ParentsPanel
              key={activeSchool.subdomain}
              school={activeSchool}
              authenticatedSchoolSubdomain={sessionSchool?.subdomain ?? null}
              lang={lang}
              onLoginAdmin={handleLoginAdmin}
            />
          )}

          {safeModule === 'school_settings' && (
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

          {safeModule === 'activity' && (
            <AuditTrailPanel
              key={`${activeSchool.subdomain}-${sessionSchool?.subdomain ?? 'guest'}`}
              school={activeSchool}
              isAuthenticated={sessionSchool?.subdomain === activeSchool.subdomain}
              lang={lang}
            />
          )}

          {safeModule === 'new_school' && (
            <NewSchoolConfigPanel
              existingSchools={schools}
              onCreateSchoolByConfig={handleCreateSchoolByConfig}
              onSelectSchoolSubdomain={(subdomain) => {
                handleSwitchSubdomain(subdomain);
                setViewMode('website');
                setPublicSection('home');
              }}
            />
          )}
        </RoleDashboardShell>
      );
    }

    return (
      <RolePortalGate
        school={activeSchool}
        schools={schools}
        selectedRole={portalRole}
        lang={lang}
        resetToken={resetToken}
        onSelectRole={handleSelectRole}
        onEnterParentPortal={() => {
          handleSelectRole('parent');
          setParentPortalEntered(true);
        }}
        onLoginAdmin={handleLoginAdmin}
        onForgotPassword={handleForgotPassword}
        onResetPassword={handleResetPassword}
        onSwitchSchool={handleSwitchSubdomain}
        onToggleLang={handleToggleLang}
        onBackToWebsite={() => handleNavigateSection('home')}
      />
    );
  }

  // ─── MODE 1: PUBLIC INSTITUTIONAL SCHOOL WEBSITE ───
  return (
    <div className="min-h-screen flex flex-col bg-surface-muted text-fg">
      <SchoolNavbar
        school={activeSchool}
        schools={schools}
        activeSection={publicSection}
        lang={lang}
        isAuthenticated={isAdminForActiveSchool}
        onNavigateSection={handleNavigateSection}
        onOpenPortal={handleOpenPortalFromNavbar}
        onToggleLang={handleToggleLang}
        onSwitchSchool={handleSwitchSubdomain}
      />

      {globalError && (
        <div className="mx-auto w-full max-w-shell px-4 pt-6 sm:px-6">
          <div role="alert" className="pm-alert-error">
            {globalError}
          </div>
        </div>
      )}

      <main className="flex-1">
        {publicSection === 'home' && (
          <SchoolHome
            school={activeSchool}
            schools={schools}
            announcements={publicAnnouncements}
            lang={lang}
            onNavigateSection={handleNavigateSection}
            onOpenPortalRole={handleOpenPortalRole}
            onToggleLang={handleToggleLang}
            onSwitchSchool={handleSwitchSubdomain}
          />
        )}

        {publicSection === 'about' && (
          <SchoolAboutPage
            school={activeSchool}
            schools={schools}
            lang={lang}
            onNavigateSection={handleNavigateSection}
            onSelectSchool={(subdomain) => {
              handleSwitchSubdomain(subdomain);
              handleNavigateSection('home');
            }}
          />
        )}

        {publicSection === 'academics' && (
          <SchoolAcademicsPage
            school={activeSchool}
            lang={lang}
            onNavigateSection={handleNavigateSection}
          />
        )}

        {publicSection === 'admissions' && (
          <div className="mx-auto w-full max-w-shell px-4 py-10 sm:px-6 sm:py-14 space-y-8">
            <div className="max-w-2xl">
              <p className="text-xs font-semibold text-brand-700">
                {lang === 'hi' ? 'प्रवेश सत्र 2026-27 · ऑनलाइन पंजीकरण' : 'Admissions 2026–27 · Online Inquiry'}
              </p>
              <h1 className="mt-2 font-display text-3xl sm:text-4xl font-bold text-navy-950">
                {lang === 'hi'
                  ? `${activeSchool.displayNameHi} — प्रवेश आवेदन फॉर्म`
                  : `${activeSchool.displayNameEn} — Admissions Desk`}
              </h1>
              <p className="mt-2 text-base text-fg-muted leading-relaxed">
                {lang === 'hi'
                  ? 'ऑनलाइन प्रवेश पूछताछ जमा करें या अपने पूर्व आवेदन के रेफरेंस नंबर की ताज़ा स्थिति जांचें।'
                  : 'Submit an online admission inquiry or check the live status of your existing reference number.'}
              </p>
            </div>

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
          </div>
        )}

        {publicSection === 'contact' && (
          <SchoolContactPage
            school={activeSchool}
            lang={lang}
            onNavigateSection={handleNavigateSection}
          />
        )}

        {publicSection === 'schools' && (
          <div className="mx-auto w-full max-w-shell px-4 py-10 sm:px-6 sm:py-14">
            <SchoolsDirectory
              schools={schools}
              lang={lang}
              onSelectSchool={(subdomain) => {
                handleSwitchSubdomain(subdomain);
                handleNavigateSection('home');
              }}
            />
          </div>
        )}

        {publicSection === 'signup' && (
          <div className="mx-auto w-full max-w-shell px-4 py-10 sm:px-6 sm:py-14">
            <SchoolSignupPanel
              existingSchools={schools}
              onSignup={handleSignupSchool}
              onSelectSchool={(subdomain) => {
                handleSwitchSubdomain(subdomain);
                handleNavigateSection('home');
              }}
            />
          </div>
        )}
      </main>

      <SchoolFooter
        school={activeSchool}
        lang={lang}
        onNavigateSection={handleNavigateSection}
        onOpenPortalRole={handleOpenPortalRole}
        onToggleLang={handleToggleLang}
      />
    </div>
  );
}

function resolveHostSchool(hostname: string, schools: PublicSchool[]): string {
  const host = hostname.split(':')[0]?.toLowerCase() ?? '';
  const firstLabel = host.split('.')[0] ?? '';
  return schools.some((school) => school.subdomain === firstLabel) ? firstLabel : '';
}
