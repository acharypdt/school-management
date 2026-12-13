import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { getTestSchools, toPublicSchool } from '@pragya/shared';

const mocks = vi.hoisted(() => ({
  listStaff: vi.fn(),
  createStaff: vi.fn(),
  getStaff: vi.fn(),
  updateStaff: vi.fn(),
}));

vi.mock('../lib/api-client', () => ({
  ApiError: class ApiError extends Error {
    constructor(
      public readonly status: number,
      public readonly code: string,
      message: string
    ) {
      super(message);
      this.name = 'ApiError';
    }
  },
  ...mocks,
  forgotPassword: vi.fn(async () => undefined),
  login: vi.fn(async () => null),
  resetPassword: vi.fn(async () => undefined),
}));

import { StaffPanel } from './staff-panel';

const school = toPublicSchool(getTestSchools()[0]);

function fakeMember(overrides: Record<string, unknown> = {}) {
  const now = '2026-12-01T09:00:00.000Z';
  return {
    id: 'cccccccc-cccc-4ccc-8ccc-cccccccccccc',
    schoolSubdomain: school.subdomain,
    staffCode: 'STF-TEST-001',
    fullName: 'Sunita Sharma (सुनीता शर्मा)',
    designation: 'शिक्षक (Teacher)',
    staffType: 'TEACHING' as const,
    phone: '9876543210',
    email: null,
    qualification: 'M.Sc, B.Ed',
    subjectsTaught: ['गणित (Maths)'],
    classesAssigned: ['कक्षा 6 (Class 6)'],
    dateOfBirth: null,
    joinedAt: '2026-06-01',
    status: 'ACTIVE' as const,
    notes: '',
    version: 0,
    createdAt: now,
    updatedAt: now,
    ...overrides,
  };
}

function renderPanel(authenticated = true) {
  return render(
    <StaffPanel
      school={school}
      authenticatedSchoolSubdomain={authenticated ? school.subdomain : null}
      lang="hi"
      onLoginAdmin={vi.fn(async () => true)}
    />
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  mocks.listStaff.mockResolvedValue({
    staff: [fakeMember()],
    totalCount: 1,
    limit: 50,
    offset: 0,
    hasMore: false,
  });
  mocks.createStaff.mockResolvedValue(fakeMember({ staffCode: 'STF-TEST-999' }));
  mocks.getStaff.mockResolvedValue(fakeMember());
  mocks.updateStaff.mockResolvedValue(fakeMember({ version: 1 }));
});

describe('StaffPanel', () => {
  it('renders staff rows with codes and subjects', async () => {
    renderPanel();

    expect(await screen.findByText('STF-TEST-001')).not.toBeNull();
    expect(screen.getByText(/Sunita Sharma/)).not.toBeNull();
    expect(screen.getByText(/गणित \(Maths\)/)).not.toBeNull();
    expect(screen.getByText(/कुल स्टाफ: 1/)).not.toBeNull();
  });

  it('refetches with the type filter when changed', async () => {
    const user = userEvent.setup();
    renderPanel();
    await screen.findByText('STF-TEST-001');

    await user.selectOptions(
      screen.getByLabelText('प्रकार के अनुसार फ़िल्टर'),
      'NON_TEACHING'
    );

    expect(mocks.listStaff).toHaveBeenLastCalledWith(
      expect.objectContaining({ staffType: 'NON_TEACHING' })
    );
  });

  it('creates a staff member from the form', async () => {
    const user = userEvent.setup();
    renderPanel();
    await screen.findByText('STF-TEST-001');

    await user.click(screen.getByRole('button', { name: /नया स्टाफ जोड़ें/ }));
    await user.type(screen.getByLabelText(/नाम \(Full Name\)/), 'Ramesh Gupta');
    await user.type(screen.getByLabelText(/पद \(Designation\)/), 'लिपिक (Clerk)');
    await user.type(screen.getByLabelText(/फ़ोन \(Phone\)/), '9811111111');
    await user.click(screen.getByRole('button', { name: /^स्टाफ जोड़ें$/ }));

    expect(mocks.createStaff).toHaveBeenCalledWith(
      expect.objectContaining({
        fullName: 'Ramesh Gupta',
        designation: 'लिपिक (Clerk)',
        phone: '9811111111',
        staffType: 'TEACHING',
      })
    );
  });

  it('shows the login gate when unauthenticated', () => {
    renderPanel(false);
    expect(screen.getByLabelText(/Email/)).not.toBeNull();
    expect(mocks.listStaff).not.toHaveBeenCalled();
  });
});
