'use client';

import React, { useMemo, useState } from 'react';
import { GraduationCap, MapPin, MessageCircle, Phone, Search } from 'lucide-react';
import type { PublicSchool } from '@pragya/shared';
import { LanguageMode } from '../lib/i18n';

interface SchoolsDirectoryProps {
  schools: PublicSchool[];
  lang: LanguageMode;
  onSelectSchool: (subdomain: string) => void;
}

/**
 * Har school ka apna rang: subdomain hash se deterministic gradient +
 * chip palette rotate hota hai, taaki har card pehchan me aaye.
 * Saare gradient ends gehre (700 shades) hain — safed icon/text AA-safe.
 */
const SCHOOL_GRADIENTS: Array<[string, string]> = [
  ['#4338ca', '#6d28d9'],
  ['#0f766e', '#115e59'],
  ['#be185d', '#9d174d'],
  ['#b45309', '#92400e'],
  ['#065f46', '#047857'],
  ['#9f1239', '#881337'],
  ['#1d4ed8', '#3730a3'],
  ['#86198f', '#a21caf'],
];
const CHIP_PALETTE = [
  'pm-badge-indigo',
  'pm-badge-violet',
  'pm-badge-teal',
  'pm-badge-coral',
  'pm-badge-pink',
  'pm-badge-amber',
  'pm-badge-sky',
  'pm-badge-green',
];
const CARD_ACCENTS = [
  'pm-kpi-violet',
  'pm-kpi-teal',
  'pm-kpi-pink',
  'pm-kpi-amber',
  'pm-kpi-green',
  'pm-kpi-coral',
];

function subdomainHash(subdomain: string): number {
  let hash = 0;
  for (let i = 0; i < subdomain.length; i += 1) {
    hash = (hash * 31 + subdomain.charCodeAt(i)) >>> 0;
  }
  return hash;
}

/**
 * JustDial-style schools directory: saare schools ki list cards me,
 * naam/sheher/kaksha se search aur filter. Card par seedha admission
 * form aur WhatsApp par baat karne ka button hota hai.
 * Koi nakli rating/photo nahi — jo data API par hai, wahi dikhta hai.
 */
