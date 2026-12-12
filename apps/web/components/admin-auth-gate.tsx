'use client';

import React, { useEffect, useState } from 'react';
import { KeyRound, Loader2, Lock, Mail, ShieldCheck } from 'lucide-react';
import { schoolLabel } from '../lib/app-config';
import { ApiError, forgotPassword, login, resetPassword } from '../lib/api-client';
import type { PublicSchool } from '@pragya/shared';

interface AdminAuthGateProps {
  school: PublicSchool;
  authenticatedSchoolSubdomain: string | null;
  onLoginAdmin: (email: string, password: string) => Promise<boolean>;
  onRequestForgot: () => void;
}

/**
 * Shared admin gate: email + password login, with forgot-password inline.
 * Used by both Admin Dashboard and School Settings so the experience is identical.
 * The current school's email is pre-filled (it is public), the admin only
 * types the password — subdomain never needs to be typed.
 */
export function AdminAuthGate({
  school,
  authenticatedSchoolSubdomain,
  onLoginAdmin,
  onRequestForgot,
}: AdminAuthGateProps) {
  const [email, setEmail] = useState(school.adminEmail ?? '');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  // Email reset link (?reset_token=...) se aaye hain to seedha reset form kholo.
  // Lazy initializer: pehli render par hi sahi mode, effect-setState nahi.
  const [mode, setMode] = useState<'login' | 'forgot' | 'reset'>(() => {
    if (typeof window === 'undefined') return 'login';
    return new URLSearchParams(window.location.search).get('reset_token') ? 'reset' : 'login';
  });

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    setLoading(true);
    try {
      const ok = await onLoginAdmin(email.trim(), password);
      if (!ok) {
        setError('ईमेल या पासवर्ड गलत है। कृपया पुनः प्रयास करें।');
      } else {
        setPassword('');
      }
    } catch (err) {
      if (err instanceof ApiError && err.code === 'PASSWORD_NOT_SET') {
        setError('इस स्कूल का पासवर्ड अभी सेट नहीं है। नीचे "पासवर्ड भूल गए?" से reset link मंगाएँ।');
        setMode('forgot');
      } else {
        setError(err instanceof Error ? err.message : 'लॉगिन नहीं हो सका।');
      }
    } finally {
      setLoading(false);
    }
  };

  const handleForgot = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    setLoading(true);
    try {
      await forgotPassword(email.trim());
      setNotice('अगर यह ईमेल पंजीकृत है तो password reset link भेज दिया गया है। कृपया अपना inbox (और spam) देखें।');
      setMode('login');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'लिंक नहीं भेजा जा सका।');
    } finally {
      setLoading(false);
    }
  };

  const handleReset = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const params = new URLSearchParams(window.location.search);
      const token = params.get('reset_token') ?? '';
      if (!token) throw new Error('Reset link नहीं मिला। कृपया email से नया लिंक खोलें।');
      await resetPassword(token, password);
      setNotice('पासवर्ड सेट हो गया। अब नए पासवर्ड से लॉगिन करें।');
      setPassword('');
      setMode('login');
      // URL se token hatao taaki refresh par dobara na chale.
      window.history.replaceState({}, '', window.location.pathname);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'पासवर्ड सेट नहीं हो सका।');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="max-w-xl mx-auto my-6 pm-card p-6 sm:p-8">
      <div className="flex items-center gap-2.5 text-amber-800 text-xs font-semibold mb-2">
        <Lock className="w-4 h-4" />
        <span>एडमिन लॉगिन · {schoolLabel(school.subdomain)}</span>
      </div>
      <h1 className="text-2xl font-bold text-slate-900">
        {school.displayNameHi} — एडमिन लॉगिन
      </h1>
      <p className="mt-2 text-sm text-slate-600 leading-relaxed">
        केवल इसी स्कूल के एडमिन अपनी लीड्स और सेटिंग्स देख सकते हैं। ईमेल + पासवर्ड से लॉगिन करें —
        subdomain याद रखने की ज़रूरत नहीं।
      </p>

      {authenticatedSchoolSubdomain && authenticatedSchoolSubdomain !== school.subdomain && (
        <div className="mt-4 p-3.5 bg-amber-50 border border-amber-200 rounded-lg text-xs text-amber-900">
          आप वर्तमान में <strong>{authenticatedSchoolSubdomain}</strong> के एडमिन हैं।{' '}
          <strong>{school.subdomain}</strong> के लिए उस स्कूल के ईमेल + पासवर्ड से लॉगिन करें।
        </div>
      )}

      {notice && (
        <div role="status" className="mt-4 p-3 bg-emerald-50 border border-emerald-200 rounded-lg text-xs font-medium text-emerald-900">
          {notice}
        </div>
      )}
      {error && (
        <div role="alert" className="mt-4 p-3 bg-red-50 border border-red-200 rounded-lg text-xs font-medium text-red-800">
          {error}
        </div>
      )}

      {mode === 'reset' && (
        <p className="mt-4 text-xs font-medium text-brand-700 bg-brand-100/60 border border-brand-500/20 rounded-lg p-3">
          Reset link मिला है — नीचे नया पासवर्ड सेट करें (1 घंटे के अंदर)।
        </p>
      )}

      {mode === 'login' && (
        <form onSubmit={handleLogin} className="mt-6 space-y-4">
          <div>
            <label htmlFor="admin-email-input" className="block text-sm font-medium text-slate-800 mb-1.5">
              ईमेल (Email)
            </label>
            <input
              id="admin-email-input"
              type="email"
              autoComplete="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="principal@school.edu.in"
              className="pm-input"
            />
          </div>
          <div>
            <label htmlFor="admin-password-input" className="block text-sm font-medium text-slate-800 mb-1.5">
              पासवर्ड (Password)
            </label>
            <input
              id="admin-password-input"
              type="password"
              autoComplete="current-password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="अपना पासवर्ड दर्ज करें"
              className="pm-input font-mono"
            />
          </div>
          <div className="flex flex-wrap items-center gap-3 pt-1">
            <button type="submit" disabled={loading} className="pm-btn-primary px-5 py-2.5 text-xs cursor-pointer">
              {loading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <KeyRound className="w-3.5 h-3.5" />}
              <span>{loading ? 'लॉगिन हो रहा है...' : 'एडमिन डैशबोर्ड खोलें'}</span>
            </button>
            <button
              type="button"
              onClick={() => { setMode('forgot'); onRequestForgot(); }}
              className="text-xs font-semibold text-brand-700 hover:underline cursor-pointer"
            >
              पासवर्ड भूल गए?
            </button>
          </div>
        </form>
      )}

      {mode === 'forgot' && (
        <form onSubmit={handleForgot} className="mt-6 space-y-4">
          <p className="text-sm text-slate-600">
            अपना पंजीकृत ईमेल डालें — आपको 1 घंटे तक चलने वाला password reset link ईमेल पर मिलेगा।
          </p>
          <div>
            <label htmlFor="forgot-email-input" className="block text-sm font-medium text-slate-800 mb-1.5">
              ईमेल (Email)
            </label>
            <input
              id="forgot-email-input"
              type="email"
              autoComplete="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="principal@school.edu.in"
              className="pm-input"
            />
          </div>
          <div className="flex flex-wrap items-center gap-3 pt-1">
            <button type="submit" disabled={loading} className="pm-btn-primary px-5 py-2.5 text-xs cursor-pointer">
              {loading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Mail className="w-3.5 h-3.5" />}
              <span>{loading ? 'भेजा जा रहा है...' : 'Reset link ईमेल करें'}</span>
            </button>
            <button type="button" onClick={() => setMode('login')} className="text-xs font-semibold text-slate-600 hover:underline cursor-pointer">
              ← लॉगिन पर वापस
            </button>
          </div>
        </form>
      )}

      {mode === 'reset' && (
        <form onSubmit={handleReset} className="mt-6 space-y-4">
          <p className="text-sm text-slate-600">
            नया पासवर्ड सेट करें — कम से कम 8 अक्षर, एक अक्षर (A-Z) और एक अंक (0-9) ज़रूरी है।
          </p>
          <div>
            <label htmlFor="reset-new-password" className="block text-sm font-medium text-slate-800 mb-1.5">
              नया पासवर्ड
            </label>
            <input
              id="reset-new-password"
              type="password"
              autoComplete="new-password"
              required
              minLength={8}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="कम से कम 8 अक्षर (अक्षर + अंक)"
              className="pm-input font-mono"
            />
          </div>
          <div className="flex flex-wrap items-center gap-3 pt-1">
            <button type="submit" disabled={loading} className="pm-btn-amber px-5 py-2.5 text-xs cursor-pointer">
              {loading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <ShieldCheck className="w-3.5 h-3.5" />}
              <span>{loading ? 'सेट हो रहा है...' : 'पासवर्ड सेट करें'}</span>
            </button>
            <button type="button" onClick={() => setMode('forgot')} className="text-xs font-semibold text-slate-600 hover:underline cursor-pointer">
              नया link मंगाएँ
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
