'use client';

import React, { useState } from 'react';
import {
  Activity,
  ArrowLeft,
  ArrowRight,
  Award,
  Bell,
  BookOpen,
  Building2,
  CalendarCheck,
  CalendarDays,
  CreditCard,
  GraduationCap,
  LayoutDashboard,
  LogOut,
  Menu,
  PlusCircle,
  Settings,
  ShieldCheck,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import {
  toDateKey,
  type AdmissionLead,
  type DashboardCounts,
  type PublicSchool,
  type SchoolAnnouncement,
} from '@pragya/shared';
import type { LanguageMode } from '../../lib/i18n';
import {
  groupSchoolClasses,
  type DashboardModule,
  type PortalRole,
} from '../../lib/portal-roles';
import { BrandLogo } from '../brand-logo';
import { schoolLabel } from '../../lib/app-config';

interface RoleDashboardShellProps {
  role: 'principal' | 'teacher';
  school: PublicSchool;
  activeModule: DashboardModule;
  lang: LanguageMode;
  leads: AdmissionLead[];
  counts: DashboardCounts | null;
  announcements: SchoolAnnouncement[];
  onSelectModule: (mod: DashboardModule) => void;
  onSwitchRole: (role: PortalRole) => void;
  onToggleLang: () => void;
  onBackToWebsite: () => void;
  onLogout: () => Promise<void>;
  children: React.ReactNode;
}

interface NavItemDef {
  id: DashboardModule;
  labelHi: string;
  labelEn: string;
  icon: React.ReactNode;
}

interface NavGroupDef {
  titleHi: string;
  titleEn: string;
  items: NavItemDef[];
}

export function RoleDashboardShell({
  role,
  school,
  activeModule,
  lang,
  leads,
  counts,
  announcements,
  onSelectModule,
  onSwitchRole,
  onToggleLang,
  onBackToWebsite,
  onLogout,
  children,
}: RoleDashboardShellProps) {
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const isTeacher = role === 'teacher';
  const schoolName = lang === 'hi' ? school.displayNameHi : school.displayNameEn;

  const principalGroups: NavGroupDef[] = [
    {
      titleHi: 'सारांश',
      titleEn: 'Overview',
      items: [
        {
          id: 'overview',
          labelHi: 'प्रधानाचार्य डैशबोर्ड',
          labelEn: 'Executive Overview',
          icon: <LayoutDashboard className="w-4 h-4" />,
        },
      ],
    },
    {
      titleHi: 'प्रवेश एवं शिक्षा',
      titleEn: 'Admissions & Academics',
      items: [
        { id: 'admin_leads', labelHi: 'प्रवेश लीड्स', labelEn: 'Admission Leads', icon: <UserCheck className="w-4 h-4" /> },
        { id: 'students', labelHi: 'छात्र सूची', labelEn: 'Students', icon: <GraduationCap className="w-4 h-4" /> },
        { id: 'attendance', labelHi: 'दैनिक उपस्थिति', labelEn: 'Attendance', icon: <CalendarCheck className="w-4 h-4" /> },
        { id: 'timetable', labelHi: 'समय-सारिणी', labelEn: 'Timetable', icon: <CalendarDays className="w-4 h-4" /> },
        { id: 'exams', labelHi: 'परीक्षा एवं अंक', labelEn: 'Exams & Results', icon: <Award className="w-4 h-4" /> },
        { id: 'announcements', labelHi: 'सूचना पट्ट', labelEn: 'Announcements', icon: <Bell className="w-4 h-4" /> },
      ],
    },
    {
      titleHi: 'स्टाफ, अभिभावक एवं शुल्क',
      titleEn: 'People & Finance',
      items: [
        { id: 'staff', labelHi: 'शिक्षक एवं स्टाफ', labelEn: 'Staff Directory', icon: <Users className="w-4 h-4" /> },
        { id: 'parents', labelHi: 'अभिभावक संपर्क', labelEn: 'Parents', icon: <BookOpen className="w-4 h-4" /> },
        { id: 'fees', labelHi: 'शुल्क एवं बकाया', labelEn: 'Fees & Dues', icon: <CreditCard className="w-4 h-4" /> },
      ],
    },
    {
      titleHi: 'विद्यालय प्रशासन',
      titleEn: 'Institution',
      items: [
        { id: 'school_settings', labelHi: 'विद्यालय सेटिंग्स', labelEn: 'School Settings', icon: <Settings className="w-4 h-4" /> },
        { id: 'activity', labelHi: 'गतिविधि लॉग', labelEn: 'Activity Log', icon: <Activity className="w-4 h-4" /> },
        { id: 'new_school', labelHi: 'नया स्कूल जोड़ें', labelEn: 'New School Setup', icon: <PlusCircle className="w-4 h-4" /> },
      ],
    },
  ];

  const teacherGroups: NavGroupDef[] = [
    {
      titleHi: 'शिक्षक कार्यक्षेत्र',
      titleEn: 'Faculty Desk',
      items: [
        {
          id: 'overview',
          labelHi: 'शिक्षक डेस्क',
          labelEn: 'Teacher Desk',
          icon: <LayoutDashboard className="w-4 h-4" />,
        },
        { id: 'attendance', labelHi: 'दैनिक उपस्थिति', labelEn: 'Attendance Register', icon: <CalendarCheck className="w-4 h-4" /> },
        { id: 'timetable', labelHi: 'मेरी समय-सारिणी', labelEn: 'Class Timetable', icon: <CalendarDays className="w-4 h-4" /> },
        { id: 'exams', labelHi: 'परीक्षा एवं अंक', labelEn: 'Exams & Marks', icon: <Award className="w-4 h-4" /> },
        { id: 'students', labelHi: 'छात्र सूची', labelEn: 'Student Roster', icon: <GraduationCap className="w-4 h-4" /> },
        { id: 'announcements', labelHi: 'कक्षा सूचनाएं', labelEn: 'Class Notices', icon: <Bell className="w-4 h-4" /> },
      ],
    },
  ];

  const navGroups = isTeacher ? teacherGroups : principalGroups;
  const allItems = navGroups.flatMap((g) => g.items);
  const currentNav = allItems.find((i) => i.id === activeModule) ?? allItems[0];

  const sidebarBg = isTeacher ? 'bg-[#144032]' : 'bg-[#0F2342]';
  const activeItemBg = isTeacher
    ? 'bg-brand-500 text-navy-950 font-semibold'
    : 'bg-brand-500 text-navy-950 font-semibold';

  const handleSelectNav = (id: DashboardModule) => {
    onSelectModule(id);
    setSidebarOpen(false);
  };

  const renderSidebarContent = () => (
    <div className="flex h-full flex-col text-white">
      {/* Brand + Role Header */}
      <div className="px-5 py-5 border-b border-white/10">
        <div className="flex items-center gap-3">
          <BrandLogo size={34} />
          <div className="min-w-0">
            <p className="font-display text-sm font-bold text-white truncate">{schoolName}</p>
            <p className="text-[11px] font-medium text-brand-400 truncate">
              {isTeacher
                ? lang === 'hi'
                  ? 'शिक्षक पोर्टल'
                  : 'Teacher Workspace'
                : lang === 'hi'
                ? 'प्रधानाचार्य कक्ष'
                : 'Principal Command'}
            </p>
          </div>
        </div>
      </div>

      {/* Navigation Groups */}
      <nav
        aria-label={lang === 'hi' ? 'डैशबोर्ड नेविगेशन' : 'Dashboard Navigation'}
        className="flex-1 overflow-y-auto px-3 py-4 space-y-5"
      >
        {navGroups.map((group) => (
          <div key={group.titleEn} className="space-y-1">
            <p className="px-3 pb-1 text-[11px] font-semibold uppercase tracking-wider text-white/50">
              {lang === 'hi' ? group.titleHi : group.titleEn}
            </p>
            {group.items.map((item) => {
              const active = activeModule === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  aria-current={active ? 'page' : undefined}
                  onClick={() => handleSelectNav(item.id)}
                  className={`flex w-full min-h-10 items-center gap-3 rounded-control px-3 py-2 text-left text-sm transition-colors cursor-pointer ${
                    active
                      ? activeItemBg
                      : 'text-white/80 hover:bg-white/10 hover:text-white'
                  }`}
                >
                  {item.icon}
                  <span className="truncate">{lang === 'hi' ? item.labelHi : item.labelEn}</span>
                </button>
              );
            })}
          </div>
        ))}
      </nav>

      {/* Role Switch & Footer Controls */}
      <div className="border-t border-white/10 p-3 space-y-1.5">
        <button
          type="button"
          onClick={() => onSwitchRole(isTeacher ? 'principal' : 'teacher')}
          className="flex w-full min-h-10 items-center gap-2.5 rounded-control bg-white/10 px-3 py-2 text-xs font-medium text-white hover:bg-white/15 transition-colors cursor-pointer"
        >
          <ShieldCheck className="w-4 h-4 text-brand-400 shrink-0" aria-hidden="true" />
          <span className="truncate">
            {isTeacher
              ? lang === 'hi'
                ? 'प्रधानाचार्य व्यू में बदलें'
                : 'Switch to Principal View'
              : lang === 'hi'
              ? 'शिक्षक व्यू में बदलें'
              : 'Switch to Teacher View'}
          </span>
        </button>

        <button
          type="button"
          onClick={() => onSwitchRole('parent')}
          className="flex w-full min-h-9 items-center gap-2.5 rounded-control px-3 py-1.5 text-xs text-white/75 hover:bg-white/10 hover:text-white transition-colors cursor-pointer"
        >
          <GraduationCap className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span className="truncate">
            {lang === 'hi' ? 'अभिभावक पोर्टल देखें' : 'Preview Parent Portal'}
          </span>
        </button>

        <div className="grid grid-cols-2 gap-1.5 pt-1">
          <button
            type="button"
            onClick={onBackToWebsite}
            className="flex min-h-9 items-center justify-center gap-1.5 rounded-control border border-white/15 px-2 text-xs text-white/80 hover:bg-white/10 hover:text-white cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{lang === 'hi' ? 'वेबसाइट' : 'Website'}</span>
          </button>
          <button
            type="button"
            onClick={() => {
              void onLogout();
            }}
            className="flex min-h-9 items-center justify-center gap-1.5 rounded-control border border-white/15 px-2 text-xs text-white/80 hover:bg-danger-600 hover:border-danger-600 hover:text-white transition-colors cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{lang === 'hi' ? 'लॉग आउट' : 'Log Out'}</span>
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex bg-surface-muted text-fg">
      {/* Desktop Fixed Sidebar */}
      <aside className={`hidden lg:flex lg:w-64 lg:shrink-0 lg:flex-col ${sidebarBg}`}>
        <div className="sticky top-0 h-screen">{renderSidebarContent()}</div>
      </aside>

      {/* Mobile Drawer */}
      {sidebarOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-navy-950/60"
            onClick={() => setSidebarOpen(false)}
            aria-hidden="true"
          />
          <aside className={`relative z-10 flex w-72 max-w-[85vw] flex-col ${sidebarBg} shadow-lift`}>
            <button
              type="button"
              aria-label={lang === 'hi' ? 'मेनू बंद करें' : 'Close menu'}
              onClick={() => setSidebarOpen(false)}
              className="absolute right-3 top-4 inline-flex h-9 w-9 items-center justify-center rounded-control text-white/80 hover:bg-white/10 cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
            {renderSidebarContent()}
          </aside>
        </div>
      )}

      {/* Workspace Main Column */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Clean Workspace Top Bar */}
        <header className="sticky top-0 z-20 flex h-16 items-center justify-between gap-4 border-b border-border bg-white px-4 sm:px-6">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              aria-label={lang === 'hi' ? 'मेनू खोलें' : 'Open navigation'}
              onClick={() => setSidebarOpen(true)}
              className="inline-flex lg:hidden h-10 w-10 items-center justify-center rounded-control border border-border text-navy-950 hover:bg-surface-subtle cursor-pointer"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="min-w-0">
              <h1 className="font-display text-lg font-bold text-navy-950 truncate">
                {lang === 'hi' ? currentNav.labelHi : currentNav.labelEn}
              </h1>
              <p className="text-xs text-fg-subtle truncate hidden sm:block">
                {schoolLabel(school.subdomain)} ·{' '}
                {isTeacher
                  ? lang === 'hi'
                    ? 'अकादमिक एवं कक्षा संचालन'
                    : 'Academic & Classroom Operations'
                  : lang === 'hi'
                  ? 'प्रधानाचार्य एवं प्रशासनिक नियंत्रण'
                  : 'Principal & Institutional Administration'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onToggleLang}
              className="pm-btn-ghost min-h-10 px-3 py-1.5 text-xs cursor-pointer"
            >
              {lang === 'hi' ? 'English' : 'हिंदी'}
            </button>
          </div>
        </header>

        {/* Main Workspace Canvas */}
        <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 sm:px-6 sm:py-8">
          {activeModule === 'overview' ? (
            isTeacher ? (
              <TeacherDeskOverview
                school={school}
                announcements={announcements}
                lang={lang}
                onSelectModule={onSelectModule}
              />
            ) : (
              <PrincipalExecutiveOverview
                school={school}
                leads={leads}
                counts={counts}
                announcements={announcements}
                lang={lang}
                onSelectModule={onSelectModule}
              />
            )
          ) : (
            children
          )}
        </main>
      </div>
    </div>
  );
}