export function SchoolsDirectory({ schools, lang, onSelectSchool }: SchoolsDirectoryProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [cityFilter, setCityFilter] = useState('ALL');
  const [classFilter, setClassFilter] = useState('ALL');

  const cities = useMemo(() => {
    // Value hamesha cityEn (stable key) hai — language switch par filter nahi tootta.
    const byCity = new Map<string, PublicSchool>();
    for (const school of schools) {
      if (!byCity.has(school.cityEn)) byCity.set(school.cityEn, school);
    }
    return [...byCity.entries()]
      .map(([value, school]) => ({
        value,
        label: lang === 'hi' ? school.cityHi : school.cityEn,
      }))
      .sort((a, b) => a.label.localeCompare(b.label));
  }, [schools, lang]);

  const allClasses = useMemo(
    () => Array.from(new Set(schools.flatMap((school) => school.classes))).sort(),
    [schools]
  );

  const filtered = useMemo(() => {
    const needle = searchQuery.trim().toLowerCase();
    return schools.filter((school) => {
      if (cityFilter !== 'ALL' && school.cityEn !== cityFilter) return false;
      if (classFilter !== 'ALL' && !school.classes.includes(classFilter)) return false;
      if (!needle) return true;
      const haystack = [
        school.displayNameHi,
        school.displayNameEn,
        school.cityHi,
        school.cityEn,
        school.subdomain,
        ...school.classes,
      ]
        .join(' ')
        .toLowerCase();
      return haystack.includes(needle);
    });
  }, [schools, searchQuery, cityFilter, classFilter]);

  return (
    <div className="space-y-6">
      <div className="pm-hero rounded-card shadow-header p-6 sm:p-8 text-white">
        <p className="text-caption font-bold uppercase tracking-[0.18em] text-brand-400">
          {lang === 'hi' ? 'स्कूल खोजें' : 'Find Schools'}
        </p>
        <h1 className="mt-2 font-display text-display font-bold leading-tight">
          {lang === 'hi' ? 'अपना स्कूल चुनें' : 'Choose Your School'}
        </h1>
        <p className="mt-2 text-sm text-navy-100/85 max-w-2xl leading-relaxed">
          {lang === 'hi'
            ? 'नीचे दिए स्कूलों में से अपने स्कूल को चुनें और एडमिशन इन्क्वायरी भरें।'
            : 'Pick your school below and submit your admission inquiry.'}
        </p>
      </div>

      {/* Search + filters */}
      <div className="pm-card p-5">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
          <div className="md:col-span-5">
            <label className="pm-label" htmlFor="directory-search">
              {lang === 'hi' ? 'खोजें (स्कूल का नाम, शहर)' : 'Search (school name, city)'}
            </label>
            <div className="relative">
              <Search aria-hidden="true" className="w-4 h-4 text-fg-muted absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                id="directory-search"
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={
                  lang === 'hi'
                    ? 'स्कूल का नाम या शहर लिखें...'
                    : 'Type school name or city...'
                }
                className="pm-input pl-11"
              />
            </div>
          </div>
          <div className="md:col-span-4">
            <label className="pm-label" htmlFor="directory-city">
              {lang === 'hi' ? 'शहर के अनुसार' : 'Filter by City'}
            </label>
            <select
              id="directory-city"
              value={cityFilter}
              onChange={(e) => setCityFilter(e.target.value)}
              className="pm-input"
            >
              <option value="ALL">
                {lang === 'hi' ? 'सभी शहर (All Cities)' : 'All Cities'}
              </option>
              {cities.map((city) => (
                <option key={city.value} value={city.value}>
                  {city.label}
                </option>
              ))}
            </select>
          </div>
          <div className="md:col-span-3">
            <label className="pm-label" htmlFor="directory-class">
              {lang === 'hi' ? 'कक्षा के अनुसार' : 'Filter by Class'}
            </label>
            <select
              id="directory-class"
              value={classFilter}
              onChange={(e) => setClassFilter(e.target.value)}
              className="pm-input"
            >
              <option value="ALL">
                {lang === 'hi' ? 'सभी कक्षाएं (All Classes)' : 'All Classes'}
              </option>
              {allClasses.map((cls) => (
                <option key={cls} value={cls}>
                  {cls}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {/* Results */}
      <div className="text-sm text-fg-muted" role="status">
        {filtered.length} / {schools.length}{' '}
        {lang === 'hi' ? 'स्कूल मिले' : 'schools found'}
      </div>

      {filtered.length === 0 ? (
        <div className="pm-card pm-empty">
          <span className="pm-empty-icon" aria-hidden="true">
            <GraduationCap className="w-6 h-6" aria-hidden="true" />
          </span>
          <p className="text-small font-medium text-fg-muted">
            {lang === 'hi'
              ? 'इस खोज से कोई स्कूल नहीं मिला।'
              : 'No school matches this search.'}
          </p>
          <p className="text-small text-fg-muted mt-1">
            {lang === 'hi'
              ? 'शहर या कक्षा का फ़िल्टर बदलकर फिर कोशिश करें।'
              : 'Try a different city or class filter.'}
          </p>
          <button
            type="button"
            onClick={() => {
              setSearchQuery('');
              setCityFilter('ALL');
              setClassFilter('ALL');
            }}
            className="pm-btn-primary px-4 mt-4 cursor-pointer"
          >
            <span>
              {lang === 'hi' ? 'फ़िल्टर रीसेट करें' : 'Reset filters'}
            </span>
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {filtered.map((school) => {
            const displayName = lang === 'hi' ? school.displayNameHi : school.displayNameEn;
            const city = lang === 'hi' ? school.cityHi : school.cityEn;
            const shownClasses = school.classes.slice(0, 4);
            const extraCount = school.classes.length - shownClasses.length;
            const hash = subdomainHash(school.subdomain);
            const [gradientFrom, gradientTo] = SCHOOL_GRADIENTS[hash % SCHOOL_GRADIENTS.length];
            return (
              <article
                key={school.subdomain}
                className={`pm-card pm-kpi-accent ${CARD_ACCENTS[hash % CARD_ACCENTS.length]} ${
                  school.features.admissionInquiry ? 'pm-card-featured' : 'pm-card-quiet'
                } pm-rise p-5 flex flex-col gap-4 hover:shadow-lift transition-shadow`}
                data-testid={`directory-card-${school.subdomain}`}
              >
                <div className="flex items-start gap-3.5">
                  <span
                    className="pm-avatar"
                    style={{ background: `linear-gradient(135deg, ${gradientFrom}, ${gradientTo})` }}
                  >
                    <GraduationCap className="w-7 h-7" aria-hidden="true" />
                  </span>
                  <div className="min-w-0">
                    <h2 className="font-display text-h2 font-bold text-navy-950 leading-snug">
                      {displayName}
                    </h2>
                    <p className="mt-1 inline-flex items-center gap-1 text-small text-fg-muted">
                      <MapPin className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                      {city}
                    </p>
                  </div>
                </div>

                {school.features.admissionInquiry && (
                  <span className="inline-flex w-fit items-center rounded-full bg-success-100 text-success-800 px-2.5 py-1 text-caption font-bold">
                    {lang === 'hi' ? 'एडमिशन चालू है' : 'Admissions Open'}
                  </span>
                )}

                <div>
                  <div className="text-caption font-semibold text-fg-muted">
                    {lang === 'hi' ? 'कक्षाएं उपलब्ध' : 'Classes Offered'} (
                    {school.classes.length})
                  </div>
                  <div className="mt-1.5 flex flex-wrap gap-1.5">
                    {shownClasses.map((cls, index) => (
                      <span
                        key={cls}
                        className={`pm-badge ${CHIP_PALETTE[(hash + index) % CHIP_PALETTE.length]}`}
                      >
                        {cls}
                      </span>
                    ))}
                    {extraCount > 0 && (
                      <span className="rounded-full bg-surface-muted border border-border px-2.5 py-1 text-caption font-medium text-fg-muted">
                        +{extraCount} {lang === 'hi' ? 'और' : 'more'}
                      </span>
                    )}
                  </div>
                </div>

                <p className="inline-flex items-center gap-1.5 text-small text-fg-muted">
                  <Phone className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span>
                    {lang === 'hi' ? 'व्हाट्सएप हेल्पलाइन: ' : 'WhatsApp Helpline: '}
                  </span>
                  <span className="font-mono tabular-nums font-semibold text-fg">
                    +{school.whatsappNumber}
                  </span>
                </p>

                <div className="mt-auto flex items-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => onSelectSchool(school.subdomain)}
                    className="pm-btn-amber flex-1 px-4 cursor-pointer"
                  >
                    <span>
                      {lang === 'hi' ? 'एडमिशन फॉर्म भरें' : 'Open Admission Form'}
                    </span>
                  </button>
                  <a
                    href={`https://wa.me/${school.whatsappNumber}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label={`${displayName}: ${
                      lang === 'hi' ? 'व्हाट्सएप पर संपर्क' : 'Contact on WhatsApp'
                    }`}
                    className="pm-btn-ghost min-h-11 px-3 cursor-pointer"
                  >
                    <MessageCircle className="w-4 h-4 text-success-700" aria-hidden="true" />
                    <span>{lang === 'hi' ? 'व्हाट्सएप' : 'WhatsApp'}</span>
                  </a>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
