'use client';

import React, { useState } from 'react';
import { PublicSchool, UpdateSchoolApiInput } from '@pragya/shared';
import { LanguageMode } from '../lib/i18n';
import {
  Check,
  KeyRound,
  Lock,
  Plus,
  Save,
  Sliders,
  ToggleLeft,
  ToggleRight,
  Trash2,
} from 'lucide-react';
import { schoolLabel } from '../lib/app-config';

interface SchoolSettingsPanelProps {
  school: PublicSchool;
  authenticatedSchoolSubdomain: string | null;
  lang: LanguageMode;
  onLoginAdmin: (subdomain: string, pin: string) => Promise<boolean>;
  onSaveSchoolSettings: (input: UpdateSchoolApiInput) => Promise<void>;
  onChangePin: (currentPin: string, newPin: string) => Promise<void>;
}

export function SchoolSettingsPanel({
  school,
  authenticatedSchoolSubdomain,
  lang,
  onLoginAdmin,
  onSaveSchoolSettings,
  onChangePin,
}: SchoolSettingsPanelProps) {
  const isAuthenticated = authenticatedSchoolSubdomain === school.subdomain;
  const [gatePin, setGatePin] = useState('');
  const [gateError, setGateError] = useState<string | null>(null);
  const [gateLoading, setGateLoading] = useState(false);

  const [displayNameHi, setDisplayNameHi] = useState(school.displayNameHi);
  const [displayNameEn, setDisplayNameEn] = useState(school.displayNameEn);
  const [cityHi, setCityHi] = useState(school.cityHi);
  const [whatsappNumber, setWhatsappNumber] = useState(school.whatsappNumber);
  const [classes, setClasses] = useState<string[]>(school.classes);
  const [newClassInput, setNewClassInput] = useState('');
  const [visibleFields, setVisibleFields] = useState(school.visibleFields);
  const [features, setFeatures] = useState(school.features);
  const [saveSuccess, setSaveSuccess] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const [currentPin, setCurrentPin] = useState('');
  const [newPin, setNewPin] = useState('');
  const [confirmPin, setConfirmPin] = useState('');
  const [pinSaving, setPinSaving] = useState(false);
  const [pinError, setPinError] = useState<string | null>(null);
  const [pinSuccess, setPinSuccess] = useState(false);

  if (!isAuthenticated) {
    return (
      <div className="max-w-xl mx-auto my-6 bg-white border border-slate-200 rounded-xl p-6 sm:p-8">
        <div className="flex items-center gap-2 text-amber-800 text-xs font-semibold mb-2">
          <Lock className="w-4 h-4" />
          <span>स्कूल-लेवल सेटिंग्स सुरक्षा गेट · {schoolLabel(school.subdomain)}</span>
        </div>
        <h1 className="text-xl font-bold text-slate-900">
          {school.displayNameHi} — सेटिंग्स बदलने के लिए एडमिन लॉगिन करें
        </h1>
        <p className="mt-2 text-sm text-slate-600">
          प्रत्येक स्कूल केवल अपनी क्लास लिस्ट, व्हाट्सएप नंबर, फॉर्म फील्ड्स और फीचर टॉगल बदल सकता है।
        </p>
        <form
          onSubmit={async (event) => {
            event.preventDefault();
            setGateError(null);
            setGateLoading(true);
            try {
              const ok = await onLoginAdmin(school.subdomain, gatePin.trim());
              if (!ok) setGateError('अमान्य पिन। कृपया पुनः प्रयास करें।');
              else setGatePin('');
            } catch (err) {
              setGateError(err instanceof Error ? err.message : 'लॉगिन नहीं हो सका।');
            } finally {
              setGateLoading(false);
            }
          }}
          className="mt-5 flex flex-col sm:flex-row gap-2 max-w-md"
        >
          <input
            type="password"
            value={gatePin}
            onChange={(event) => setGatePin(event.target.value)}
            placeholder="एडमिन पिन दर्ज करें"
            aria-label="एडमिन पिन"
            className="flex-1 px-3.5 py-2.5 text-sm font-mono bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-amber-600"
          />
          <button
            type="submit"
            disabled={gateLoading}
            className="inline-flex items-center justify-center gap-2 px-5 py-2.5 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 disabled:opacity-60 rounded-lg transition-colors cursor-pointer"
          >
            <KeyRound className="w-3.5 h-3.5" />
            <span>{gateLoading ? 'लॉगिन हो रहा है...' : 'लॉगिन करें'}</span>
          </button>
        </form>
        {gateError && (
          <div className="mt-3 p-3 bg-red-50 border border-red-200 rounded-lg text-xs font-medium text-red-800">
            {gateError}
          </div>
        )}
      </div>
    );
  }

  const handleAddClass = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = newClassInput.trim();
    if (!cleaned || classes.includes(cleaned)) return;
    setClasses([...classes, cleaned]);
    setNewClassInput('');
  };

  const handleRemoveClass = (clsToRemove: string) => {
    if (classes.length <= 1) return;
    setClasses(classes.filter((c) => c !== clsToRemove));
  };

  const handleSaveAll = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaveError(null);
    setSaving(true);
    try {
      await onSaveSchoolSettings({
        displayNameHi: displayNameHi.trim() || school.displayNameHi,
        displayNameEn: displayNameEn.trim() || displayNameHi.trim() || school.displayNameEn,
        cityHi: cityHi.trim() || school.cityHi,
        whatsappNumber: whatsappNumber.replace(/[^\d+]/g, '').trim() || school.whatsappNumber,
        classes,
        visibleFields: {
          studentName: true,
          parentName: visibleFields.parentName,
          phone: true,
          className: true,
          message: visibleFields.message,
        },
        features: {
          admissionInquiry: features.admissionInquiry,
          whatsappNotification: features.whatsappNotification,
          referenceStatusLookup: features.referenceStatusLookup,
        },
      });
      setSaveSuccess(true);
      setTimeout(() => setSaveSuccess(false), 3000);
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : 'सेटिंग्स सेव नहीं हो सकीं।');
    } finally {
      setSaving(false);
    }
  };

  const handleChangePin = async () => {
    setPinError(null);
    setPinSuccess(false);

    if (newPin.length < 6) {
      setPinError('नया पिन कम से कम 6 अक्षरों का होना चाहिए।');
      return;
    }
    if (newPin !== confirmPin) {
      setPinError('नया पिन और उसका दोहराव मेल नहीं खाते।');
      return;
    }

    setPinSaving(true);
    try {
      await onChangePin(currentPin, newPin);
      setPinSuccess(true);
      setCurrentPin('');
      setNewPin('');
      setConfirmPin('');
    } catch (error) {
      setPinError(error instanceof Error ? error.message : 'पिन नहीं बदला जा सका।');
    } finally {
      setPinSaving(false);
    }
  };

  return (
    <>
    <form onSubmit={handleSaveAll} className="space-y-6">
      <div className="bg-white border border-slate-200 rounded-xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="text-xs font-semibold text-amber-800">
            स्कूल-लेवल कॉन्फ़िगरेशन · {schoolLabel(school.subdomain)}
          </div>
          <h1 className="text-xl sm:text-2xl font-bold text-slate-900 mt-1">
            {lang === 'hi' ? school.displayNameHi : school.displayNameEn} — स्कूल सेटिंग्स
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            डिस्प्ले नेम, व्हाट्सएप नंबर, क्लास लिस्ट, पब्लिक फॉर्म फील्ड्स और प्रति-स्कूल फीचर ऑन/ऑफ नियंत्रित करें।
          </p>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          {saveSuccess && (
            <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700">
              <Check className="w-4 h-4" />
              <span>सेटिंग्स सेव हो गईं!</span>
            </span>
          )}
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-2 px-5 py-2.5 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Save className="w-4 h-4" />
            <span>{saving ? 'सेव हो रहा है...' : 'स्कूल सेटिंग्स सेव करें'}</span>
          </button>
        </div>
      </div>

      {saveError && (
        <div
          role="alert"
          className="p-3.5 bg-red-50 border border-red-200 rounded-lg text-xs font-medium text-red-800"
        >
          {saveError}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* 1. स्कूल पहचान और व्हाट्सएप नंबर */}
        <div className="lg:col-span-6 bg-white border border-slate-200 rounded-xl p-6 space-y-4">
          <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
            <Sliders className="w-4 h-4 text-slate-700" />
            <span>1. डिस्प्ले नेम और व्हाट्सएप नंबर</span>
          </h2>

          <div>
            <label
              htmlFor="settings-display-hi"
              className="block text-xs font-semibold text-slate-700 mb-1"
            >
              स्कूल डिस्प्ले नेम (हिंदी)
            </label>
            <input
              id="settings-display-hi"
              type="text"
              value={displayNameHi}
              onChange={(e) => setDisplayNameHi(e.target.value)}
              className="w-full px-3.5 py-2 text-sm bg-white border border-slate-300 rounded-lg"
            />
          </div>

          <div>
            <label
              htmlFor="settings-display-en"
              className="block text-xs font-semibold text-slate-700 mb-1"
            >
              स्कूल डिस्प्ले नेम (English)
            </label>
            <input
              id="settings-display-en"
              type="text"
              value={displayNameEn}
              onChange={(e) => setDisplayNameEn(e.target.value)}
              className="w-full px-3.5 py-2 text-sm bg-white border border-slate-300 rounded-lg"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label
                htmlFor="settings-whatsapp"
                className="block text-xs font-semibold text-slate-700 mb-1"
              >
                स्कूल का व्हाट्सएप नंबर (कोड सहित)
              </label>
              <input
                id="settings-whatsapp"
                type="tel"
                value={whatsappNumber}
                onChange={(e) => setWhatsappNumber(e.target.value)}
                className="w-full px-3.5 py-2 text-sm font-mono tabular-nums bg-white border border-slate-300 rounded-lg"
              />
            </div>

            <div>
              <label
                htmlFor="settings-city"
                className="block text-xs font-semibold text-slate-700 mb-1"
              >
                शहर / परिसर (City / Campus)
              </label>
              <input
                id="settings-city"
                type="text"
                value={cityHi}
                onChange={(e) => setCityHi(e.target.value)}
                className="w-full px-3.5 py-2 text-sm bg-white border border-slate-300 rounded-lg"
              />
            </div>
          </div>
        </div>

        {/* 2. पब्लिक फॉर्म फील्ड्स और प्रति-स्कूल फीचर ऑन/ऑफ */}
        <div className="lg:col-span-6 bg-white border border-slate-200 rounded-xl p-6 space-y-5">
          <div>
            <h2 className="text-base font-bold text-slate-900">
              2. कौन से पब्लिक फॉर्म फील्ड दिखाने हैं (Form Field Visibility)
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              छात्र का नाम, फ़ोन नंबर और क्लास अनिवार्य हैं। आप अभिभावक का नाम और संदेश फील्ड ऑन/ऑफ कर सकते हैं।
            </p>

            <div className="mt-3 space-y-2.5 text-xs">
              <div className="flex items-center justify-between py-2 px-3 bg-slate-50 border border-slate-200 rounded-lg">
                <span className="font-medium text-slate-700">
                  छात्र का नाम · फ़ोन नंबर · कक्षा (अनिवार्य फील्ड्स)
                </span>
                <span className="font-semibold text-slate-500">हमेशा चालू (Required)</span>
              </div>

              <div className="flex items-center justify-between py-2 px-3 bg-white border border-slate-200 rounded-lg">
                <div>
                  <div className="font-semibold text-slate-900">
                    पैरेंट / अभिभावक का नाम (Parent Name Field)
                  </div>
                  <div className="text-slate-500">
                    पब्लिक एडमिशन फॉर्म में पैरेंट का नाम दिखाएं
                  </div>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={visibleFields.parentName}
                  onClick={() =>
                    setVisibleFields((prev) => ({
                      ...prev,
                      parentName: !prev.parentName,
                    }))
                  }
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md font-semibold text-xs border border-slate-300 cursor-pointer"
                >
                  {visibleFields.parentName ? (
                    <>
                      <ToggleRight className="w-4 h-4 text-emerald-700" />
                      <span className="text-emerald-800">चालू (On)</span>
                    </>
                  ) : (
                    <>
                      <ToggleLeft className="w-4 h-4 text-slate-400" />
                      <span className="text-slate-600">बंद (Off)</span>
                    </>
                  )}
                </button>
              </div>

              <div className="flex items-center justify-between py-2 px-3 bg-white border border-slate-200 rounded-lg">
                <div>
                  <div className="font-semibold text-slate-900">
                    संदेश / प्रश्न (Message Field)
                  </div>
                  <div className="text-slate-500">
                    पब्लिक एडमिशन फॉर्म में मुक्त संदेश बॉक्स दिखाएं
                  </div>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={visibleFields.message}
                  onClick={() =>
                    setVisibleFields((prev) => ({
                      ...prev,
                      message: !prev.message,
                    }))
                  }
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md font-semibold text-xs border border-slate-300 cursor-pointer"
                >
                  {visibleFields.message ? (
                    <>
                      <ToggleRight className="w-4 h-4 text-emerald-700" />
                      <span className="text-emerald-800">चालू (On)</span>
                    </>
                  ) : (
                    <>
                      <ToggleLeft className="w-4 h-4 text-slate-400" />
                      <span className="text-slate-600">बंद (Off)</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>

          <div className="pt-4 border-t border-slate-200">
            <h2 className="text-base font-bold text-slate-900">
              3. प्रति-स्कूल फीचर ऑन/ऑफ (Per-School Feature Flags)
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              प्रत्येक स्कूल के लिए मॉड्यूल्स को स्वतंत्र रूप से चालू या बंद करें (अभी इन्क्वायरी, बाद में और)।
            </p>

            <div className="mt-3 space-y-2.5 text-xs">
              <div className="flex items-center justify-between py-2 px-3 bg-white border border-slate-200 rounded-lg">
                <div>
                  <div className="font-semibold text-slate-900">
                    ऑनलाइन एडमिशन इन्क्वायरी मॉड्यूल (Admission Inquiry Feature)
                  </div>
                  <div className="text-slate-500">
                    पैरेंट्स के लिए पब्लिक एडमिशन फॉर्म स्वीकार करें
                  </div>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={features.admissionInquiry}
                  onClick={() =>
                    setFeatures((prev) => ({
                      ...prev,
                      admissionInquiry: !prev.admissionInquiry,
                    }))
                  }
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md font-semibold text-xs border border-slate-300 cursor-pointer"
                >
                  {features.admissionInquiry ? (
                    <>
                      <ToggleRight className="w-4 h-4 text-emerald-700" />
                      <span className="text-emerald-800">चालू (On)</span>
                    </>
                  ) : (
                    <>
                      <ToggleLeft className="w-4 h-4 text-slate-400" />
                      <span className="text-slate-600">बंद (Off)</span>
                    </>
                  )}
                </button>
              </div>

              <div className="flex items-center justify-between py-2 px-3 bg-white border border-slate-200 rounded-lg">
                <div>
                  <div className="font-semibold text-slate-900">
                    व्हाट्सएप नोटिफिकेशन अलर्ट (WhatsApp Alert Dispatch)
                  </div>
                  <div className="text-slate-500">
                    सबमिट करने पर स्कूल के व्हाट्सएप नंबर पर तुरंत सूचित करें
                  </div>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={features.whatsappNotification}
                  onClick={() =>
                    setFeatures((prev) => ({
                      ...prev,
                      whatsappNotification: !prev.whatsappNotification,
                    }))
                  }
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md font-semibold text-xs border border-slate-300 cursor-pointer"
                >
                  {features.whatsappNotification ? (
                    <>
                      <ToggleRight className="w-4 h-4 text-emerald-700" />
                      <span className="text-emerald-800">चालू (On)</span>
                    </>
                  ) : (
                    <>
                      <ToggleLeft className="w-4 h-4 text-slate-400" />
                      <span className="text-slate-600">बंद (Off)</span>
                    </>
                  )}
                </button>
              </div>

              <div className="flex items-center justify-between py-2 px-3 bg-white border border-slate-200 rounded-lg">
                <div>
                  <div className="font-semibold text-slate-900">
                    पैरेंट रेफरेंस स्टेटस ट्रैकर (Reference Status Lookup)
                  </div>
                  <div className="text-slate-500">
                    पैरेंट्स को रेफरेंस नंबर से आवेदन स्थिति देखने दें
                  </div>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={features.referenceStatusLookup}
                  onClick={() =>
                    setFeatures((prev) => ({
                      ...prev,
                      referenceStatusLookup: !prev.referenceStatusLookup,
                    }))
                  }
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md font-semibold text-xs border border-slate-300 cursor-pointer"
                >
                  {features.referenceStatusLookup ? (
                    <>
                      <ToggleRight className="w-4 h-4 text-emerald-700" />
                      <span className="text-emerald-800">चालू (On)</span>
                    </>
                  ) : (
                    <>
                      <ToggleLeft className="w-4 h-4 text-slate-400" />
                      <span className="text-slate-600">बंद (Off)</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* 3. स्कूल क्लास लिस्ट कॉन्फ़िगरेशन */}
      <div className="bg-white border border-slate-200 rounded-xl p-6">
        <h2 className="text-base font-bold text-slate-900">
          4. स्कूल क्लास लिस्ट (Configured Class List)
        </h2>
        <p className="text-xs text-slate-500 mt-0.5">
          पब्लिक एडमिशन फॉर्म और एडमिन फ़िल्टर में दिखाई देने वाली कक्षाएं यहां से जोड़ें या हटाएं।
        </p>

        <div className="mt-4 flex flex-wrap gap-2">
          {classes.map((cls) => (
            <div
              key={cls}
              className="inline-flex items-center gap-2 px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs font-medium text-slate-800"
            >
              <span>{cls}</span>
              {classes.length > 1 && (
                <button
                  type="button"
                  onClick={() => handleRemoveClass(cls)}
                  aria-label={`${cls} को हटाएं`}
                  className="text-slate-400 hover:text-red-600 transition-colors cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          ))}
        </div>

        <div className="mt-4 flex flex-col sm:flex-row gap-2 max-w-md">
          <input
            type="text"
            aria-label="नई कक्षा का नाम"
            value={newClassInput}
            onChange={(e) => setNewClassInput(e.target.value)}
            placeholder="उदा. कक्षा 12 - कला (Class 12 Arts)"
            className="flex-1 px-3.5 py-2 text-xs bg-white border border-slate-300 rounded-lg"
          />
          <button
            type="button"
            onClick={handleAddClass}
            className="inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-semibold text-slate-900 bg-amber-100 hover:bg-amber-200 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>नई कक्षा जोड़ें</span>
          </button>
        </div>
      </div>
    </form>

    <section className="mt-6 bg-white border border-slate-200 rounded-xl p-6">
      <div className="flex items-center gap-2 text-xs font-semibold text-amber-800">
        <KeyRound className="w-4 h-4" />
        <span>एडमिन पिन बदलें</span>
      </div>
      <h2 className="text-lg font-bold text-slate-900 mt-1">अपना पिन खुद बदलें</h2>
      <p className="text-xs text-slate-500 mt-0.5">
        वर्तमान पिन डालकर नया पिन सेट करें। नया पिन कम से कम 6 अक्षरों का होना चाहिए।
      </p>

      <div className="mt-4 grid grid-cols-1 sm:grid-cols-3 gap-3 max-w-2xl">
        <input
          type="password"
          aria-label="वर्तमान पिन"
          value={currentPin}
          onChange={(event) => setCurrentPin(event.target.value)}
          placeholder="वर्तमान पिन"
          className="px-3.5 py-2 text-sm font-mono bg-white border border-slate-300 rounded-lg"
        />
        <input
          type="password"
          aria-label="नया पिन"
          value={newPin}
          onChange={(event) => setNewPin(event.target.value)}
          placeholder="नया पिन (6+ अक्षर)"
          className="px-3.5 py-2 text-sm font-mono bg-white border border-slate-300 rounded-lg"
        />
        <input
          type="password"
          aria-label="नया पिन दोबारा"
          value={confirmPin}
          onChange={(event) => setConfirmPin(event.target.value)}
          placeholder="नया पिन दोबारा"
          className="px-3.5 py-2 text-sm font-mono bg-white border border-slate-300 rounded-lg"
        />
      </div>

      {pinError && (
        <p role="alert" className="mt-3 text-xs font-medium text-red-800 bg-red-50 border border-red-200 rounded-lg p-3 max-w-2xl">
          {pinError}
        </p>
      )}
      {pinSuccess && (
        <p className="mt-3 text-xs font-semibold text-emerald-700">
          पिन बदल दिया गया। अगली बार नए पिन से लॉगिन करें।
        </p>
      )}

      <button
        type="button"
        onClick={handleChangePin}
        disabled={pinSaving}
        className="mt-4 inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-slate-900 bg-amber-100 hover:bg-amber-200 disabled:opacity-60 rounded-lg transition-colors cursor-pointer"
      >
        <KeyRound className="w-3.5 h-3.5" />
        <span>{pinSaving ? 'बदला जा रहा है...' : 'पिन अपडेट करें'}</span>
      </button>
    </section>
    </>
  );
}
