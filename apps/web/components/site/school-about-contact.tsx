'use client';

import React from 'react';
import {
  ArrowRight,
  Clock,
  Globe,
  Mail,
  MapPin,
  MessageCircle,
  Phone,
  PlusCircle,
} from 'lucide-react';
import type { PublicSchool } from '@pragya/shared';
import type { LanguageMode } from '../../lib/i18n';
import type { PublicSection } from '../../lib/portal-roles';
import { schoolUrl } from '../../lib/app-config';
import { SchoolsDirectory } from '../schools-directory';

interface SchoolAboutPageProps {
  school: PublicSchool;
  schools: PublicSchool[];
  lang: LanguageMode;
  onNavigateSection: (section: PublicSection) => void;
  onSelectSchool: (subdomain: string) => void;
}

export function SchoolAboutPage({
  school,
  schools,
  lang,
  onNavigateSection,
  onSelectSchool,
}: SchoolAboutPageProps) {
  const schoolName = lang === 'hi' ? school.displayNameHi : school.displayNameEn;
  const schoolCity = lang === 'hi' ? school.cityHi : school.cityEn;

  const pillars = [
    {
      num: '01.',
      title: lang === 'hi' ? 'सशक्त शैक्षणिक आधार' : 'Structured Academic Rigor',
      body:
        lang === 'hi'
          ? 'स्पष्ट अवधारणाओं, नियमित अभ्यास और द्विभाषी (हिंदी + इंग्लिश) संवाद पर केंद्रित पाठ्यक्रम।'
          : 'Concept-driven instruction balancing bilingual fluency, analytical mathematics, and scientific inquiry.',
    },
    {
      num: '02.',
      title: lang === 'hi' ? 'अनुशासन व सुरक्षित परिसर' : 'Safe & Inclusive Campus',
      body:
        lang === 'hi'
          ? 'स्वच्छ, हवादार कक्षाएं, प्रशिक्षित शिक्षक और विद्यार्थियों की सुरक्षा व कल्याण पर निरंतर ध्यान।'
          : 'Clean, airy classrooms, attentive supervision, and a calm campus culture built on mutual respect.',
    },
    {
      num: '03.',
      title: lang === 'hi' ? 'पारदर्शी अभिभावक संवाद' : 'Transparent Parent Communication',
      body:
        lang === 'hi'
          ? 'ऑनलाइन प्रवेश ट्रैकिंग, डिजिटल सूचना पट्ट, उपस्थिति रिकॉर्ड और परीक्षा परिणाम एक ही पोर्टल पर।'
          : 'Real-time admission tracking, official notices, attendance registers, and report cards accessible online.',
    },
    {
      num: '04.',
      title: lang === 'hi' ? 'चरित्र निर्माण एवं खेलकूद' : 'Holistic Co-Curricular Growth',
      body:
        lang === 'hi'
          ? 'योग, खेलकूद, वाद-विवाद, कला और सामुदायिक गतिविधियों से विद्यार्थियों का सर्वांगीण विकास।'
          : 'Athletics, arts, debate, and community service woven into the weekly school schedule.',
    },
  ];

  return (
    <div className="mx-auto w-full max-w-shell px-4 py-10 sm:px-6 sm:py-14 space-y-14">
      {/* Page Header */}
      <section className="max-w-3xl">
        <p className="text-xs font-semibold text-brand-700">
          {lang === 'hi' ? 'विद्यालय परिचय' : 'About the Institution'}
        </p>
        <h1 className="mt-2 font-display text-3xl sm:text-4xl font-bold text-navy-950">
          {schoolName}
        </h1>
        <p className="mt-3 text-base text-fg-muted leading-relaxed">
          {lang === 'hi'
            ? `${schoolCity} में स्थित हमारा विद्यालय प्रत्येक विद्यार्थी की बौद्धिक जिज्ञासा, नैतिक मूल्यों और आत्मविश्वास को निखारने के लिए समर्पित है।`
            : `Located in ${schoolCity}, our school is dedicated to nurturing intellectual curiosity, ethical grounding, and lifelong confidence in every learner.`}
        </p>
      </section>

      {/* Principal's Message & Vision (Balanced 2-Column Editorial Split) */}
      <section className="pm-card overflow-hidden grid grid-cols-1 lg:grid-cols-12 items-stretch">
        <div className="lg:col-span-4 bg-surface-subtle">
          <img
            src="/images/school_principal_portrait.webp"
            alt={lang === 'hi' ? 'प्रधानाचार्य का संदेश' : "Principal's Portrait"}
            width={1024}
            height={1024}
            loading="lazy"
            decoding="async"
            referrerPolicy="no-referrer"
            className="h-72 lg:h-full w-full object-cover object-top"
          />
        </div>
        <div className="lg:col-span-8 p-6 sm:p-10 flex flex-col justify-between gap-6">
          <div className="space-y-4">
            <p className="text-xs font-semibold text-brand-700">
              {lang === 'hi' ? 'प्रधानाचार्य की कलम से' : "From the Principal's Desk"}
            </p>
            <h2 className="font-display text-2xl font-bold text-navy-950">
              {lang === 'hi'
                ? 'शिक्षा केवल परीक्षा उत्तीर्ण करना नहीं, जीवन की तैयारी है'
                : 'Education is the quiet craft of building thoughtful, capable citizens'}
            </h2>
            <p className="text-sm sm:text-base text-fg-muted leading-relaxed">
              {lang === 'hi'
                ? `${schoolName} में हम मानते हैं कि हर बच्चे में अनूठी प्रतिभा होती है। हमारे अनुभवी शिक्षक पारंपरिक मूल्यों और आधुनिक डिजिटल संसाधनों के संतुलन के साथ विद्यार्थियों को प्रश्न पूछने, सीखने और आगे बढ़ने के लिए प्रेरित करते हैं।`
                : `At ${schoolName}, we believe every child carries unique potential. Our faculty combines warm personal mentorship with structured academics and modern school systems so parents stay informed and students thrive every day.`}
            </p>
          </div>

          <div className="pt-4 border-t border-border flex flex-wrap items-center justify-between gap-4 text-sm">
            <div>
              <p className="font-semibold text-navy-950">
                {lang === 'hi' ? 'प्रधानाचार्य कार्यालय' : 'Office of the Principal'}
              </p>
              <p className="text-xs text-fg-muted">
                {schoolName} · {schoolCity}
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigateSection('admissions')}
              className="pm-btn-primary text-xs px-4 py-2 cursor-pointer"
            >
              <span>{lang === 'hi' ? 'कैंपस विज़िट हेतु संपर्क करें' : 'Schedule a Campus Visit'}</span>
              <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          </div>
        </div>
      </section>

      {/* Four Editorial Pillars */}
      <section className="space-y-6">
        <h2 className="font-display text-2xl font-bold text-navy-950">
          {lang === 'hi' ? 'हमारी शैक्षणिक विशेषताएँ' : 'Our Guiding Principles'}
        </h2>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {pillars.map((pillar) => (
            <div key={pillar.num} className="pm-card p-6 space-y-2">
              <p className="font-mono text-xs font-semibold text-brand-700">{pillar.num}</p>
              <h3 className="font-display text-lg font-bold text-navy-950">{pillar.title}</h3>
              <p className="text-sm text-fg-muted leading-relaxed">{pillar.body}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Partner Schools Network Directory */}
      {schools.length > 0 && (
        <section className="pt-4 border-t border-border space-y-4">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <p className="text-xs font-semibold text-brand-700">
                {lang === 'hi' ? 'प्रज्ञा मित्र विद्यालय नेटवर्क' : 'Pragya Mitra School Network'}
              </p>
              <h2 className="mt-1 font-display text-2xl font-bold text-navy-950">
                {lang === 'hi' ? 'अन्य पंजीकृत विद्यालय खोजें' : 'Explore Registered Campuses'}
              </h2>
            </div>
            <button
              type="button"
              onClick={() => onNavigateSection('signup')}
              className="pm-btn-ghost text-xs px-4 py-2 cursor-pointer"
            >
              <PlusCircle className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{lang === 'hi' ? 'अपना विद्यालय पंजीकृत करें' : 'Register Your School'}</span>
            </button>
          </div>
          <SchoolsDirectory
            schools={schools}
            lang={lang}
            onSelectSchool={(subdomain) => {
              onSelectSchool(subdomain);
              onNavigateSection('home');
            }}
          />
        </section>
      )}
    </div>
  );
}

interface SchoolContactPageProps {
  school: PublicSchool;
  lang: LanguageMode;
  onNavigateSection: (section: PublicSection) => void;
}

export function SchoolContactPage({
  school,
  lang,
  onNavigateSection,
}: SchoolContactPageProps) {
  const schoolName = lang === 'hi' ? school.displayNameHi : school.displayNameEn;
  const schoolCity = lang === 'hi' ? school.cityHi : school.cityEn;

  return (
    <div className="mx-auto w-full max-w-shell px-4 py-10 sm:px-6 sm:py-14 space-y-10">
      <div className="max-w-2xl">
        <p className="text-xs font-semibold text-brand-700">
          {lang === 'hi' ? 'संपर्क एवं परामर्श कार्यालय' : 'Contact & Admissions Office'}
        </p>
        <h1 className="mt-2 font-display text-3xl sm:text-4xl font-bold text-navy-950">
          {lang === 'hi' ? `${schoolName} से संपर्क करें` : `Contact ${schoolName}`}
        </h1>
        <p className="mt-3 text-base text-fg-muted leading-relaxed">
          {lang === 'hi'
            ? 'प्रवेश प्रक्रिया, शुल्क संरचना, कैंपस भ्रमण या किसी भी शैक्षणिक जानकारी के लिए हमारे कार्यालय से सीधे जुड़ें।'
            : 'Reach our admissions and administrative desk for campus tours, fee details, class availability, or parent assistance.'}
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Contact Details Grid */}
        <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="pm-card p-6 space-y-2">
            <span className="inline-flex h-10 w-10 items-center justify-center rounded-lg bg-navy-50 text-navy-800">
              <MapPin className="w-5 h-5" aria-hidden="true" />
            </span>
            <h2 className="font-display text-base font-bold text-navy-950 pt-1">
              {lang === 'hi' ? 'विद्यालय परिसर' : 'Campus Location'}
            </h2>
            <p className="text-sm text-fg">{schoolName}</p>
            <p className="text-sm text-fg-muted">{schoolCity}</p>
          </div>

          <div className="pm-card p-6 space-y-2">
            <span className="inline-flex h-10 w-10 items-center justify-center rounded-lg bg-success-50 text-success-700">
              <Phone className="w-5 h-5" aria-hidden="true" />
            </span>
            <h2 className="font-display text-base font-bold text-navy-950 pt-1">
              {lang === 'hi' ? 'आधिकारिक व्हाट्सएप हेल्पलाइन' : 'Official WhatsApp Helpline'}
            </h2>
            <p className="font-mono text-base font-semibold text-navy-950 tabular-nums">
              +{school.whatsappNumber}
            </p>
            <a
              href={`https://wa.me/${school.whatsappNumber}`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-success-700 hover:underline pt-1"
            >
              <MessageCircle className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{lang === 'hi' ? 'व्हाट्सएप पर संदेश भेजें' : 'Chat on WhatsApp'}</span>
            </a>
          </div>

          <div className="pm-card p-6 space-y-2">
            <span className="inline-flex h-10 w-10 items-center justify-center rounded-lg bg-brand-50 text-brand-700">
              <Mail className="w-5 h-5" aria-hidden="true" />
            </span>
            <h2 className="font-display text-base font-bold text-navy-950 pt-1">
              {lang === 'hi' ? 'प्रशासन ईमेल' : 'Administration Email'}
            </h2>
            <p className="text-sm font-mono text-fg break-all">
              {school.adminEmail || 'office@school.edu.in'}
            </p>
            <p className="text-xs text-fg-muted">
              {lang === 'hi' ? 'आधिकारिक पत्राचार हेतु' : 'For official correspondence'}
            </p>
          </div>

          <div className="pm-card p-6 space-y-2">
            <span className="inline-flex h-10 w-10 items-center justify-center rounded-lg bg-navy-50 text-navy-800">
              <Clock className="w-5 h-5" aria-hidden="true" />
            </span>
            <h2 className="font-display text-base font-bold text-navy-950 pt-1">
              {lang === 'hi' ? 'कार्यालय समय' : 'Visiting Hours'}
            </h2>
            <p className="text-sm text-fg">
              {lang === 'hi' ? 'सोमवार से शनिवार' : 'Monday – Saturday'}
            </p>
            <p className="text-sm font-mono text-fg-muted tabular-nums">
              08:30 AM – 03:00 PM
            </p>
          </div>

          <div className="sm:col-span-2 pm-card p-6 flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3 min-w-0">
              <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-surface-subtle text-navy-800">
                <Globe className="w-5 h-5" aria-hidden="true" />
              </span>
              <div className="min-w-0">
                <p className="text-xs font-medium text-fg-muted">
                  {lang === 'hi' ? 'विद्यालय का सीधा ऑनलाइन लिंक' : 'Direct School Web Address'}
                </p>
                <p className="font-mono text-sm font-semibold text-navy-950 truncate">
                  {schoolUrl(school.subdomain)}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => onNavigateSection('admissions')}
              className="pm-btn-primary text-xs px-4 py-2 cursor-pointer"
            >
              <span>{lang === 'hi' ? 'ऑनलाइन इन्क्वायरी भरें' : 'Submit Admission Inquiry'}</span>
              <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* Right 5 cols: Campus Visit & School Onboarding CTA */}
        <div className="lg:col-span-5 space-y-5">
          <div className="pm-card overflow-hidden">
            <div className="aspect-[16/9] bg-navy-900 overflow-hidden">
              <img
                src="/images/hero_school_campus.webp"
                alt={`${schoolName} main gate`}
                width={1376}
                height={768}
                loading="lazy"
                decoding="async"
                referrerPolicy="no-referrer"
                className="h-full w-full object-cover"
              />
            </div>
            <div className="p-6 space-y-3">
              <h2 className="font-display text-lg font-bold text-navy-950">
                {lang === 'hi' ? 'कैंपस विज़िट बुक करें' : 'Plan a Guided Campus Tour'}
              </h2>
              <p className="text-sm text-fg-muted leading-relaxed">
                {lang === 'hi'
                  ? 'ऑनलाइन प्रवेश इन्क्वायरी फॉर्म में अपनी पसंदीदा कक्षा और समय लिखें — हमारा काउंसलर उसी दिन आपसे संपर्क करेगा।'
                  : 'Submit an admission inquiry with your preferred class and questions — our admissions counselor will reach out the same day.'}
              </p>
              <div className="flex flex-wrap gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => onNavigateSection('admissions')}
                  className="pm-btn-amber text-xs px-4 py-2.5 cursor-pointer"
                >
                  {lang === 'hi' ? 'प्रवेश फॉर्म खोलें' : 'Open Admission Form'}
                </button>
                <a
                  href={`https://wa.me/${school.whatsappNumber}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="pm-btn-ghost text-xs px-4 py-2.5 cursor-pointer"
                >
                  <MessageCircle className="w-4 h-4 text-success-700" aria-hidden="true" />
                  <span>{lang === 'hi' ? 'व्हाट्सएप सहायता' : 'WhatsApp Help'}</span>
                </a>
              </div>
            </div>
          </div>

          <div className="pm-card p-6 bg-surface-subtle space-y-2.5">
            <p className="text-xs font-semibold text-navy-800">
              {lang === 'hi' ? 'विद्यालय संस्थापकों के लिए' : 'For School Administrators'}
            </p>
            <h3 className="font-display text-base font-bold text-navy-950">
              {lang === 'hi'
                ? 'क्या आप अपना स्कूल प्रज्ञा मित्र पर जोड़ना चाहते हैं?'
                : 'Want to bring your school onto Pragya Mitra?'}
            </h3>
            <p className="text-xs text-fg-muted leading-relaxed">
              {lang === 'hi'
                ? 'कुछ ही मिनटों में अपना स्वतंत्र सबडोमेन, वेबसाइट, प्रवेश फॉर्म और रोल-आधारित स्कूल डैशबोर्ड शुरू करें।'
                : 'Launch an isolated subdomain, public school website, admission desk, and role-based portal in minutes.'}
            </p>
            <button
              type="button"
              onClick={() => onNavigateSection('signup')}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-navy-900 hover:text-brand-700 pt-1 cursor-pointer"
            >
              <span>{lang === 'hi' ? 'नया विद्यालय पंजीकृत करें' : 'Register New School'}</span>
              <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
