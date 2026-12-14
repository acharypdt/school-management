'use client';

import React, { useState } from 'react';
import { Menu, X } from 'lucide-react';
import type { PublicSchool } from '@pragya/shared';
import type { LanguageMode } from '../../lib/i18n';
import type { PublicSection } from '../../lib/portal-roles';
import { BrandLogo } from '../brand-logo';

interface SchoolNavbarProps {
  school: PublicSchool;
  schools: PublicSchool[];
  activeSection: PublicSection;
  lang: LanguageMode;
  isAuthenticated: boolean;
  onNavigateSection: (section: PublicSection) => void;
  onOpenPortal: () => void;
  onToggleLang: () => void;
  onSwitchSchool: (subdomain: string) => void;
}

export function SchoolNavbar({
  school,
  schools,
  activeSection,
  lang,
  isAuthenticated,
  onNavigateSection,
  onOpenPortal,
  onToggleLang,
  onSwitchSchool,
}: SchoolNavbarProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const schoolName = lang === 'hi' ? school.displayNameHi : school.displayNameEn;

  const navItems: Array<{ id: PublicSection; label: string }> = [
    { id: 'home', label: lang === 'hi' ? 'होम' : 'Home' },
    { id: 'about', label: lang === 'hi' ? 'परिचय' : 'About' },
    { id: 'academics', label: lang === 'hi' ? 'शिक्षा' : 'Academics' },
    { id: 'admissions', label: lang === 'hi' ? 'प्रवेश' : 'Admissions' },
    { id: 'contact', label: lang === 'hi' ? 'संपर्क' : 'Contact' },
  ];

  const handleNavClick = (id: PublicSection) => {
    onNavigateSection(id);
    setMobileMenuOpen(false);
    if (typeof window !== 'undefined') {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  return (
    <header className="pm-glass-bar">
      <div className="mx-auto flex h-16 w-full max-w-shell items-center justify-between gap-8 px-4 sm:px-6">
        {/* Zone 1: Single-line Brand Wordmark */}
        <a
          href="#home"
          onClick={(e) => {
            e.preventDefault();
            handleNavClick('home');
          }}
          className="inline-flex min-h-11 items-center gap-2.5 whitespace-nowrap shrink-0 group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus rounded-md"
        >
          <BrandLogo size={34} />
          <span className="font-display text-lg font-bold tracking-tight text-navy-950 max-w-[200px] sm:max-w-[260px] truncate">
            {schoolName}
          </span>
        </a>

        {/* Zone 2: 5 clean single-line text links */}
        <nav
          aria-label={lang === 'hi' ? 'मुख्य नेविगेशन' : 'Primary Navigation'}
          className="hidden lg:flex items-center gap-7"
        >
          {navItems.map((item) => {
            const isActive = activeSection === item.id;
            return (
              <button
                key={item.id}
                type="button"
                aria-current={isActive ? 'page' : undefined}
                onClick={() => handleNavClick(item.id)}
                className={`relative py-2 text-sm font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  isActive
                    ? 'text-navy-950 font-semibold'
                    : 'text-fg-muted hover:text-navy-950'
                }`}
              >
                {item.label}
                {isActive && (
                  <span
                    aria-hidden="true"
                    className="absolute inset-x-0 bottom-0 h-0.5 bg-brand-500"
                  />
                )}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: 1 Primary CTA + mobile drawer button */}
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => {
              setMobileMenuOpen(false);
              onOpenPortal();
            }}
            className="pm-btn-primary px-4 py-2 text-xs sm:text-sm cursor-pointer"
          >
            {isAuthenticated
              ? lang === 'hi'
                ? 'डैशबोर्ड खोलें'
                : 'Open Dashboard'
              : lang === 'hi'
              ? 'पोर्टल लॉगिन'
              : 'Portal Login'}
          </button>

          <button
            type="button"
            aria-label={
              mobileMenuOpen
                ? lang === 'hi'
                  ? 'मेनू बंद करें'
                  : 'Close menu'
                : lang === 'hi'
                ? 'मेनू खोलें'
                : 'Open menu'
            }
            aria-expanded={mobileMenuOpen}
            onClick={() => setMobileMenuOpen((prev) => !prev)}
            className="inline-flex lg:hidden h-11 w-11 items-center justify-center rounded-control border border-border bg-white text-navy-900 hover:bg-surface-subtle cursor-pointer"
          >
            {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {/* Mobile Navigation Drawer */}
      {mobileMenuOpen && (
        <div className="lg:hidden border-t border-border bg-white px-4 py-4 shadow-lift">
          <nav
            aria-label={lang === 'hi' ? 'मोबाइल नेविगेशन' : 'Mobile Navigation'}
            className="flex flex-col gap-1"
          >
            {navItems.map((item) => {
              const isActive = activeSection === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  aria-current={isActive ? 'page' : undefined}
                  onClick={() => handleNavClick(item.id)}
                  className={`flex min-h-11 items-center justify-between rounded-control px-3 text-left text-sm transition-colors cursor-pointer ${
                    isActive
                      ? 'bg-navy-50 font-semibold text-navy-950'
                      : 'font-medium text-fg-muted hover:bg-surface-subtle hover:text-fg'
                  }`}
                >
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>

          <div className="mt-4 pt-4 border-t border-border flex flex-wrap items-center justify-between gap-3">
            <button
              type="button"
              onClick={() => {
                onToggleLang();
                setMobileMenuOpen(false);
              }}
              className="pm-btn-ghost text-xs px-3 py-2 cursor-pointer"
            >
              {lang === 'hi' ? 'Switch to English' : 'हिंदी में देखें'}
            </button>

            {schools.length > 1 && (
              <select
                aria-label={lang === 'hi' ? 'विद्यालय चुनें' : 'Select school'}
                value={school.subdomain}
                onChange={(e) => {
                  onSwitchSchool(e.target.value);
                  setMobileMenuOpen(false);
                }}
                className="pm-input max-w-[200px] min-h-10 py-1.5 text-xs"
              >
                {schools.map((item) => (
                  <option key={item.subdomain} value={item.subdomain}>
                    {lang === 'hi' ? item.displayNameHi : item.displayNameEn}
                  </option>
                ))}
              </select>
            )}
          </div>
        </div>
      )}
    </header>
  );
}
