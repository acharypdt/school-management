'use client';

import React from 'react';
import type { PublicSchool } from '@pragya/shared';
import type { LanguageMode } from '../../lib/i18n';
import type { PortalRole, PublicSection } from '../../lib/portal-roles';
import { schoolLabel } from '../../lib/app-config';
import { BrandLogo } from '../brand-logo';

interface SchoolFooterProps {
  school: PublicSchool;
  lang: LanguageMode;
  onNavigateSection: (section: PublicSection) => void;
  onOpenPortalRole: (role: PortalRole) => void;
  onToggleLang: () => void;
}

export function SchoolFooter({
  school,
  lang,
  onNavigateSection,
  onOpenPortalRole,
  onToggleLang,
}: SchoolFooterProps) {
  const schoolName = lang === 'hi' ? school.displayNameHi : school.displayNameEn;
  const schoolCity = lang === 'hi' ? school.cityHi : school.cityEn;

  return (
    <footer className="bg-navy-950 text-white/80 border-t border-white/10">
      <div className="mx-auto w-full max-w-shell px-4 py-12 sm:px-6">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-8 pb-10 border-b border-white/10">
          {/* Institutional Identity */}
          <div className="md:col-span-5 space-y-3">
            <div className="inline-flex items-center gap-3">
              <BrandLogo size={36} />
              <div>
                <p className="font-display text-lg font-bold text-white leading-tight">
                  {schoolName}
                </p>
                <p className="text-xs text-white/65">{schoolCity}</p>
              </div>
            </div>
            <p className="text-xs text-white/70 leading-relaxed max-w-sm">
              {lang === 'hi'
                ? 'प्रज्ञा मित्र स्कूल प्लेटफ़ॉर्म द्वारा संचालित — प्रत्येक विद्यालय के लिए स्वतंत्र पोर्टल, ऑनलाइन प्रवेश और पारदर्शी अभिभावक संवाद।'
                : 'Powered by Pragya Mitra School Platform — isolated campus portal for admissions, academics, and parent engagement.'}
            </p>
            <p className="font-mono text-xs text-brand-300">
              {schoolLabel(school.subdomain)}
            </p>
          </div>

          {/* Website Links */}
          <div className="md:col-span-3 space-y-2.5">
            <h3 className="text-xs font-semibold text-white">
              {lang === 'hi' ? 'विद्यालय वेबसाइट' : 'School Website'}
            </h3>
            <ul className="space-y-2 text-xs">
              {(
                [
                  ['home', lang === 'hi' ? 'होम' : 'Home'],
                  ['about', lang === 'hi' ? 'परिचय एवं मिशन' : 'About & Vision'],
                  ['academics', lang === 'hi' ? 'शिक्षा व समय-सारिणी' : 'Academics & Timetable'],
                  ['admissions', lang === 'hi' ? 'ऑनलाइन प्रवेश' : 'Admissions'],
                  ['contact', lang === 'hi' ? 'संपर्क कार्यालय' : 'Contact Office'],
                  ['schools', lang === 'hi' ? 'सभी विद्यालय' : 'All Schools Directory'],
                ] as Array<[PublicSection, string]>
              ).map(([id, label]) => (
                <li key={id}>
                  <button
                    type="button"
                    onClick={() => {
                      onNavigateSection(id);
                      window.scrollTo({ top: 0, behavior: 'smooth' });
                    }}
                    className="text-white/70 hover:text-white transition-colors cursor-pointer"
                  >
                    {label}
                  </button>
                </li>
              ))}
            </ul>
          </div>

          {/* Role Portals */}
          <div className="md:col-span-4 space-y-2.5">
            <h3 className="text-xs font-semibold text-white">
              {lang === 'hi' ? 'रोल-आधारित पोर्टल' : 'Role-Based Portals'}
            </h3>
            <ul className="space-y-2 text-xs">
              <li>
                <button
                  type="button"
                  onClick={() => onOpenPortalRole('principal')}
                  className="text-white/70 hover:text-white transition-colors cursor-pointer"
                >
                  {lang === 'hi' ? 'प्रधानाचार्य एवं एडमिन डैशबोर्ड' : 'Principal & Admin Dashboard'}
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onOpenPortalRole('teacher')}
                  className="text-white/70 hover:text-white transition-colors cursor-pointer"
                >
                  {lang === 'hi' ? 'शिक्षक एवं अकादमिक कार्यक्षेत्र' : 'Teacher & Faculty Workspace'}
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onOpenPortalRole('parent')}
                  className="text-white/70 hover:text-white transition-colors cursor-pointer"
                >
                  {lang === 'hi' ? 'अभिभावक एवं छात्र पोर्टल' : 'Parent & Student Portal'}
                </button>
              </li>
              <li className="pt-2">
                <button
                  type="button"
                  onClick={() => onNavigateSection('signup')}
                  className="text-brand-300 hover:text-brand-200 font-medium transition-colors cursor-pointer"
                >
                  {lang === 'hi' ? 'नया विद्यालय पंजीकृत करें →' : 'Register Your School →'}
                </button>
              </li>
            </ul>
          </div>
        </div>

        <div className="pt-6 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-white/60">
          <p>
            © {new Date().getFullYear()} {schoolName} ·{' '}
            {lang === 'hi' ? 'प्रज्ञा मित्र स्कूल प्लेटफ़ॉर्म' : 'Pragya Mitra'}
          </p>
          <div className="flex items-center gap-4">
            <span className="font-mono tabular-nums">+{school.whatsappNumber}</span>
            <button
              type="button"
              onClick={onToggleLang}
              className="text-white/80 hover:text-white underline underline-offset-4 cursor-pointer"
            >
              {lang === 'hi' ? 'English' : 'हिंदी'}
            </button>
          </div>
        </div>
      </div>
    </footer>
  );
}