function PrincipalExecutiveOverview({
  school,
  leads,
  counts,
  announcements,
  lang,
  onSelectModule,
}: {
  school: PublicSchool;
  leads: AdmissionLead[];
  counts: DashboardCounts | null;
  announcements: SchoolAnnouncement[];
  lang: LanguageMode;
  onSelectModule: (mod: DashboardModule) => void;
}) {
  const schoolName = lang === 'hi' ? school.displayNameHi : school.displayNameEn;

  const totalLeads = counts?.totalCount ?? leads.length;
  const newLeads = counts?.byStatus?.NEW ?? leads.filter((l) => l.status === 'NEW').length;
  const followups =
    (counts?.byStatus?.CONTACTED ?? leads.filter((l) => l.status === 'CONTACTED').length) +
    (counts?.byStatus?.VISITED ?? leads.filter((l) => l.status === 'VISITED').length);
  const enrolled =
    counts?.byStatus?.ADMITTED ?? leads.filter((l) => l.status === 'ADMITTED').length;

  const kpis = [
    {
      label: lang === 'hi' ? 'कुल प्रवेश पूछताछ' : 'Total Inquiries',
      value: totalLeads,
      sub: lang === 'hi' ? 'सत्र 2026-27' : 'Session 2026-27',
    },
    {
      label: lang === 'hi' ? 'नए आवेदन (लंबित)' : 'New Inquiries',
      value: newLeads,
      sub: lang === 'hi' ? 'संपर्क हेतु प्रतीक्षारत' : 'Awaiting first call',
    },
    {
      label: lang === 'hi' ? 'फ़ॉलो-अप व कैंपस विज़िट' : 'Contacted & Visits',
      value: followups,
      sub: lang === 'hi' ? 'सक्रिय परामर्श प्रक्रिया' : 'Active counseling pipeline',
    },
    {
      label: lang === 'hi' ? 'सफल नामांकन' : 'Enrolled Students',
      value: enrolled,
      sub: lang === 'hi' ? 'पूर्ण प्रवेश' : 'Confirmed admissions',
    },
  ];

  const quickActions: Array<{
    mod: DashboardModule;
    title: string;
    desc: string;
    icon: React.ReactNode;
  }> = [
    {
      mod: 'admin_leads',
      title: lang === 'hi' ? 'प्रवेश लीड्स प्रबंधित करें' : 'Manage Admission Leads',
      desc: lang === 'hi' ? 'स्थिति अपडेट करें और छात्र में बदलें' : 'Update status & convert to students',
      icon: <UserCheck className="w-5 h-5" />,
    },
    {
      mod: 'students',
      title: lang === 'hi' ? 'छात्र नामांकन रजिस्टर' : 'Student Registry',
      desc: lang === 'hi' ? 'कक्षावार छात्र प्रोफ़ाइल और रिकॉर्ड' : 'Class rosters and student profiles',
      icon: <GraduationCap className="w-5 h-5" />,
    },
    {
      mod: 'fees',
      title: lang === 'hi' ? 'शुल्क संग्रह एवं बकाया' : 'Fees & Dues Ledger',
      desc: lang === 'hi' ? 'फीस संरचना, रसीदें और बकाया सूची' : 'Fee structures, payments & dues',
      icon: <CreditCard className="w-5 h-5" />,
    },
    {
      mod: 'staff',
      title: lang === 'hi' ? 'शिक्षक एवं स्टाफ' : 'Faculty & Staff',
      desc: lang === 'hi' ? 'विद्यालय के शिक्षक व कर्मचारी रिकॉर्ड' : 'Teaching and non-teaching staff',
      icon: <Users className="w-5 h-5" />,
    },
  ];

  return (
    <div className="space-y-8">
      {/* Executive Header Strip */}
      <div className="pm-card p-6 sm:p-7 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <p className="text-xs font-semibold text-brand-700">
            {lang === 'hi' ? 'प्रधानाचार्य संचालन कक्ष' : 'Principal Command Overview'}
          </p>
          <h2 className="mt-1 font-display text-2xl font-bold text-navy-950">{schoolName}</h2>
          <p className="mt-1 text-xs text-fg-muted">
            {lang === 'hi'
              ? `${school.classes.length} सक्रिय कक्षाएं · ${announcements.length} प्रकाशित सूचनाएं`
              : `${school.classes.length} active classes · ${announcements.length} published notices`}
          </p>
        </div>
        <button
          type="button"
          onClick={() => onSelectModule('admin_leads')}
          className="pm-btn-primary px-5 py-2.5 text-sm cursor-pointer shrink-0"
        >
          <span>{lang === 'hi' ? 'प्रवेश पाइपलाइन खोलें' : 'Open Admissions Pipeline'}</span>
          <ArrowRight className="w-4 h-4" aria-hidden="true" />
        </button>
      </div>

      {/* 4 KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {kpis.map((item) => (
          <div key={item.label} className="pm-card p-5 space-y-1.5">
            <p className="text-xs font-medium text-fg-muted">{item.label}</p>
            <p className="font-display text-3xl font-bold text-navy-950 tabular-nums">
              {item.value}
            </p>
            <p className="text-[11px] text-fg-subtle">{item.sub}</p>
          </div>
        ))}
      </div>

      {/* Quick Launch + Recent Leads */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-5 space-y-3">
          <h3 className="font-display text-base font-bold text-navy-950">
            {lang === 'hi' ? 'त्वरित प्रशासनिक कार्य' : 'Quick Institutional Modules'}
          </h3>
          <div className="grid grid-cols-1 gap-3">
            {quickActions.map((item) => (
              <button
                key={item.mod}
                type="button"
                onClick={() => onSelectModule(item.mod)}
                className="pm-card p-4 text-left hover:border-navy-300 transition-colors cursor-pointer flex items-center gap-4"
              >
                <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-navy-50 text-navy-900">
                  {item.icon}
                </span>
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-navy-950 truncate">{item.title}</p>
                  <p className="text-xs text-fg-muted truncate">{item.desc}</p>
                </div>
              </button>
            ))}
          </div>
        </div>

        <div className="lg:col-span-7 pm-card p-6 space-y-4">
          <div className="flex items-center justify-between gap-4 border-b border-border pb-3">
            <h3 className="font-display text-base font-bold text-navy-950">
              {lang === 'hi' ? 'नवीनतम प्रवेश पूछताछ' : 'Recent Admission Inquiries'}
            </h3>
            <button
              type="button"
              onClick={() => onSelectModule('admin_leads')}
              className="text-xs font-semibold text-navy-800 hover:underline cursor-pointer"
            >
              {lang === 'hi' ? 'सभी देखें' : 'View all'}
            </button>
          </div>

          {leads.length === 0 ? (
            <p className="text-sm text-fg-muted py-6 text-center">
              {lang === 'hi'
                ? 'अभी कोई प्रवेश पूछताछ दर्ज नहीं है।'
                : 'No admission inquiries recorded yet.'}
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-border text-left text-xs text-fg-subtle">
                    <th className="py-2 pr-3 font-semibold">{lang === 'hi' ? 'छात्र' : 'Student'}</th>
                    <th className="py-2 pr-3 font-semibold">{lang === 'hi' ? 'कक्षा' : 'Class'}</th>
                    <th className="py-2 pr-3 font-semibold">{lang === 'hi' ? 'स्थिति' : 'Status'}</th>
                    <th className="py-2 font-semibold text-right">{lang === 'hi' ? 'दिनांक' : 'Date'}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {leads.slice(0, 6).map((lead) => (
                    <tr key={lead.id}>
                      <td className="py-2.5 pr-3 font-medium text-navy-950">{lead.studentName}</td>
                      <td className="py-2.5 pr-3 text-fg-muted">{lead.className}</td>
                      <td className="py-2.5 pr-3 text-xs font-semibold text-navy-800">
                        {lead.status}
                      </td>
                      <td className="py-2.5 text-right font-mono text-xs text-fg-subtle tabular-nums">
                        {toDateKey(lead.createdAt)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function TeacherDeskOverview({
  school,
  announcements,
  lang,
  onSelectModule,
}: {
  school: PublicSchool;
  announcements: SchoolAnnouncement[];
  lang: LanguageMode;
  onSelectModule: (mod: DashboardModule) => void;
}) {
  const schoolName = lang === 'hi' ? school.displayNameHi : school.displayNameEn;
  const stages = groupSchoolClasses(school.classes);
  const todayLabel = toDateKey(new Date().toISOString());

  const classroomCards: Array<{
    mod: DashboardModule;
    title: string;
    desc: string;
    icon: React.ReactNode;
  }> = [
    {
      mod: 'attendance',
      title: lang === 'hi' ? 'आज की उपस्थिति दर्ज करें' : "Mark Today's Attendance",
      desc: lang === 'hi'
        ? 'कक्षावार दैनिक हाजिरी रजिस्टर और सारांश'
        : 'Open the class-wise attendance register for today',
      icon: <CalendarCheck className="w-5 h-5" />,
    },
    {
      mod: 'timetable',
      title: lang === 'hi' ? 'साप्ताहिक कक्षा समय-सारिणी' : 'Weekly Class Timetable',
      desc: lang === 'hi'
        ? 'सोमवार से शनिवार तक के पीरियड व विषय प्रबंधन'
        : 'Review and organize Monday–Saturday teaching periods',
      icon: <CalendarDays className="w-5 h-5" />,
    },
    {
      mod: 'exams',
      title: lang === 'hi' ? 'परीक्षा एवं अंक प्रविष्टि' : 'Exams & Marks Entry',
      desc: lang === 'hi'
        ? 'परीक्षा शेड्यूल बनाएं और विषयवार अंक अपडेट करें'
        : 'Schedule exams and enter student subject marks',
      icon: <Award className="w-5 h-5" />,
    },
    {
      mod: 'announcements',
      title: lang === 'hi' ? 'कक्षा सूचना प्रकाशित करें' : 'Post Class Notice',
      desc: lang === 'hi'
        ? 'अभिभावकों और विद्यार्थियों के लिए होमवर्क या सूचनाएं'
        : 'Share circulars and class updates with parents',
      icon: <Bell className="w-5 h-5" />,
    },
  ];

  return (
    <div className="space-y-8">
      {/* Forest Green Teacher Banner */}
      <div className="rounded-card bg-[#144032] text-white p-6 sm:p-8 flex flex-col sm:flex-row sm:items-center justify-between gap-5">
        <div className="space-y-1.5">
          <p className="text-xs font-semibold text-brand-400">
            {lang === 'hi' ? `शिक्षक कार्यक्षेत्र · ${todayLabel}` : `Faculty Desk · ${todayLabel}`}
          </p>
          <h2 className="font-display text-2xl sm:text-3xl font-bold text-white">
            {lang === 'hi' ? 'सुप्रभात, शिक्षण कक्ष में स्वागत है' : 'Welcome to Your Classroom Workspace'}
          </h2>
          <p className="text-sm text-white/80">
            {schoolName} · {school.classes.length}{' '}
            {lang === 'hi' ? 'कक्षाएं सक्रिय' : 'classes active'}
          </p>
        </div>
        <button
          type="button"
          onClick={() => onSelectModule('attendance')}
          className="pm-btn-amber px-5 py-2.5 text-sm cursor-pointer shrink-0"
        >
          <span>{lang === 'hi' ? 'उपस्थिति रजिस्टर खोलें' : 'Open Attendance Register'}</span>
          <ArrowRight className="w-4 h-4" aria-hidden="true" />
        </button>
      </div>

      {/* 4 Classroom Action Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        {classroomCards.map((card) => (
          <button
            key={card.mod}
            type="button"
            onClick={() => onSelectModule(card.mod)}
            className="pm-card p-6 text-left hover:border-[#144032]/50 transition-colors cursor-pointer flex items-start gap-4"
          >
            <span className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-[#EDF5F1] text-[#144032]">
              {card.icon}
            </span>
            <div className="space-y-1">
              <h3 className="font-display text-lg font-bold text-navy-950">{card.title}</h3>
              <p className="text-xs text-fg-muted leading-relaxed">{card.desc}</p>
            </div>
          </button>
        ))}
      </div>

      {/* Academic Stages + Active Notices */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 pm-card p-6 space-y-4">
          <div className="flex items-center justify-between gap-3 border-b border-border pb-3">
            <h3 className="font-display text-base font-bold text-navy-950">
              {lang === 'hi' ? 'विद्यालय की कक्षाएं (NEP स्तरानुसार)' : 'Assigned Academic Wings'}
            </h3>
            <button
              type="button"
              onClick={() => onSelectModule('students')}
              className="text-xs font-semibold text-[#144032] hover:underline cursor-pointer"
            >
              {lang === 'hi' ? 'छात्र सूची देखें' : 'Open Student Roster'}
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {stages.map((stage) => (
              <div
                key={stage.stageKey}
                className="rounded-control border border-border-subtle bg-surface-muted p-4 space-y-1.5"
              >
                <p className="text-sm font-semibold text-navy-950">
                  {lang === 'hi' ? stage.titleHi : stage.titleEn}
                </p>
                <p className="text-xs text-fg-muted">{stage.classes.join(' · ')}</p>
              </div>
            ))}
          </div>
        </div>

        <div className="lg:col-span-5 pm-card p-6 space-y-4">
          <div className="flex items-center justify-between gap-3 border-b border-border pb-3">
            <h3 className="font-display text-base font-bold text-navy-950">
              {lang === 'hi' ? 'हालिया कक्षा सूचनाएं' : 'Recent Notices'}
            </h3>
            <Building2 className="w-4 h-4 text-fg-subtle" aria-hidden="true" />
          </div>
          {announcements.length === 0 ? (
            <p className="text-xs text-fg-muted py-4">
              {lang === 'hi'
                ? 'अभी कोई सक्रिय सूचना प्रकाशित नहीं है।'
                : 'No announcements published yet.'}
            </p>
          ) : (
            <ul className="divide-y divide-border">
              {announcements.slice(0, 4).map((item) => (
                <li key={item.id} className="py-3 first:pt-0 last:pb-0">
                  <p className="text-sm font-semibold text-navy-950">{item.title}</p>
                  <p className="mt-0.5 text-xs text-fg-muted line-clamp-2">{item.body}</p>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}
