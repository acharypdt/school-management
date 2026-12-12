'use client';

import React, { useState } from 'react';
import { PublicSchool, SignupApiInput, isValidSubdomain, normalizeSubdomain } from '@pragya/shared';
import { LanguageMode } from '../lib/i18n';
import { ApiError } from '../lib/api-client';
import { Building2, Loader2, ShieldCheck } from 'lucide-react';

interface SchoolSignupPanelProps {
  lang: LanguageMode;
  existingSchools: PublicSchool[];
  onSignup: (input: SignupApiInput) => Promise<PublicSchool>;
  onSelectSchool: (subdomain: string) => void;
}

const DEFAULT_CLASSES = [
  'नर्सरी (Nursery)',
  'केजी (KG)',
  'कक्षा 1 (Class 1)',
  'कक्षा 6 (Class 6)',
  'कक्षा 9 (Class 9)',
];

export function SchoolSignupPanel({
  existingSchools,
  onSignup,
  onSelectSchool,
}: SchoolSignupPanelProps) {
  const [subdomain, setSubdomain] = useState('');
  const [displayNameHi, setDisplayNameHi] = useState('');
  const [cityHi, setCityHi] = useState('');
  const [whatsappNumber, setWhatsappNumber] = useState('');
  const [adminPassword, setAdminPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [adminEmail, setAdminEmail] = useState('');
  const [inviteCode, setInviteCode] = useState('');
  const [classesInput, setClassesInput] = useState(DEFAULT_CLASSES.join('\n'));

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [created, setCreated] = useState<PublicSchool | null>(null);

  const normalized = normalizeSubdomain(subdomain);
  const subdomainTaken =
    normalized.length > 0 && existingSchools.some((school) => school.subdomain === normalized);

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError(null);

    if (!isValidSubdomain(normalized)) {
      setError('सबडोमेन में केवल a-z, 0-9 और - इस्तेमाल करें (2 से 32 अक्षर)।');
      return;
    }
    if (subdomainTaken) {
      setError('यह सबडोमेन पहले से किसी स्कूल के पास है। कृपया दूसरा चुनें।');
      return;
    }
    if (!/^[^^\s@]+@[^\s@]+\.[^\s@]+$/.test(adminEmail.trim())) {
      setError('कृपया मान्य ईमेल दर्ज करें — यही आपकी login ID होगी।');
      return;
    }
    if (existingSchools.some((sc) => sc.adminEmail.trim().toLowerCase() === adminEmail.trim().toLowerCase())) {
      setError('यह ईमेल पहले से किसी स्कूल के नाम पर है। दूसरा ईमेल चुनें या login करें।');
      return;
    }
    if (adminPassword.length < 8 || !/[A-Za-z]/.test(adminPassword) || !/\d/.test(adminPassword)) {
      setError('पासवर्ड कम से कम 8 अक्षरों का हो, एक अक्षर (A-Z) और एक अंक (0-9) ज़रूरी है।');
      return;
    }
    if (adminPassword !== confirmPassword) {
      setError('पासवर्ड और उसका दोहराव मेल नहीं खाते।');
      return;
    }

    const classes = classesInput
      .split('\n')
      .map((value) => value.trim())
      .filter(Boolean);

    setSubmitting(true);
    try {
      const school = await onSignup({
        subdomain: normalized,
        displayNameHi: displayNameHi.trim(),
        displayNameEn: '',
        cityHi: cityHi.trim(),
        cityEn: '',
        whatsappNumber: whatsappNumber.trim(),
        adminEmail: adminEmail.trim().toLowerCase(),
        adminPassword,
        classes: classes.length > 0 ? classes : DEFAULT_CLASSES,
        visibleFields: { parentName: true, message: true },
        features: {
          admissionInquiry: true,
          whatsappNotification: true,
          referenceStatusLookup: true,
        },
        inviteCode: inviteCode.trim(),
      });
      setCreated(school);
    } catch (signupError) {
      setError(
        signupError instanceof ApiError
          ? signupError.message
          : 'स्कूल सेटअप नहीं हो सका। कृपया पुनः प्रयास करें।'
      );
    } finally {
      setSubmitting(false);
    }
  };

  if (created) {
    return (
      <div className="max-w-xl mx-auto my-6 pm-card border-emerald-200 p-6 sm:p-8">
        <div className="flex items-center gap-2 text-emerald-700 text-xs font-semibold mb-2">
          <ShieldCheck className="w-4 h-4" />
          <span>स्कूल सेटअप पूरा हुआ</span>
        </div>
        <h1 className="text-xl font-bold text-slate-900">{created.displayNameHi}</h1>
        <p className="mt-2 text-sm text-slate-600">
          आपका स्कूल <span className="font-mono font-semibold">{created.subdomain}</span> के रूप में
          तैयार है और आप पहले से एडमिन के रूप में लॉग इन हैं। अब आप कक्षाएँ, फ़ॉर्म फ़ील्ड, फ़ीचर और
          अपना पिन खुद बदल सकते हैं।
        </p>
        <div className="mt-5 flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => onSelectSchool(created.subdomain)}
            className="px-4 py-2 text-xs font-semibold text-slate-900 bg-amber-500 hover:bg-amber-400 rounded-lg cursor-pointer"
          >
            अपने स्कूल का डैशबोर्ड खोलें
          </button>
          <button
            type="button"
            onClick={() => {
              setCreated(null);
              setSubdomain('');
              setDisplayNameHi('');
              setCityHi('');
              setWhatsappNumber('');
              setAdminPassword('');
              setConfirmPassword('');
              setAdminEmail('');
            }}
            className="px-4 py-2 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg cursor-pointer"
          >
            एक और स्कूल जोड़ें
          </button>
        </div>
      </div>
    );
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="max-w-3xl mx-auto my-6 pm-card p-6 sm:p-8"
    >
      <div className="flex items-center gap-2 text-amber-800 text-xs font-semibold mb-2">
        <Building2 className="w-4 h-4" />
        <span>स्कूल स्वयं पंजीकरण</span>
      </div>
      <h1 className="text-xl font-bold text-slate-900">अपना स्कूल खुद सेटअप करें</h1>
      <p className="mt-2 text-sm text-slate-600">
        नीचे जानकारी भरें — स्कूल तुरंत बन जाएगा और आप एडमिन के रूप में लॉग इन हो जाएँगे। बाद में
        सेटिंग्स टैब से कक्षाएँ, फ़ॉर्म फ़ील्ड, फ़ीचर और पासवर्ड कभी भी बदल सकते हैं।
      </p>

      <div className="mt-6 grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div>
          <label htmlFor="signup-subdomain" className="block text-xs font-semibold text-slate-800 mb-1">
            स्कूल हैंडल (@username)
          </label>
          <input
            id="signup-subdomain"
            type="text"
            required
            value={subdomain}
            onChange={(event) => setSubdomain(event.target.value)}
            placeholder="मेरे-स्कूल-का-नाम-english-me"
            className="w-full px-3.5 py-2 text-sm font-mono bg-white border border-slate-300 rounded-lg"
          />
          <p className="mt-1 text-[11px] text-slate-500">
            {normalized ? `आपका पहचान: ${normalized}` : 'केवल a-z, 0-9 और -'}
            {subdomainTaken && ' · यह सबडोमेन उपलब्ध नहीं है'}
          </p>
        </div>

        <div>
          <label htmlFor="signup-name" className="block text-xs font-semibold text-slate-800 mb-1">
            स्कूल का नाम
          </label>
          <input
            id="signup-name"
            type="text"
            required
            value={displayNameHi}
            onChange={(event) => setDisplayNameHi(event.target.value)}
            placeholder="आपके स्कूल का पूरा नाम"
            className="w-full px-3.5 py-2 text-sm bg-white border border-slate-300 rounded-lg"
          />
        </div>

        <div>
          <label htmlFor="signup-city" className="block text-xs font-semibold text-slate-800 mb-1">
            शहर
          </label>
          <input
            id="signup-city"
            type="text"
            value={cityHi}
            onChange={(event) => setCityHi(event.target.value)}
            placeholder="शहर, राज्य (उदा. लखनऊ, उत्तर प्रदेश)"
            className="w-full px-3.5 py-2 text-sm bg-white border border-slate-300 rounded-lg"
          />
        </div>

        <div>
          <label htmlFor="signup-whatsapp" className="block text-xs font-semibold text-slate-800 mb-1">
            व्हाट्सएप नंबर
          </label>
          <input
            id="signup-whatsapp"
            type="tel"
            required
            value={whatsappNumber}
            onChange={(event) => setWhatsappNumber(event.target.value)}
            placeholder="91XXXXXXXXXX (देश कोड सहित)"
            className="w-full px-3.5 py-2 text-sm font-mono bg-white border border-slate-300 rounded-lg"
          />
          <p className="mt-1 text-[11px] text-slate-500">देश कोड के साथ 10-12 अंक</p>
        </div>

        <div>
          <label htmlFor="signup-password" className="block text-xs font-semibold text-slate-800 mb-1">
            पासवर्ड (Password) *
          </label>
          <input
            id="signup-password"
            type="password"
            required
            minLength={8}
            maxLength={128}
            autoComplete="new-password"
            value={adminPassword}
            onChange={(event) => setAdminPassword(event.target.value)}
            placeholder="कम से कम 8 अक्षर (अक्षर + अंक)"
            className="pm-input font-mono"
          />
          <p className="mt-1 text-[11px] text-slate-500">
            एक अक्षर (A-Z) और एक अंक (0-9) ज़रूरी है। 5 गलत प्रयासों पर खाता 15 मिनट के लिए लॉक हो जाता है।
          </p>
        </div>

        <div>
          <label htmlFor="signup-confirm" className="block text-xs font-semibold text-slate-800 mb-1">
            पासवर्ड दोबारा *
          </label>
          <input
            id="signup-confirm"
            type="password"
            required
            autoComplete="new-password"
            value={confirmPassword}
            onChange={(event) => setConfirmPassword(event.target.value)}
            placeholder="वही पासवर्ड दोबारा लिखें"
            className="pm-input font-mono"
          />
        </div>

        <div>
          <label htmlFor="signup-email" className="block text-xs font-semibold text-slate-800 mb-1">
            एडमिन ईमेल (Login ID) *
          </label>
          <input
            id="signup-email"
            type="email"
            value={adminEmail}
            onChange={(event) => setAdminEmail(event.target.value)}
            placeholder="principal@school.edu.in"
            className="w-full px-3.5 py-2 text-sm bg-white border border-slate-300 rounded-lg"
          />
        </div>
      </div>

      <div className="mt-4">
        <label htmlFor="signup-classes" className="block text-xs font-semibold text-slate-800 mb-1">
          कक्षाएँ (हर पंक्ति में एक)
        </label>
        <textarea
          id="signup-classes"
          rows={4}
          value={classesInput}
          onChange={(event) => setClassesInput(event.target.value)}
          className="w-full px-3.5 py-2 text-xs bg-white border border-slate-300 rounded-lg font-mono"
        />
      </div>

      <div className="mt-4 max-w-sm">
        <label htmlFor="signup-invite" className="block text-xs font-semibold text-slate-800 mb-1">
          आमंत्रण कोड (यदि स्कूल ने दिया हो)
        </label>
        <input
          id="signup-invite"
          type="text"
          value={inviteCode}
          onChange={(event) => setInviteCode(event.target.value)}
          placeholder="वैकल्पिक"
          className="w-full px-3.5 py-2 text-sm font-mono bg-white border border-slate-300 rounded-lg"
        />
      </div>

      {error && (
        <p
          role="alert"
          className="mt-4 text-xs font-medium text-red-800 bg-red-50 border border-red-200 rounded-lg p-3"
        >
          {error}
        </p>
      )}

      <button
        type="submit"
        disabled={submitting}
        className="mt-6 inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-slate-950 bg-amber-500 hover:bg-amber-400 disabled:opacity-60 rounded-lg transition-colors cursor-pointer"
      >
        {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Building2 className="w-4 h-4" />}
        <span>{submitting ? 'सेटअप हो रहा है...' : 'स्कूल बनाएँ और लॉग इन करें'}</span>
      </button>
    </form>
  );
}
