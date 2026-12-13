import { describe, expect, it } from 'vitest';
import {
  createLeadSchema,
  isValidPhone,
  isValidSubdomain,
  normalizeSubdomain,
  registerSchoolSchema,
  updateLeadSchema,
} from './index';

describe('tenant identifiers', () => {
  it('normalizes and validates subdomains', () => {
    expect(normalizeSubdomain(' Test-Alpha ')).toBe('test-alpha');
    expect(isValidSubdomain('test-alpha')).toBe(true);
    expect(isValidSubdomain('a')).toBe(false);
    expect(isValidSubdomain('bad_subdomain')).toBe(true);
    expect(normalizeSubdomain('bad_subdomain')).toBe('badsubdomain');
    expect(isValidSubdomain('!!!')).toBe(false);
  });

  it('blocks platform-reserved subdomains', () => {
    for (const reserved of ['api', 'www', 'admin', 'app', 'dashboard']) {
      expect(isValidSubdomain(reserved)).toBe(false);
    }
  });

  it('accepts 10-13 digit phone numbers', () => {
    expect(isValidPhone('9876543210')).toBe(true);
    expect(isValidPhone('+91 98765 43210')).toBe(true);
    expect(isValidPhone('12345')).toBe(false);
  });
});

describe('request schemas', () => {
  it('accepts a valid inquiry and trims text', () => {
    const parsed = createLeadSchema.parse({
      schoolSubdomain: 'testalpha',
      studentName: '  आरव शर्मा  ',
      parentName: ' राजेश शर्मा ',
      phone: '9876543210',
      className: 'कक्षा 6 (Class 6)',
      message: ' जानकारी चाहिए ',
      consent: true,
    });
    expect(parsed.studentName).toBe('आरव शर्मा');
    expect(parsed.parentName).toBe('राजेश शर्मा');
    expect(parsed.message).toBe('जानकारी चाहिए');
  });

  it('validates optimistic-locking versions on lead updates', () => {
    expect(
      updateLeadSchema.parse({ status: 'CONTACTED', expectedVersion: 3 })
    ).toMatchObject({ expectedVersion: 3 });
    // Version optional hai (purane clients ke liye)...
    expect(updateLeadSchema.parse({ notes: 'ok' })).not.toHaveProperty('expectedVersion');
    // ...lekin diya ho to non-negative integer hona chahiye.
    expect(() =>
      updateLeadSchema.parse({ status: 'CONTACTED', expectedVersion: -1 })
    ).toThrow();
    expect(() =>
      updateLeadSchema.parse({ status: 'CONTACTED', expectedVersion: 1.5 })
    ).toThrow();
    // Sirf expectedVersion bhejna kaafi nahi — koi asli field chahiye.
    expect(() => updateLeadSchema.parse({ expectedVersion: 1 })).toThrow();
  });

  it('rejects reserved or invalid school subdomains during onboarding', () => {
    const base = {
      displayNameHi: 'टेस्ट डेल्टा पब्लिक स्कूल',
      whatsappNumber: '919900000099',
      adminEmail: 'principal@testdelta.example.com',
      adminPassword: 'DeltaPass123',
      classes: ['कक्षा 1 (Class 1)'],
    };
    expect(() => registerSchoolSchema.parse({ ...base, subdomain: 'api' })).toThrow();
    expect(() => registerSchoolSchema.parse({ ...base, subdomain: 'testdelta' })).not.toThrow();
    // Weak password (no digit) and missing email are rejected.
    expect(() =>
      registerSchoolSchema.parse({ ...base, subdomain: 'testdelta', adminPassword: 'onlyletters' })
    ).toThrow();
    expect(() =>
      registerSchoolSchema.parse({ ...base, subdomain: 'testdelta', adminEmail: 'not-an-email' })
    ).toThrow();
  });
});
