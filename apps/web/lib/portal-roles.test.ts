import { describe, expect, it } from 'vitest';
import {
  groupSchoolClasses,
  isModuleAllowedForRole,
  resolveModuleForRole,
} from './portal-roles';

describe('portal-roles', () => {
  it('allows full management modules for principal while restricting finance/settings for teacher', () => {
    expect(isModuleAllowedForRole('principal', 'fees')).toBe(true);
    expect(isModuleAllowedForRole('principal', 'school_settings')).toBe(true);
    expect(isModuleAllowedForRole('principal', 'admin_leads')).toBe(true);

    expect(isModuleAllowedForRole('teacher', 'attendance')).toBe(true);
    expect(isModuleAllowedForRole('teacher', 'timetable')).toBe(true);
    expect(isModuleAllowedForRole('teacher', 'exams')).toBe(true);
    expect(isModuleAllowedForRole('teacher', 'fees')).toBe(false);
    expect(isModuleAllowedForRole('teacher', 'school_settings')).toBe(false);
  });

  it('falls back to overview when a requested module is restricted for a role', () => {
    expect(resolveModuleForRole('teacher', 'fees')).toBe('overview');
    expect(resolveModuleForRole('teacher', 'attendance')).toBe('attendance');
    expect(resolveModuleForRole('principal', 'fees')).toBe('fees');
  });

  it('organizes school classes into NEP 2020 academic stages', () => {
    const groups = groupSchoolClasses([
      'नर्सरी (Nursery)',
      'केजी (KG)',
      'कक्षा 1 (Class 1)',
      'कक्षा 4 (Class 4)',
      'कक्षा 6 (Class 6)',
      'कक्षा 9 (Class 9)',
      'कक्षा 11 - विज्ञान (Class 11 Science)',
    ]);
    expect(groups).toHaveLength(4);
    expect(groups[0].stageKey).toBe('foundational');
    expect(groups[0].classes).toHaveLength(3);
    expect(groups[1].stageKey).toBe('preparatory');
    expect(groups[1].classes).toHaveLength(1);
    expect(groups[2].stageKey).toBe('middle');
    expect(groups[2].classes).toHaveLength(1);
    expect(groups[3].stageKey).toBe('secondary');
    expect(groups[3].classes).toHaveLength(2);
  });
});
