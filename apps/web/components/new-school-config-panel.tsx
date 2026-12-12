'use client';

import React, { useState } from 'react';
import { PublicSchool, RegisterSchoolApiInput } from '@pragya/shared';
import { Building2, CheckCircle2, FileJson, PlusCircle } from 'lucide-react';
import { schoolLabel, APP_HOST } from '../lib/app-config';

interface NewSchoolConfigPanelProps {
  existingSchools: PublicSchool[];
  onCreateSchoolByConfig: (
    input: RegisterSchoolApiInput,
    platformToken: string
  ) => Promise<PublicSchool>;
  onSelectSchoolSubdomain: (subdomain: string) => void;
}

export function NewSchoolConfigPanel({
  existingSchools,
  onCreateSchoolByConfig,
  onSelectSchoolSubdomain,
}: NewSchoolConfigPanelProps) {
  const [subdomain, setSubdomain] = useState('');
  const [displayNameHi, setDisplayNameHi] = useState('');
  const [displayNameEn, setDisplayNameEn] = useState('');
  const [cityHi, setCityHi] = useState('');
  const [whatsappNumber, setWhatsappNumber] = useState('');
  const [adminEmail, setAdminEmail] = useState('');
  const [adminPassword, setAdminPassword] = useState('');
  const [classesText, setClassesText] = useState(
    'नर्सरी (Nursery), कक्षा 1 (Class 1), कक्षा 6 (Class 6), कक्षा 9 (Class 9)'
  );
  const [showParentName, setShowParentName] = useState(true);
  const [showMessage, setShowMessage] = useState(true);
  const [inquiryEnabled, setInquiryEnabled] = useState(true);
  const [platformToken, setPlatformToken] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [createdSchool, setCreatedSchool] = useState<PublicSchool | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSubmitting(true);

    try {
      const classesList = classesText
        .split(',')
        .map((c) => c.trim())
        .filter(Boolean);

      const created = await onCreateSchoolByConfig(
        {
          subdomain,
          displayNameHi,
          displayNameEn,
          cityHi,
          cityEn: cityHi,
          whatsappNumber,
          adminEmail: adminEmail.trim().toLowerCase(),
          adminPassword,
          classes: classesList,
          visibleFields: {
            parentName: showParentName,
            message: showMessage,
          },
          features: {
            admissionInquiry: inquiryEnabled,
            whatsappNotification: true,
            referenceStatusLookup: true,
          },
        },
        platformToken
      );

      setCreatedSchool(created);
      setSubdomain('');
      setDisplayNameHi('');
      setDisplayNameEn('');
      setAdminPassword('');
      setPlatformToken('');
    } catch (err: unknown) {
      if (err instanceof Error) {
        setErrorMsg(err.message.replace(/^[A-Z_]+:\s*/, ''));
      } else {
        setErrorMsg('नया स्कूल कॉन्फ़िगर करने में त्रुटि हुई।');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const liveJsonPreview = JSON.stringify(
    {
      subdomain: subdomain || 'new-school',
      domainUrl: schoolLabel(subdomain || 'new-school'),
      displayNameHi,
      displayNameEn,
      whatsappNumber,
      classes: classesText
        .split(',')
        .map((c) => c.trim())
        .filter(Boolean),
      visibleFields: {
        studentName: true,
        parentName: showParentName,
        phone: true,
        className: true,
        message: showMessage,
      },
      features: {
        admissionInquiry: inquiryEnabled,
        whatsappNotification: true,
      },
    },
    null,
    2
  );

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
      <div className="lg:col-span-7 pm-card p-6 sm:p-8">
        <div className="text-xs font-semibold text-amber-800 mb-1">
          ज़ीरो-कोड मल्टी-टेनेंट ऑनबोर्डिंग · Zero-Code School Setup
        </div>
        <h1 className="text-2xl font-bold text-slate-900">
          केवल कॉन्फ़िगरेशन द्वारा नया स्कूल सेट अप करें (कोई कोड चेंज नहीं)
        </h1>
        <p className="mt-1.5 text-sm text-slate-600 leading-relaxed">
          नया स्कूल जोड़ने के लिए किसी डेवलपर या कोड बदलाव की आवश्यकता नहीं है। नीचे स्कूल का सबडोमेन, व्हाट्सएप नंबर और कक्षाएं कॉन्फ़िगर करें — सिस्टम तुरंत एक आइसोलेटेड टेनेंट तैयार कर देगा।
        </p>

        {createdSchool && (
          <div
            className="mt-5 p-5 bg-emerald-50 border border-emerald-200 rounded-lg"
            data-testid="new-school-created-banner"
          >
            <div className="flex items-center gap-2 text-emerald-900 font-bold text-base">
              <CheckCircle2 className="w-5 h-5 text-emerald-700 shrink-0" />
              <span>
                नया स्कूल &ldquo;{createdSchool.displayNameHi}&rdquo; ({schoolLabel(createdSchool.subdomain)}) सक्रिय हो गया है!
              </span>
            </div>
            <p className="text-xs text-emerald-800 mt-1">
              इस स्कूल का अपना अलग डेटाबेस पार्टीशन और पब्लिक एडमिशन फॉर्म तैयार है। अन्य स्कूलों को इसका डेटा दिखाई नहीं देगा।
            </p>
            <div className="mt-3 flex flex-wrap gap-3">
              <button
                type="button"
                onClick={() => onSelectSchoolSubdomain(createdSchool.subdomain)}
                className="px-4 py-2 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg transition-colors cursor-pointer"
              >
                {schoolLabel(createdSchool.subdomain)} का पोर्टल खोलें
              </button>
            </div>
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-6 space-y-4">
          {errorMsg && (
            <div
              role="alert"
              className="p-3 bg-red-50 border border-red-200 rounded-lg text-xs font-medium text-red-800"
            >
              {errorMsg}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label
                htmlFor="config-subdomain"
                className="block text-xs font-semibold text-slate-800 mb-1"
              >
                स्कूल हैंडल (@username) *
              </label>
              <div className="flex items-center">
                <span className="px-2.5 py-2 text-xs font-mono text-slate-500 bg-slate-100 border border-r-0 border-slate-300 rounded-l-lg">
                  @{APP_HOST}/
                </span>
                <input
                  id="config-subdomain"
                  type="text"
                  required
                  value={subdomain}
                  onChange={(e) => setSubdomain(e.target.value)}
                  placeholder="your-school"
                  className="w-full px-3 py-2 text-sm font-mono bg-white border border-slate-300 rounded-r-lg focus:outline-none focus:ring-2 focus:ring-amber-600"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="config-whatsapp"
                className="block text-xs font-semibold text-slate-800 mb-1"
              >
                व्हाट्सएप नोटिफिकेशन नंबर *
              </label>
              <input
                id="config-whatsapp"
                type="tel"
                required
                value={whatsappNumber}
                onChange={(e) => setWhatsappNumber(e.target.value)}
                placeholder="91XXXXXXXXXX"
                className="w-full px-3.5 py-2 text-sm font-mono tabular-nums bg-white border border-slate-300 rounded-lg"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label
                htmlFor="config-name-hi"
                className="block text-xs font-semibold text-slate-800 mb-1"
              >
                स्कूल डिस्प्ले नेम (हिंदी) *
              </label>
              <input
                id="config-name-hi"
                type="text"
                required
                value={displayNameHi}
                onChange={(e) => setDisplayNameHi(e.target.value)}
                placeholder="आपके स्कूल का नाम (हिंदी)"
                className="w-full px-3.5 py-2 text-sm bg-white border border-slate-300 rounded-lg"
              />
            </div>

            <div>
              <label
                htmlFor="config-name-en"
                className="block text-xs font-semibold text-slate-800 mb-1"
              >
                स्कूल डिस्प्ले नेम (English)
              </label>
              <input
                id="config-name-en"
                type="text"
                value={displayNameEn}
                onChange={(e) => setDisplayNameEn(e.target.value)}
                placeholder="School name (English)"
                className="w-full px-3.5 py-2 text-sm bg-white border border-slate-300 rounded-lg"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label
                htmlFor="config-city"
                className="block text-xs font-semibold text-slate-800 mb-1"
              >
                शहर / राज्य (City)
              </label>
              <input
                id="config-city"
                type="text"
                value={cityHi}
                onChange={(e) => setCityHi(e.target.value)}
                placeholder="शहर, राज्य"
                className="w-full px-3.5 py-2 text-sm bg-white border border-slate-300 rounded-lg"
              />
            </div>

            <div>
              <label
                htmlFor="config-email"
                className="block text-xs font-semibold text-slate-800 mb-1"
              >
                एडमिन ईमेल (Login ID) *
              </label>
              <input
                id="config-email"
                type="email"
                required
                autoComplete="email"
                value={adminEmail}
                onChange={(e) => setAdminEmail(e.target.value)}
                placeholder="principal@school.edu.in"
                className="pm-input"
              />
              <p className="mt-1 text-[11px] text-slate-500">
                यही ईमेल login के लिए use होगा।
              </p>
            </div>

            <div>
              <label
                htmlFor="config-password"
                className="block text-xs font-semibold text-slate-800 mb-1"
              >
                प्रिंसिपल / एडमिन पासवर्ड *
              </label>
              <input
                id="config-password"
                type="password"
                required
                minLength={8}
                maxLength={128}
                autoComplete="new-password"
                value={adminPassword}
                onChange={(e) => setAdminPassword(e.target.value)}
                placeholder="कम से कम 8 अक्षर (अक्षर + अंक)"
                className="pm-input font-mono"
              />
              <p className="mt-1 text-[11px] text-slate-500">
                एक अक्षर (A-Z) और एक अंक (0-9) ज़रूरी है। 5 गलत प्रयासों पर खाता 15 मिनट के लिए लॉक हो जाता है।
              </p>
            </div>
          </div>

          <div>
            <label
              htmlFor="config-platform-token"
              className="block text-xs font-semibold text-slate-800 mb-1"
            >
              प्लेटफ़ॉर्म एडमिन टोकन *
            </label>
            <input
              id="config-platform-token"
              type="password"
              required
              value={platformToken}
              onChange={(e) => setPlatformToken(e.target.value)}
              placeholder="PLATFORM_SETUP_TOKEN"
              className="w-full px-3.5 py-2 text-sm font-mono bg-white border border-slate-300 rounded-lg"
            />
            <p className="text-xs text-slate-500 mt-1">
              नया स्कूल बनाना प्लेटफ़ॉर्म-लेवल कार्रवाई है। यह टोकन केवल प्लेटफ़ॉर्म एडमिन के पास होना चाहिए।
            </p>
          </div>

          <div>
            <label
              htmlFor="config-classes"
              className="block text-xs font-semibold text-slate-800 mb-1"
            >
              कक्षाओं की सूची (कॉमा से अलग करें) *
            </label>
            <input
              id="config-classes"
              type="text"
              required
              value={classesText}
              onChange={(e) => setClassesText(e.target.value)}
              className="w-full px-3.5 py-2 text-xs bg-white border border-slate-300 rounded-lg"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1 text-xs">
            <label className="flex items-center gap-2 p-2.5 bg-slate-50 border border-slate-200 rounded-lg cursor-pointer">
              <input
                type="checkbox"
                checked={showParentName}
                onChange={(e) => setShowParentName(e.target.checked)}
              />
              <span>पैरेंट का नाम फील्ड दिखाएं</span>
            </label>

            <label className="flex items-center gap-2 p-2.5 bg-slate-50 border border-slate-200 rounded-lg cursor-pointer">
              <input
                type="checkbox"
                checked={showMessage}
                onChange={(e) => setShowMessage(e.target.checked)}
              />
              <span>मैसेज फील्ड दिखाएं</span>
            </label>

            <label className="flex items-center gap-2 p-2.5 bg-slate-50 border border-slate-200 rounded-lg cursor-pointer">
              <input
                type="checkbox"
                checked={inquiryEnabled}
                onChange={(e) => setInquiryEnabled(e.target.checked)}
              />
              <span>इन्क्वायरी फीचर चालू रखें</span>
            </label>
          </div>

          <div className="pt-2">
            <button
              type="submit"
              disabled={submitting}
              className="pm-btn-primary px-6 py-3 text-xs cursor-pointer"
            >
              <PlusCircle className="w-4 h-4" />
              <span>{submitting ? 'स्कूल बन रहा है...' : 'कॉन्फ़िगरेशन द्वारा नया स्कूल सक्रिय करें'}</span>
            </button>
          </div>
        </form>
      </div>

      {/* दायां कॉलम: लाइव कॉन्फ़िग JSON प्रीव्यू और पंजीकृत स्कूल सबडोमेन */}
      <div className="lg:col-span-5 space-y-6">
        <div className="pm-card p-6">
          <h2 className="text-sm font-bold text-navy-950 flex items-center gap-2">
            <Building2 className="w-4 h-4 text-slate-700" />
            <span>पंजीकृत आइसोलेटेड स्कूल ({existingSchools.length})</span>
          </h2>
          <p className="text-xs text-slate-500 mt-1">
            किसी भी स्कूल पर क्लिक करके उसके सबडोमेन पोर्टल पर स्विच करें:
          </p>
          <div className="mt-3 space-y-2">
            {existingSchools.map((s) => (
              <div
                key={s.subdomain}
                className="p-3 bg-slate-50 border border-slate-200 rounded-lg flex items-center justify-between gap-2 text-xs"
              >
                <div>
                  <div className="font-bold text-slate-900">
                    {s.displayNameHi}
                  </div>
                  <div className="font-mono text-slate-500 mt-0.5">
                    {schoolLabel(s.subdomain)}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => onSelectSchoolSubdomain(s.subdomain)}
                  className="px-3 py-1.5 text-xs font-semibold text-slate-900 bg-white border border-slate-300 hover:bg-slate-100 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  पोर्टल खोलें
                </button>
              </div>
            ))}
          </div>
        </div>

        <div className="pm-card p-6">
          <h2 className="text-sm font-bold text-navy-950 flex items-center gap-2">
            <FileJson className="w-4 h-4 text-slate-700" />
            <span>लाइव स्कूल कॉन्फ़िगरेशन पेलोड (No-Code Config JSON)</span>
          </h2>
          <pre className="mt-3 p-3.5 bg-slate-900 text-slate-100 rounded-lg text-xs font-mono overflow-x-auto leading-relaxed">
            {liveJsonPreview}
          </pre>
        </div>
      </div>
    </div>
  );
}
