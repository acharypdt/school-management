'use client';

import React, { useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  BookOpenCheck,
  CheckCircle2,
  GraduationCap,
  KeyRound,
  Loader2,
  Lock,
  Mail,
  ShieldCheck,
} from 'lucide-react';
import type { PublicSchool } from '@pragya/shared';
import type { LanguageMode } from '../../lib/i18n';
import { PORTAL_ROLES, type PortalRole } from '../../lib/portal-roles';
import { BrandLogo } from '../brand-logo';
import { schoolUrl } from '../../lib/app-config';

interface RolePortalGateProps {
  school: PublicSchool;
  schools: PublicSchool[];
  selectedRole: PortalRole;
  lang: LanguageMode;
  resetToken: string;
  onSelectRole: (role: PortalRole) => void;
  onEnterParentPortal: () => void;
  onLoginAdmin: (email: string, password: string) => Promise<boolean>;
  onForgotPassword: (email: string) => Promise<void>;
  onResetPassword: (newPassword: string) => Promise<void>;
  onSwitchSchool: (subdomain: string) => void;
  onToggleLang: () => void;
  onBackToWebsite: () => void;
}

export function RolePortalGate({
  school,
  schools,
  selectedRole,
  lang,
  resetToken,
  onSelectRole,
  onEnterParentPortal,
  onLoginAdmin,
  onForgotPassword,
  onResetPassword,
  onSwitchSchool,
  onToggleLang,
  onBackToWebsite,
}: RolePortalGateProps) {
  const [email, setEmail] = useState(school.adminEmail ?? '');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [forgotMode, setForgotMode] = useState(false);
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');

  const schoolName = lang === 'hi' ? school.displayNameHi : school.displayNameEn;
  const isTeacher = selectedRole === 'teacher';
  const isParent = selectedRole === 'parent';

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    if (!email.trim() || !password) {
      setError(
        lang === 'hi'
          ? 'कृपया आधिकारिक ईमेल और पासवर्ड दोनों दर्ज करें।'
          : 'Please enter both your official email and password.'
      );
      return;
    }
    setSubmitting(true);
    try {
      const ok = await onLoginAdmin(email.trim(), password);
      if (!ok) {
        setError(
          lang === 'hi'
            ? 'ईमेल या पासवर्ड गलत है। कृपया पुनः जाँचें।'
            : 'Invalid email or password. Please check your credentials.'
        );
      }
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : lang === 'hi'
          ? 'लॉगिन पूरा नहीं हो सका।'
          : 'Unable to sign in right now.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleForgotSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    if (!email.trim()) {
      setError(lang === 'hi' ? 'कृपया ईमेल दर्ज करें।' : 'Please enter your email address.');
      return;
    }
    setSubmitting(true);
    try {
      await onForgotPassword(email.trim());
      setNotice(
        lang === 'hi'
          ? 'यदि यह ईमेल पंजीकृत है, तो पासवर्ड रीसेट लिंक भेज दिया गया है।'
          : 'If this email is registered, a password reset link has been sent.'
      );
      setForgotMode(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to send reset email.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleResetSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    if (newPassword.length < 8) {
      setError(
        lang === 'hi'
          ? 'नया पासवर्ड कम से कम 8 अक्षरों का होना चाहिए।'
          : 'New password must be at least 8 characters long.'
      );
      return;
    }
    if (newPassword !== confirmPassword) {
      setError(
        lang === 'hi'
          ? 'दोनों पासवर्ड मेल नहीं खा रहे हैं।'
          : 'Passwords do not match.'
      );
      return;
    }
    setSubmitting(true);
    try {
      await onResetPassword(newPassword);
      setNotice(
        lang === 'hi'
          ? 'पासवर्ड सफलतापूर्वक बदल दिया गया है। अब नए पासवर्ड से लॉगिन करें।'
          : 'Password updated successfully. You can now sign in with your new password.'
      );
      setNewPassword('');
      setConfirmPassword('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Password reset failed.');
    } finally {
      setSubmitting(false);
    }
  };

  const roleCards: Array<{
    role: PortalRole;
    icon: React.ReactNode;
    activeRing: string;
    iconBox: string;
  }> = [
    {
      role: 'principal',
      icon: <ShieldCheck className="w-5 h-5" aria-hidden="true" />,
      activeRing: 'border-navy-900 bg-navy-50/70 ring-1 ring-navy-900',
      iconBox: 'bg-navy-900 text-white',
    },
    {
      role: 'teacher',
      icon: <BookOpenCheck className="w-5 h-5" aria-hidden="true" />,
      activeRing: 'border-[#144032] bg-[#EDF5F1] ring-1 ring-[#144032]',
      iconBox: 'bg-[#144032] text-white',
    },
    {
      role: 'parent',
      icon: <GraduationCap className="w-5 h-5" aria-hidden="true" />,
      activeRing: 'border-brand-600 bg-brand-50/70 ring-1 ring-brand-600',
      iconBox: 'bg-brand-500 text-navy-950',
    },
  ];

  return (
    <div className="min-h-screen flex flex-col bg-surface-muted text-fg">
      {/* Minimal Portal Top Bar */}
      <header className="bg-white border-b border-border">
        <div className="mx-auto flex h-16 w-full max-w-shell items-center justify-between gap-4 px-4 sm:px-6">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={onBackToWebsite}
              className="inline-flex min-h-10 items-center gap-1.5 rounded-control px-2.5 text-sm font-medium text-fg-muted hover:bg-surface-subtle hover:text-navy-950 transition-colors cursor-pointer shrink-0"
            >
              <ArrowLeft className="w-4 h-4" aria-hidden="true" />
              <span className="hidden sm:inline">
                {lang === 'hi' ? 'वेबसाइट पर लौटें' : 'Back to Website'}
              </span>
            </button>
            <span className="h-5 w-px bg-border hidden sm:inline-block" aria-hidden="true" />
            <div className="flex items-center gap-2.5 min-w-0">
              <BrandLogo size={30} />
              <span className="font-display text-base font-bold text-navy-950 truncate">
                {schoolName}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {schools.length > 1 && (
              <select
                aria-label={lang === 'hi' ? 'विद्यालय चुनें' : 'Select school'}
                value={school.subdomain}
                onChange={(e) => onSwitchSchool(e.target.value)}
                className="pm-input max-w-[180px] min-h-10 py-1.5 text-xs hidden md:block"
              >
                {schools.map((item) => (
                  <option key={item.subdomain} value={item.subdomain}>
                    {lang === 'hi' ? item.displayNameHi : item.displayNameEn}
                  </option>
                ))}
              </select>
            )}
            <button
              type="button"
              onClick={onToggleLang}
              className="pm-btn-ghost min-h-10 px-3 py-1.5 text-xs cursor-pointer"
            >
              {lang === 'hi' ? 'English' : 'हिंदी'}
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-10 sm:px-6 sm:py-14 space-y-8">
        {/* Heading */}
        <div className="max-w-2xl">
          <p className="text-xs font-semibold text-brand-700">
            {lang === 'hi' ? 'भूमिका-आधारित विद्यालय पोर्टल' : 'Role-Based Institutional Portal'}
          </p>
          <h1 className="mt-2 font-display text-3xl sm:text-4xl font-bold text-navy-950">
            {lang === 'hi'
              ? 'अपनी भूमिका चुनें और पोर्टल में प्रवेश करें'
              : 'Choose Your Role to Enter the Portal'}
          </h1>
          <p className="mt-2 text-sm text-fg-muted leading-relaxed">
            {lang === 'hi'
              ? `${schoolName} के प्रधानाचार्य, शिक्षक और अभिभावक-छात्रों के लिए अलग-अलग समर्पित कार्यक्षेत्र।`
              : `Dedicated workspaces tailored for ${schoolName} principals, faculty members, and families.`}
          </p>
        </div>

        {/* 3 Role Selector Cards */}
        <div
          role="radiogroup"
          aria-label={lang === 'hi' ? 'पोर्टल भूमिका चुनें' : 'Select portal role'}
          className="grid grid-cols-1 md:grid-cols-3 gap-4"
        >
          {roleCards.map(({ role, icon, activeRing, iconBox }) => {
            const def = PORTAL_ROLES[role];
            const active = selectedRole === role;
            return (
              <button
                key={role}
                type="button"
                role="radio"
                aria-checked={active}
                onClick={() => {
                  onSelectRole(role);
                  setError(null);
                  setNotice(null);
                  setForgotMode(false);
                }}
                className={`text-left rounded-card border p-5 transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus ${
                  active
                    ? activeRing
                    : 'border-border bg-white hover:border-navy-300'
                }`}
              >
                <div className="flex items-start justify-between gap-3">
                  <span
                    className={`inline-flex h-10 w-10 items-center justify-center rounded-lg ${iconBox}`}
                  >
                    {icon}
                  </span>
                  {active && (
                    <CheckCircle2
                      className={`w-5 h-5 ${
                        role === 'teacher'
                          ? 'text-[#144032]'
                          : role === 'parent'
                          ? 'text-brand-600'
                          : 'text-navy-900'
                      }`}
                      aria-hidden="true"
                    />
                  )}
                </div>
                <h2 className="mt-4 font-display text-lg font-bold text-navy-950">
                  {lang === 'hi' ? def.titleHi : def.titleEn}
                </h2>
                <p className="mt-1 text-xs font-medium text-fg-subtle">
                  {lang === 'hi' ? def.subtitleHi : def.subtitleEn}
                </p>
                <p className="mt-2.5 text-xs text-fg-muted leading-relaxed">
                  {lang === 'hi' ? def.descriptionHi : def.descriptionEn}
                </p>
              </button>
            );
          })}
        </div>

        {/* Selected Role Action Panel */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
          {/* Left Context Card — visually themed to selected role */}
          <div
            className={`lg:col-span-5 rounded-card p-7 text-white flex flex-col justify-between ${
              isTeacher
                ? 'bg-[#144032]'
                : isParent
                ? 'bg-[#1A355E]'
                : 'bg-navy-950'
            }`}
          >
            <div className="space-y-4">
              <p className="text-xs font-semibold text-brand-400">
                {lang === 'hi'
                  ? PORTAL_ROLES[selectedRole].subtitleHi
                  : PORTAL_ROLES[selectedRole].subtitleEn}
              </p>
              <h3 className="font-display text-2xl font-bold leading-snug text-white">
                {lang === 'hi'
                  ? PORTAL_ROLES[selectedRole].titleHi
                  : PORTAL_ROLES[selectedRole].titleEn}
              </h3>
              <p className="text-sm text-white/80 leading-relaxed">
                {lang === 'hi'
                  ? PORTAL_ROLES[selectedRole].descriptionHi
                  : PORTAL_ROLES[selectedRole].descriptionEn}
              </p>

              <ul className="pt-2 space-y-2.5 text-xs text-white/85">
                {selectedRole === 'principal' && (
                  <>
                    <li>· {lang === 'hi' ? 'प्रवेश लीड्स एवं रूपांतरण प्रबंधन' : 'Admission inquiry pipeline & conversions'}</li>
                    <li>· {lang === 'hi' ? 'शुल्क संरचना, रसीदें व बकाया रिपोर्ट' : 'Fee structures, receipts & dues tracking'}</li>
                    <li>· {lang === 'hi' ? 'स्टाफ, अभिभावक, परीक्षा व विद्यालय सेटिंग्स' : 'Staff, parents, exams & school configuration'}</li>
                  </>
                )}
                {selectedRole === 'teacher' && (
                  <>
                    <li>· {lang === 'hi' ? 'दैनिक कक्षा उपस्थिति रजिस्टर' : 'Daily classroom attendance register'}</li>
                    <li>· {lang === 'hi' ? 'साप्ताहिक पीरियड एवं विषय समय-सारिणी' : 'Weekly period & subject timetable'}</li>
                    <li>· {lang === 'hi' ? 'परीक्षा अंक प्रविष्टि व कक्षा सूचनाएं' : 'Exam marks entry & class announcements'}</li>
                  </>
                )}
                {selectedRole === 'parent' && (
                  <>
                    <li>· {lang === 'hi' ? 'एडमिशन नंबर और मोबाइल से रिपोर्ट कार्ड देखें' : 'Verified exam report card lookup'}</li>
                    <li>· {lang === 'hi' ? 'प्रवेश आवेदन की लाइव स्थिति जांचें' : 'Real-time admission reference status'}</li>
                    <li>· {lang === 'hi' ? 'कक्षा समय-सारिणी और स्कूल सूचना पट्ट' : 'Weekly class timetable & notice board'}</li>
                  </>
                )}
              </ul>
            </div>

            <div className="mt-8 pt-4 border-t border-white/15 text-xs text-white/70 font-mono">
              {schoolUrl(school.subdomain)}
            </div>
          </div>

          {/* Right Action / Auth Form */}
          <div className="lg:col-span-7 pm-card p-6 sm:p-8 flex flex-col justify-center">
            {error && (
              <div role="alert" className="pm-alert-error mb-5">
                {error}
              </div>
            )}
            {notice && (
              <div role="status" className="pm-alert-success mb-5">
                {notice}
              </div>
            )}

            {isParent ? (
              <div className="space-y-5">
                <div>
                  <h3 className="font-display text-2xl font-bold text-navy-950">
                    {lang === 'hi'
                      ? 'अभिभावक एवं छात्र पोर्टल खोलें'
                      : 'Enter Parent & Student Portal'}
                  </h3>
                  <p className="mt-2 text-sm text-fg-muted leading-relaxed">
                    {lang === 'hi'
                      ? 'इस पोर्टल के लिए एडमिन पासवर्ड की आवश्यकता नहीं है। आप सीधे अपने मोबाइल नंबर, एडमिशन नंबर या रेफरेंस नंबर से जानकारी देख सकते हैं।'
                      : 'No admin password is needed. Access exam results, admission application status, weekly timetable, and notices right away.'}
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs text-fg-muted">
                  <div className="rounded-control border border-border bg-surface-muted p-3.5">
                    <p className="font-semibold text-navy-950">
                      {lang === 'hi' ? 'परीक्षा परिणाम' : 'Exam Results'}
                    </p>
                    <p className="mt-0.5">
                      {lang === 'hi' ? 'एडमिशन नंबर + मोबाइल से सत्यापित' : 'Verified via Admission No. + Phone'}
                    </p>
                  </div>
                  <div className="rounded-control border border-border bg-surface-muted p-3.5">
                    <p className="font-semibold text-navy-950">
                      {lang === 'hi' ? 'प्रवेश ट्रैकिंग' : 'Admission Status'}
                    </p>
                    <p className="mt-0.5">
                      {lang === 'hi' ? 'रेफरेंस नंबर से ताज़ा अपडेट' : 'Instant inquiry status updates'}
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={onEnterParentPortal}
                  className="pm-btn-amber w-full py-3 text-sm cursor-pointer"
                >
                  <span>
                    {lang === 'hi'
                      ? 'अभिभावक / छात्र पोर्टल में प्रवेश करें'
                      : 'Continue to Parent & Student Portal'}
                  </span>
                  <ArrowRight className="w-4 h-4" aria-hidden="true" />
                </button>
              </div>
            ) : resetToken ? (
              <form onSubmit={handleResetSubmit} className="space-y-4">
                <div>
                  <h3 className="font-display text-xl font-bold text-navy-950">
                    {lang === 'hi' ? 'नया पासवर्ड सेट करें' : 'Set a New Password'}
                  </h3>
                  <p className="mt-1 text-xs text-fg-muted">
                    {lang === 'hi'
                      ? 'अपने विद्यालय खाते के लिए कम से कम 8 अक्षरों का सुरक्षित पासवर्ड चुनें।'
                      : 'Choose a secure password of at least 8 characters for your school account.'}
                  </p>
                </div>

                <div>
                  <label htmlFor="portal-new-password" className="pm-label">
                    {lang === 'hi' ? 'नया पासवर्ड' : 'New Password'}
                  </label>
                  <input
                    id="portal-new-password"
                    type="password"
                    required
                    minLength={8}
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    className="pm-input"
                  />
                </div>

                <div>
                  <label htmlFor="portal-confirm-password" className="pm-label">
                    {lang === 'hi' ? 'पासवर्ड की पुष्टि करें' : 'Confirm New Password'}
                  </label>
                  <input
                    id="portal-confirm-password"
                    type="password"
                    required
                    minLength={8}
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    className="pm-input"
                  />
                </div>

                <button
                  type="submit"
                  disabled={submitting}
                  className="pm-btn-primary w-full py-3 cursor-pointer"
                >
                  {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
                  <span>{lang === 'hi' ? 'पासवर्ड अपडेट करें' : 'Update Password'}</span>
                </button>
              </form>
            ) : forgotMode ? (
              <form onSubmit={handleForgotSubmit} className="space-y-4">
                <div>
                  <h3 className="font-display text-xl font-bold text-navy-950">
                    {lang === 'hi' ? 'पासवर्ड रीसेट लिंक प्राप्त करें' : 'Reset Your Password'}
                  </h3>
                  <p className="mt-1 text-xs text-fg-muted">
                    {lang === 'hi'
                      ? 'अपना पंजीकृत एडमिन ईमेल दर्ज करें; हम आपको रीसेट लिंक भेज देंगे।'
                      : 'Enter your registered school admin email and we will send a password reset link.'}
                  </p>
                </div>

                <div>
                  <label htmlFor="portal-forgot-email" className="pm-label">
                    {lang === 'hi' ? 'आधिकारिक ईमेल' : 'Official Email'}
                  </label>
                  <input
                    id="portal-forgot-email"
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="pm-input"
                    placeholder="admin@school.in"
                  />
                </div>

                <div className="flex flex-wrap items-center gap-3 pt-1">
                  <button
                    type="submit"
                    disabled={submitting}
                    className="pm-btn-primary px-5 py-2.5 cursor-pointer"
                  >
                    {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
                    <span>{lang === 'hi' ? 'रीसेट लिंक भेजें' : 'Send Reset Link'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setForgotMode(false);
                      setError(null);
                    }}
                    className="pm-btn-ghost px-4 py-2.5 text-sm cursor-pointer"
                  >
                    {lang === 'hi' ? 'लॉगिन पर लौटें' : 'Back to Sign In'}
                  </button>
                </div>
              </form>
            ) : (
              <form onSubmit={handleLoginSubmit} className="space-y-4">
                <div>
                  <h3 className="font-display text-2xl font-bold text-navy-950">
                    {isTeacher
                      ? lang === 'hi'
                        ? 'शिक्षक कार्यक्षेत्र लॉगिन'
                        : 'Faculty & Teacher Sign In'
                      : lang === 'hi'
                      ? 'प्रधानाचार्य एवं एडमिन लॉगिन'
                      : 'Principal & Admin Sign In'}
                  </h3>
                  <p className="mt-1 text-xs text-fg-muted">
                    {lang === 'hi'
                      ? `${schoolName} के पंजीकृत ईमेल और पासवर्ड से लॉगिन करें।`
                      : `Sign in using your registered ${schoolName} staff credentials.`}
                  </p>
                </div>

                <div>
                  <label htmlFor="portal-email" className="pm-label">
                    {lang === 'hi' ? 'आधिकारिक ईमेल' : 'Official Email'}
                  </label>
                  <div className="relative">
                    <Mail
                      className="w-4 h-4 text-fg-subtle absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                      aria-hidden="true"
                    />
                    <input
                      id="portal-email"
                      type="email"
                      autoComplete="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder={school.adminEmail || 'admin@school.in'}
                      className="pm-input pl-11"
                    />
                  </div>
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label htmlFor="portal-password" className="pm-label mb-0">
                      {lang === 'hi' ? 'पासवर्ड' : 'Password'}
                    </label>
                    <button
                      type="button"
                      onClick={() => {
                        setForgotMode(true);
                        setError(null);
                      }}
                      className="text-xs font-medium text-navy-700 hover:underline cursor-pointer"
                    >
                      {lang === 'hi' ? 'पासवर्ड भूल गए?' : 'Forgot password?'}
                    </button>
                  </div>
                  <div className="relative">
                    <Lock
                      className="w-4 h-4 text-fg-subtle absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                      aria-hidden="true"
                    />
                    <input
                      id="portal-password"
                      type="password"
                      autoComplete="current-password"
                      required
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="••••••••"
                      className="pm-input pl-11"
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={submitting}
                  className={`w-full inline-flex min-h-11 items-center justify-center gap-2 rounded-control px-5 py-3 text-sm font-semibold text-white transition-colors cursor-pointer disabled:opacity-60 ${
                    isTeacher
                      ? 'bg-[#144032] hover:bg-[#0F3126]'
                      : 'bg-navy-900 hover:bg-navy-950'
                  }`}
                >
                  {submitting ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <KeyRound className="w-4 h-4" aria-hidden="true" />
                  )}
                  <span>
                    {isTeacher
                      ? lang === 'hi'
                        ? 'शिक्षक डैशबोर्ड खोलें'
                        : 'Sign In to Teacher Workspace'
                      : lang === 'hi'
                      ? 'प्रधानाचार्य डैशबोर्ड खोलें'
                      : 'Sign In to Principal Dashboard'}
                  </span>
                </button>
              </form>
            )}
          </div>
        </div>
      </main>
    </div>
  );
}
