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
  Loader2,
  MessageSquare,
  Phone,
  Search,
  Send,
  ShieldAlert,
} from 'lucide-react';
import { schoolLabel } from '../lib/app-config';
import { ApiError } from '../lib/api-client';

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
      // "Reference + phone match nahi hua" ek expected outcome hai, server
      // glitch nahi — isliye dedicated empty-state dikhta hai, red alert nahi.
      if (err instanceof ApiError && err.code === 'REFERENCE_NOT_FOUND') {
        setLookupResult('NOT_FOUND');
      } else if (err instanceof Error) {
        setLookupError(err.message);
        setLookupResult(null);
      } else {
        setLookupError('रेफरेंस स्टेटस प्राप्त नहीं हो सका।');
        setLookupResult(null);
      }
    } finally {
      setLookupLoading(false);
    }
  };

  const handleDismissLookup = () => {
    setLookupResult(null);
    setLookupError(null);
  };

  if (!school.features.admissionInquiry) {
    return (
      <section className="max-w-3xl mx-auto my-8 pm-card p-8">
        <div className="flex items-start gap-4">
          <ShieldAlert className="w-6 h-6 text-warning-700 shrink-0 mt-1" />
          <div>
            <h2 className="text-xl font-bold text-fg">
              {t.featureDisabledTitle}
            </h2>
            <p className="mt-2 text-small text-fg-muted leading-relaxed">
              {t.featureDisabledDesc}
            </p>
            <div className="mt-4 pt-4 border-t border-border text-sm text-fg flex items-center gap-2 font-mono tabular-nums">
              <Phone className="w-4 h-4 text-fg-muted" />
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
      <div className="lg:col-span-7 pm-card shadow-lift pm-rise p-6 sm:p-8">
        <div className="inline-flex items-center rounded-full bg-warning-100 px-3 py-1 text-xs font-bold text-warning-800 mb-3">
          {t.parentPortalKicker} · {schoolLabel(school.subdomain)}
        </div>
        <h1 className="text-2xl sm:text-3xl font-bold text-fg tracking-tight text-balance">
          {lang === 'hi' ? school.displayNameHi : school.displayNameEn}
        </h1>
        <p className="mt-1 text-sm text-fg-muted">
          {lang === 'hi' ? school.cityHi : school.cityEn} · {t.parentFormTitle}
        </p>
        <p className="mt-3 text-sm text-fg-muted leading-relaxed border-b border-border pb-5">
          {t.parentFormDesc}
        </p>

        {submittedLead ? (
          <div
            role="status"
            className="mt-6 p-6 rounded-lg pm-alert-success"
            data-testid="inquiry-confirmation-card"
          >
            <div className="flex items-center gap-2.5 text-success-800 font-semibold text-lg">
              <CheckCircle2 className="w-5 h-5 text-success-700 shrink-0" />
              <span>{t.referenceSuccessTitle}</span>
            </div>

            <div className="mt-4 bg-surface border border-success-200 rounded-lg p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <div className="text-xs text-fg-muted">
                  {t.referenceNumberLabel}
                </div>
                <div
                  className="text-2xl font-bold font-mono tabular-nums text-fg mt-0.5 break-all"
                  data-testid="generated-reference-number"
                >
                  {submittedLead.referenceNumber}
                </div>
              </div>
              <button
                type="button"
                onClick={() => handleCopyRef(submittedLead.referenceNumber)}
                className="inline-flex items-center gap-1.5 min-h-11 px-4 text-small font-medium text-fg bg-surface-muted hover:bg-peacock-100 rounded-lg transition-colors whitespace-nowrap shrink-0"
              >
                <Copy className="w-3.5 h-3.5" />
                <span>{copiedRef ? 'कॉपी हो गया (Copied)' : 'रेफरेंस कॉपी करें'}</span>
              </button>
            </div>

            <div className="mt-4 text-xs text-fg-muted space-y-1">
              <div>
                छात्र (Student):{' '}
                <strong className="text-fg">{submittedLead.studentName}</strong> ·
                कक्षा (Class):{' '}
                <strong className="text-fg">{submittedLead.className}</strong>
              </div>
              <div>
                फ़ोन (Phone):{' '}
                <strong className="font-mono tabular-nums text-fg">
                  {submittedLead.phone}
                </strong>{' '}
                · वर्तमान स्टेटस:{' '}
                <strong className="text-success-800">
                  {LEAD_STATUS_LABELS[submittedLead.status].bilingual}
                </strong>
              </div>
            </div>

            {school.features.whatsappNotification && (
              <div className="mt-5 pt-5 border-t border-success-200">
                <div className="text-sm font-semibold text-fg flex items-center gap-2">
                  <MessageSquare className="w-4 h-4 text-success-700" />
                  <span>
                    {t.whatsappDispatchedTitle} (+{school.whatsappNumber})
                  </span>
                </div>
                <p className="text-xs text-fg-muted mt-1">
                  {t.whatsappDispatchedDesc}
                </p>
                <pre className="mt-3 p-3 bg-surface border border-border rounded-md text-xs text-fg whitespace-pre-wrap font-mono leading-relaxed">
                  {submittedLead.whatsappMessageText}
                </pre>
                <div className="mt-4 flex flex-wrap items-center gap-3">
                  <a
                    href={submittedLead.whatsappUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-2 min-h-11 px-4 py-2.5 text-xs font-semibold text-white bg-success-700 hover:bg-success-800 rounded-lg transition-colors whitespace-nowrap shrink-0"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    <span>{t.sendOnWhatsappBtn}</span>
                  </a>
                  <button
                    type="button"
                    onClick={() => setSubmittedLead(null)}
                    className="min-h-11 px-4 py-2.5 text-xs font-medium text-fg bg-white border border-border-input hover:bg-surface-muted rounded-lg transition-colors whitespace-nowrap shrink-0"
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
                  className="min-h-11 px-4 py-2 text-xs font-medium text-fg bg-white border border-border-input hover:bg-surface-muted rounded-lg transition-colors whitespace-nowrap shrink-0"
                >
                  {t.submitAnotherBtn}
                </button>
              </div>
            )}
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="mt-6 space-y-5" noValidate>
            <div>
              <label
                htmlFor="student-name-input"
                className="pm-label"
              >
                {t.studentNameLabel} <span className="text-danger-600" aria-hidden="true">*</span>
              </label>
              <input
                id="student-name-input"
                type="text"
                required
                value={studentName}
                onChange={(e) => setStudentName(e.target.value)}
                placeholder={t.studentNamePlaceholder}
                className="pm-input"
              />
            </div>

            {school.visibleFields.parentName && (
              <div>
                <label
                  htmlFor="parent-name-input"
                  className="pm-label"
                >
                  {t.parentNameLabel} <span className="text-danger-600" aria-hidden="true">*</span>
                </label>
                <input
                  id="parent-name-input"
                  type="text"
                  required
                  autoComplete="name"
                  value={parentName}
                  onChange={(e) => setParentName(e.target.value)}
                  placeholder={t.parentNamePlaceholder}
                  className="pm-input"
                />
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label
                  htmlFor="phone-input"
                  className="pm-label"
                >
                  {t.phoneLabel} <span className="text-danger-600" aria-hidden="true">*</span>
                </label>
                <input
                  id="phone-input"
                  type="tel"
                  required
                  autoComplete="tel"
                  inputMode="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder={t.phonePlaceholder}
                  className="pm-input font-mono tabular-nums"
                />
              </div>

              <div>
                <label
                  htmlFor="class-select"
                  className="pm-label"
                >
                  {t.classLabel} <span className="text-danger-600" aria-hidden="true">*</span>
                </label>
                <select
                  id="class-select"
                  value={className}
                  onChange={(e) => setClassName(e.target.value)}
                  className="pm-input"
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
                  className="pm-label"
                >
                  {t.messageLabel}
                </label>
                <textarea
                  id="message-input"
                  rows={3}
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  placeholder={t.messagePlaceholder}
                  className="pm-input"
                />
              </div>
            )}

            <div className="pt-2">
              <label
                htmlFor="admission-consent"
                className="flex items-start gap-2.5 min-h-11 text-small text-fg-muted mb-4 cursor-pointer"
              >
                <input
                  id="admission-consent"
                  type="checkbox"
                  checked={consent}
                  onChange={(e) => setConsent(e.target.checked)}
                  className="mt-0.5 h-5 w-5 shrink-0 rounded border-border-input accent-warning-700 cursor-pointer"
                />
                <span>
                  मैं सहमत हूँ कि मेरी दी गई जानकारी सिर्फ़ एडमिशन संबंधी संपर्क के लिए
                  {' '}
                  <span className="font-semibold text-fg">{school.displayNameHi}</span>
                  {' '}
                  द्वारा उपयोग की जाएगी और किसी तीसरे पक्ष के साथ साझा नहीं की जाएगी।
                </span>
              </label>

              {errorMsg && (
                <div role="alert" className="pm-alert-error mb-4">
                  {errorMsg}
                </div>
              )}

              <button
                type="submit"
                disabled={submitting}
                aria-busy={submitting}
                className="pm-btn-marigold min-h-12 w-full sm:w-auto px-6"
              >
                {submitting ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Send className="w-4 h-4" />
                )}
                <span>{submitting ? 'भेजा जा रहा है...' : t.submitButton}</span>
              </button>
            </div>
          </form>
        )}
      </div>

      {/* दायां कॉलम: स्कूल विवरण, उपलब्ध कक्षाएं और रेफरेंस नंबर स्टेटस ट्रैकर */}
      <div className="lg:col-span-5 space-y-6">
        <div className="pm-card pm-rise-1 p-6">
          <h2 className="text-base font-bold text-peacock-950">
            स्कूल प्रवेश जानकारी (School Admission Details)
          </h2>
          <div className="mt-3 space-y-2.5 text-small text-fg-muted">
            <div className="flex items-center justify-between py-1.5 border-b border-border">
              <span>स्कूल सबडोमेन (Subdomain)</span>
              <span className="font-mono font-semibold text-fg">
                {schoolLabel(school.subdomain)}
              </span>
            </div>
            <div className="flex items-center justify-between py-1.5 border-b border-border">
              <span>आधिकारिक व्हाट्सएप हेल्पलाइन</span>
              <span className="font-mono tabular-nums font-semibold text-fg">
                +{school.whatsappNumber}
              </span>
            </div>
            <div className="flex items-center justify-between py-1.5 border-b border-border">
              <span>उपलब्ध कक्षाएं (Configured Classes)</span>
              <span className="font-mono tabular-nums font-semibold text-fg">
                {school.classes.length}
              </span>
            </div>
          </div>

          <div className="mt-4">
            <div className="text-xs font-medium text-fg-muted mb-2">
              सत्र 2026-27 के लिए खुली कक्षाएं:
            </div>
            <div className="text-small text-fg leading-relaxed">
              {school.classes.join(' · ')}
            </div>
          </div>
        </div>

        {school.features.referenceStatusLookup && (
          <div className="pm-card pm-rise-2 p-6">
            <h2 className="text-base font-bold text-peacock-950">
              {t.lookupRefHeading}
            </h2>
            <p className="mt-1 text-small text-fg-muted">
              फॉर्म जमा करने के बाद प्राप्त रेफरेंस नंबर दर्ज करके अपने आवेदन की वर्तमान स्थिति जानें।
            </p>
            <form onSubmit={handleLookup} className="mt-4 space-y-2">
              <div>
                <label className="pm-label" htmlFor="lookup-ref-input">
                  {t.lookupRefHeading}
                </label>
                <input
                  id="lookup-ref-input"
                  type="text"
                  value={lookupInput}
                  onChange={(e) => setLookupInput(e.target.value)}
                  placeholder={t.lookupRefPlaceholder}
                  className="pm-input font-mono uppercase"
                />
              </div>
              <div className="flex gap-2 items-end">
                <div className="flex-1">
                  <label className="pm-label" htmlFor="lookup-phone-input">
                    आवेदन में दर्ज फ़ोन नंबर
                  </label>
                  <input
                    id="lookup-phone-input"
                    type="tel"
                    value={lookupPhone}
                    onChange={(e) => setLookupPhone(e.target.value)}
                    placeholder="आवेदन में दर्ज 10 अंकों का फ़ोन नंबर"
                    className="pm-input font-mono"
                  />
                </div>
                <button
                  type="submit"
                  disabled={lookupLoading}
                  className="pm-btn-primary min-h-12 px-3.5 py-2 text-xs whitespace-nowrap cursor-pointer"
                >
                  <Search className="w-3.5 h-3.5" />
                  <span>{lookupLoading ? 'खोज रहे हैं...' : t.lookupRefBtn}</span>
                </button>
              </div>
            </form>

            {lookupError && (
              <div role="alert" className="mt-3 pm-alert-warning">
                {lookupError}
              </div>
            )}

            {lookupResult === 'NOT_FOUND' && (
              <div
                role="status"
                data-testid="lookup-not-found"
                className="mt-4 p-4 bg-warning-50 border border-warning-200 rounded-lg"
              >
                <div className="text-sm font-semibold text-warning-800">
                  {t.lookupNotFoundTitle}
                </div>
                <p className="mt-1 text-xs text-fg leading-relaxed">
                  {t.lookupNotFoundDesc}
                </p>
                <div className="mt-3 flex flex-wrap items-center gap-2">
                  <a
                    href={`https://wa.me/${school.whatsappNumber}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex min-h-11 items-center gap-1.5 px-3 text-xs font-semibold text-white bg-success-700 hover:bg-success-800 rounded-lg transition-colors"
                  >
                    <MessageSquare className="w-3.5 h-3.5" />
                    <span>{t.contactSchoolWhatsappBtn}</span>
                  </a>
                  <button
                    type="button"
                    onClick={handleDismissLookup}
                    className="min-h-11 px-3 text-xs font-medium text-fg bg-white border border-border-input hover:bg-surface-muted rounded-lg transition-colors"
                  >
                    {t.lookupTryAgainBtn}
                  </button>
                </div>
              </div>
            )}

            {lookupResult && lookupResult !== 'NOT_FOUND' && (
              <div
                role="status"
                className="mt-4 p-4 bg-info-50 border border-info-100 rounded-lg text-xs space-y-1.5"
              >
                <div className="font-mono font-bold text-fg">
                  {lookupResult.referenceNumber}
                </div>
                <div className="text-fg">
                  छात्र: <strong>{lookupResult.studentName}</strong> · कक्षा:{' '}
                  <strong>{lookupResult.className}</strong>
                </div>
                <div className="text-fg">
                  वर्तमान स्टेटस:{' '}
                  <strong className="text-info-800">
                    {LEAD_STATUS_LABELS[lookupResult.status].bilingual}
                  </strong>
                </div>
                {lookupResult.notes && (
                  <div className="text-fg-muted pt-1 border-t border-info-100">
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
