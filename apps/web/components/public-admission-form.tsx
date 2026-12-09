'use client';

import React, { useState } from 'react';
import {
  AdmissionLead,
  LEAD_STATUS_LABELS,
  PublicReferenceStatus,
  PublicSchool,
  CreateLeadInput,
} from '@pragya/shared';
import { LanguageMode, UI_TEXT } from '../lib/i18n';
import {
  CheckCircle2,
  Copy,
  ExternalLink,
  MessageSquare,
  Phone,
  Search,
  Send,
  ShieldAlert,
} from 'lucide-react';
import { schoolLabel } from '../lib/app-config';

interface PublicAdmissionFormProps {
  school: PublicSchool;
  lang: LanguageMode;
  onSubmitInquiry: (input: CreateLeadInput) => Promise<AdmissionLead>;
  onLookupReference: (input: {
    schoolSubdomain: string;
    referenceNumber: string;
    phone: string;
  }) => Promise<PublicReferenceStatus>;
}

export function PublicAdmissionForm({
  school,
  lang,
  onSubmitInquiry,
  onLookupReference,
}: PublicAdmissionFormProps) {
  const t = UI_TEXT[lang];

  const [studentName, setStudentName] = useState('');
  const [parentName, setParentName] = useState('');
  const [phone, setPhone] = useState('');
  const [className, setClassName] = useState(school.classes[0] || '');
  const [message, setMessage] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [submittedLead, setSubmittedLead] = useState<AdmissionLead | null>(null);
  const [copiedRef, setCopiedRef] = useState(false);

  // Reference Number Status Lookup state
  const [lookupInput, setLookupInput] = useState('');
  const [lookupPhone, setLookupPhone] = useState('');
  const [lookupLoading, setLookupLoading] = useState(false);
  const [lookupError, setLookupError] = useState<string | null>(null);
  const [lookupResult, setLookupResult] = useState<
    PublicReferenceStatus | null | 'NOT_FOUND'
  >(null);
  const [consent, setConsent] = useState(false);

  // Derive valid selected class for the current school
  const selectedClassName = school.classes.includes(className)
    ? className
    : school.classes[0] || '';

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (!consent) {
      setErrorMsg('आगे बढ़ने के लिए डेटा उपयोग की सहमति दें।');
      return;
    }

    setSubmitting(true);

    try {
      const created = await onSubmitInquiry({
        schoolSubdomain: school.subdomain,
        studentName,
        parentName: school.visibleFields.parentName ? parentName : '',
        phone,
        className: selectedClassName,
        message: school.visibleFields.message ? message : '',
        consent,
      });
      setSubmittedLead(created);
      setStudentName('');
      setParentName('');
      setPhone('');
      setMessage('');
    } catch (err: unknown) {
      if (err instanceof Error) {
        setErrorMsg(err.message.replace(/^[A-Z_]+:\s*/, ''));
      } else {
        setErrorMsg('फॉर्म सबमिट करने में त्रुटि हुई। कृपया पुनः प्रयास करें।');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleCopyRef = (refNum: string) => {
    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      navigator.clipboard.writeText(refNum);
      setCopiedRef(true);
      setTimeout(() => setCopiedRef(false), 2000);
    }
  };

  const handleLookup = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = lookupInput.trim().toUpperCase();
    if (!cleaned || !lookupPhone.trim()) return;

    setLookupLoading(true);
    setLookupError(null);
    setLookupResult(null);
    try {
      const found = await onLookupReference({
        schoolSubdomain: school.subdomain,
        referenceNumber: cleaned,
        phone: lookupPhone.trim(),
      });
      setLookupResult(found);
    } catch (err) {
      if (err instanceof Error) {
        setLookupError(err.message);
      } else {
        setLookupError('रेफरेंस स्टेटस प्राप्त नहीं हो सका।');
      }
      setLookupResult('NOT_FOUND');
    } finally {
      setLookupLoading(false);
    }
  };

  if (!school.features.admissionInquiry) {
    return (
      <section className="max-w-3xl mx-auto my-8 bg-white border border-slate-200 rounded-xl p-8">
        <div className="flex items-start gap-4">
          <ShieldAlert className="w-6 h-6 text-amber-600 shrink-0 mt-1" />
          <div>
            <h2 className="text-xl font-bold text-slate-900">
              {t.featureDisabledTitle}
            </h2>
            <p className="mt-2 text-sm text-slate-600 leading-relaxed">
              {t.featureDisabledDesc}
            </p>
            <div className="mt-4 pt-4 border-t border-slate-100 text-sm text-slate-700 flex items-center gap-2 font-mono tabular-nums">
              <Phone className="w-4 h-4 text-slate-500" />
              <span>व्हाट्सएप / हेल्पलाइन: +{school.whatsappNumber}</span>
            </div>
          </div>
        </div>
      </section>
    );
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
      {/* बायां कॉलम: मुख्य पब्लिक एडमिशन फॉर्म या सबमिशन कन्फर्मेशन */}
      <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-6 sm:p-8">
        <div className="text-xs font-medium text-amber-700 mb-2">
          {t.parentPortalKicker} · {schoolLabel(school.subdomain)}
        </div>
        <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight text-balance">
          {lang === 'hi' ? school.displayNameHi : school.displayNameEn}
        </h1>
        <p className="mt-1 text-sm text-slate-500">
          {lang === 'hi' ? school.cityHi : school.cityEn} · {t.parentFormTitle}
        </p>
        <p className="mt-3 text-sm text-slate-600 leading-relaxed border-b border-slate-100 pb-5">
          {t.parentFormDesc}
        </p>

        {submittedLead ? (
          <div
            className="mt-6 bg-emerald-50/70 border border-emerald-200 rounded-lg p-6"
            data-testid="inquiry-confirmation-card"
          >
            <div className="flex items-center gap-2.5 text-emerald-900 font-semibold text-lg">
              <CheckCircle2 className="w-5 h-5 text-emerald-700 shrink-0" />
              <span>{t.referenceSuccessTitle}</span>
            </div>

            <div className="mt-4 bg-white border border-emerald-200 rounded-lg p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <div className="text-xs text-slate-500">
                  {t.referenceNumberLabel}
                </div>
                <div
                  className="text-2xl font-bold font-mono tabular-nums text-slate-900 mt-0.5"
                  data-testid="generated-reference-number"
                >
                  {submittedLead.referenceNumber}
                </div>
              </div>
              <button
                type="button"
                onClick={() => handleCopyRef(submittedLead.referenceNumber)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors whitespace-nowrap shrink-0"
              >
                <Copy className="w-3.5 h-3.5" />
                <span>{copiedRef ? 'कॉपी हो गया (Copied)' : 'रेफरेंस कॉपी करें'}</span>
              </button>
            </div>

            <div className="mt-4 text-xs text-slate-600 space-y-1">
              <div>
                छात्र (Student):{' '}
                <strong className="text-slate-900">{submittedLead.studentName}</strong> ·
                कक्षा (Class):{' '}
                <strong className="text-slate-900">{submittedLead.className}</strong>
              </div>
              <div>
                फ़ोन (Phone):{' '}
                <strong className="font-mono tabular-nums text-slate-900">
                  {submittedLead.phone}
                </strong>{' '}
                · वर्तमान स्टेटस:{' '}
                <strong className="text-emerald-800">
                  {LEAD_STATUS_LABELS[submittedLead.status].bilingual}
                </strong>
              </div>
            </div>

            {school.features.whatsappNotification && (
              <div className="mt-5 pt-5 border-t border-emerald-200/80">
                <div className="text-sm font-semibold text-slate-900 flex items-center gap-2">
                  <MessageSquare className="w-4 h-4 text-emerald-700" />
                  <span>
                    {t.whatsappDispatchedTitle} (+{school.whatsappNumber})
                  </span>
                </div>
                <p className="text-xs text-slate-600 mt-1">
                  {t.whatsappDispatchedDesc}
                </p>
                <pre className="mt-3 p-3 bg-white border border-slate-200 rounded-md text-xs text-slate-700 whitespace-pre-wrap font-mono leading-relaxed">
                  {submittedLead.whatsappMessageText}
                </pre>
                <div className="mt-4 flex flex-wrap items-center gap-3">
                  <a
                    href={submittedLead.whatsappUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg transition-colors whitespace-nowrap shrink-0"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    <span>{t.sendOnWhatsappBtn}</span>
                  </a>
                  <button
                    type="button"
                    onClick={() => setSubmittedLead(null)}
                    className="px-4 py-2.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap shrink-0"
                  >
                    {t.submitAnotherBtn}
                  </button>
                </div>
              </div>
            )}

            {!school.features.whatsappNotification && (
              <div className="mt-5">
                <button
                  type="button"
                  onClick={() => setSubmittedLead(null)}
                  className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap shrink-0"
                >
                  {t.submitAnotherBtn}
                </button>
              </div>
            )}
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="mt-6 space-y-5" noValidate>
            {errorMsg && (
              <div
                role="alert"
                className="p-3.5 bg-red-50 border border-red-200 rounded-lg text-xs font-medium text-red-800"
              >
                {errorMsg}
              </div>
            )}

            <div>
              <label
                htmlFor="student-name-input"
                className="block text-sm font-medium text-slate-800 mb-1.5"
              >
                {t.studentNameLabel} <span className="text-red-600">*</span>
              </label>
              <input
                id="student-name-input"
                type="text"
                required
                value={studentName}
                onChange={(e) => setStudentName(e.target.value)}
                placeholder={t.studentNamePlaceholder}
                className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-amber-600 focus:border-amber-600"
              />
            </div>

            {school.visibleFields.parentName && (
              <div>
                <label
                  htmlFor="parent-name-input"
                  className="block text-sm font-medium text-slate-800 mb-1.5"
                >
                  {t.parentNameLabel} <span className="text-red-600">*</span>
                </label>
                <input
                  id="parent-name-input"
                  type="text"
                  required
                  value={parentName}
                  onChange={(e) => setParentName(e.target.value)}
                  placeholder={t.parentNamePlaceholder}
                  className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-amber-600 focus:border-amber-600"
                />
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label
                  htmlFor="phone-input"
                  className="block text-sm font-medium text-slate-800 mb-1.5"
                >
                  {t.phoneLabel} <span className="text-red-600">*</span>
                </label>
                <input
                  id="phone-input"
                  type="tel"
                  required
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder={t.phonePlaceholder}
                  className="w-full px-3.5 py-2.5 text-sm font-mono tabular-nums bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-amber-600 focus:border-amber-600"
                />
              </div>

              <div>
                <label
                  htmlFor="class-select"
                  className="block text-sm font-medium text-slate-800 mb-1.5"
                >
                  {t.classLabel} <span className="text-red-600">*</span>
                </label>
                <select
                  id="class-select"
                  value={className}
                  onChange={(e) => setClassName(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-amber-600 focus:border-amber-600"
                >
                  {school.classes.map((cls) => (
                    <option key={cls} value={cls}>
                      {cls}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {school.visibleFields.message && (
              <div>
                <label
                  htmlFor="message-input"
                  className="block text-sm font-medium text-slate-800 mb-1.5"
                >
                  {t.messageLabel}
                </label>
                <textarea
                  id="message-input"
                  rows={3}
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  placeholder={t.messagePlaceholder}
                  className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-amber-600 focus:border-amber-600"
                />
              </div>
            )}

            <div className="pt-2">
              <label
                htmlFor="admission-consent"
                className="flex items-start gap-2.5 text-xs text-slate-600 mb-4 cursor-pointer"
              >
                <input
                  id="admission-consent"
                  type="checkbox"
                  checked={consent}
                  onChange={(e) => setConsent(e.target.checked)}
                  className="mt-0.5 h-4 w-4 shrink-0 rounded border-slate-300 text-amber-600 focus:ring-amber-600 cursor-pointer"
                />
                <span>
                  मैं सहमत हूँ कि मेरी दी गई जानकारी सिर्फ़ एडमिशन संबंधी संपर्क के लिए
                  {' '}
                  <span className="font-semibold text-slate-800">{school.displayNameHi}</span>
                  {' '}
                  द्वारा उपयोग की जाएगी और किसी तीसरे पक्ष के साथ साझा नहीं की जाएगी।
                </span>
              </label>

              <button
                type="submit"
                disabled={submitting}
                className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-3 text-sm font-semibold text-white bg-slate-900 hover:bg-slate-800 disabled:opacity-60 disabled:cursor-not-allowed rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Send className="w-4 h-4" />
                <span>{submitting ? 'भेजा जा रहा है...' : t.submitButton}</span>
              </button>
            </div>
          </form>
        )}
      </div>

      {/* दायां कॉलम: स्कूल विवरण, उपलब्ध कक्षाएं और रेफरेंस नंबर स्टेटस ट्रैकर */}
      <div className="lg:col-span-5 space-y-6">
        <div className="bg-white border border-slate-200 rounded-xl p-6">
          <h2 className="text-base font-bold text-slate-900">
            स्कूल प्रवेश जानकारी (School Admission Details)
          </h2>
          <div className="mt-3 space-y-2.5 text-xs text-slate-600">
            <div className="flex items-center justify-between py-1.5 border-b border-slate-100">
              <span>स्कूल सबडोमेन (Subdomain)</span>
              <span className="font-mono font-semibold text-slate-900">
                {schoolLabel(school.subdomain)}
              </span>
            </div>
            <div className="flex items-center justify-between py-1.5 border-b border-slate-100">
              <span>आधिकारिक व्हाट्सएप हेल्पलाइन</span>
              <span className="font-mono tabular-nums font-semibold text-slate-900">
                +{school.whatsappNumber}
              </span>
            </div>
            <div className="flex items-center justify-between py-1.5 border-b border-slate-100">
              <span>उपलब्ध कक्षाएं (Configured Classes)</span>
              <span className="font-mono tabular-nums font-semibold text-slate-900">
                {school.classes.length}
              </span>
            </div>
          </div>

          <div className="mt-4">
            <div className="text-xs font-medium text-slate-500 mb-2">
              सत्र 2026-27 के लिए खुली कक्षाएं:
            </div>
            <div className="text-xs text-slate-700 leading-relaxed">
              {school.classes.join(' · ')}
            </div>
          </div>
        </div>

        {school.features.referenceStatusLookup && (
          <div className="bg-white border border-slate-200 rounded-xl p-6">
            <h2 className="text-base font-bold text-slate-900">
              {t.lookupRefHeading}
            </h2>
            <p className="mt-1 text-xs text-slate-500">
              फॉर्म जमा करने के बाद प्राप्त रेफरेंस नंबर दर्ज करके अपने आवेदन की वर्तमान स्थिति जानें।
            </p>
            <form onSubmit={handleLookup} className="mt-4 space-y-2">
              <input
                type="text"
                aria-label={t.lookupRefHeading}
                value={lookupInput}
                onChange={(e) => setLookupInput(e.target.value)}
                placeholder={t.lookupRefPlaceholder}
                className="w-full px-3 py-2 text-xs font-mono uppercase bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-amber-600"
              />
              <div className="flex gap-2">
                <input
                  type="tel"
                  aria-label="आवेदन में दर्ज फ़ोन नंबर"
                  value={lookupPhone}
                  onChange={(e) => setLookupPhone(e.target.value)}
                  placeholder="आवेदन में दर्ज 10 अंकों का फ़ोन नंबर"
                  className="flex-1 px-3 py-2 text-xs font-mono bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-amber-600"
                />
                <button
                  type="submit"
                  disabled={lookupLoading}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-amber-700 hover:bg-amber-800 disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Search className="w-3.5 h-3.5" />
                  <span>{lookupLoading ? 'खोज रहे हैं...' : t.lookupRefBtn}</span>
                </button>
              </div>
            </form>

            {lookupError && (
              <div className="mt-3 p-3 bg-amber-50 border border-amber-200 rounded-lg text-xs text-amber-900">
                {lookupError}
              </div>
            )}

            {lookupResult && lookupResult !== 'NOT_FOUND' && (
              <div className="mt-4 p-4 bg-slate-50 border border-slate-200 rounded-lg text-xs space-y-1.5">
                <div className="font-mono font-bold text-slate-900">
                  {lookupResult.referenceNumber}
                </div>
                <div className="text-slate-700">
                  छात्र: <strong>{lookupResult.studentName}</strong> · कक्षा:{' '}
                  <strong>{lookupResult.className}</strong>
                </div>
                <div className="text-slate-700">
                  वर्तमान स्टेटस:{' '}
                  <strong className="text-amber-800">
                    {LEAD_STATUS_LABELS[lookupResult.status].bilingual}
                  </strong>
                </div>
                {lookupResult.notes && (
                  <div className="text-slate-600 pt-1 border-t border-slate-200">
                    स्कूल रिमार्क: {lookupResult.notes}
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
