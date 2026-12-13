import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { getTestSchools, toPublicSchool } from '@pragya/shared';

const mocks = vi.hoisted(() => ({
  listParents: vi.fn(),
  createParent: vi.fn(),
  getParent: vi.fn(),
  updateParent: vi.fn(),
  deleteParent: vi.fn(),
  listStudents: vi.fn(),
  listParentStudents: vi.fn(),
  linkStudentParent: vi.fn(),
  unlinkStudentParent: vi.fn(),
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

import { ParentsPanel } from './parents-panel';

const school = toPublicSchool(getTestSchools()[0]);
const PARENT_ID = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';

function fakeParent(overrides: Record<string, unknown> = {}) {
  const now = '2026-12-01T09:00:00.000Z';
  return {
    id: PARENT_ID,
    schoolSubdomain: school.subdomain,
    fullName: 'Rajesh Sharma (राजेश शर्मा)',
    relation: 'पिता',
    phone: '9876543210',
    email: null,
    address: '',
    notes: '',
    version: 0,
    createdAt: now,
    updatedAt: now,
    ...overrides,
  };
}

function fakeStudent() {
  const now = '2026-12-01T09:00:00.000Z';
  return {
    id: '11111111-1111-4111-8111-111111111111',
    schoolSubdomain: school.subdomain,
    admissionNo: 'ADM-TEST-001',
    leadId: null,
    referenceNumber: null,
    studentName: 'Aarav Sharma (आरव शर्मा)',
    parentName: 'Rajesh Sharma',
    phone: '9876543210',
    className: 'कक्षा 6 (Class 6)',
    status: 'ACTIVE' as const,
    dateOfBirth: null,
    gender: null,
    address: '',
    bloodGroup: null,
    notes: '',
    version: 0,
    enrolledAt: now,
    createdAt: now,
    updatedAt: now,
  };
}

function renderPanel(authenticated = true) {
  return render(
    <ParentsPanel
      school={school}
      authenticatedSchoolSubdomain={authenticated ? school.subdomain : null}
      lang="hi"
      onLoginAdmin={vi.fn(async () => true)}
    />
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  mocks.listParents.mockResolvedValue({
    parents: [fakeParent()],
    totalCount: 1,
    limit: 50,
    offset: 0,
    hasMore: false,
  });
  mocks.listStudents.mockResolvedValue({
    students: [fakeStudent()],
    totalCount: 1,
    limit: 500,
    offset: 0,
    hasMore: false,
  });
  mocks.listParentStudents.mockResolvedValue([]);
  mocks.createParent.mockResolvedValue(fakeParent());
  mocks.getParent.mockResolvedValue(fakeParent());
  mocks.updateParent.mockResolvedValue(fakeParent({ version: 1 }));
  mocks.deleteParent.mockResolvedValue(undefined);
  mocks.linkStudentParent.mockResolvedValue(fakeParent());
  mocks.unlinkStudentParent.mockResolvedValue(undefined);
});

describe('ParentsPanel', () => {
  it('renders parent rows with phone', async () => {
    renderPanel();

    expect(await screen.findByText(/Rajesh Sharma/)).not.toBeNull();
    expect(screen.getByText('9876543210')).not.toBeNull();
    expect(screen.getByText(/कुल अभिभावक: 1/)).not.toBeNull();
  });

  it('opens children linking for a parent', async () => {
    const user = userEvent.setup();
    renderPanel();
    await screen.findByText(/Rajesh Sharma/);

    await user.click(screen.getByRole('button', { name: /बच्चे जोड़ें/ }));

    expect(await screen.findByText(/जुड़े हुए बच्चे \(0\)/)).not.toBeNull();
    expect(mocks.listParentStudents).toHaveBeenCalledWith(PARENT_ID);
    // Unlinked student link-select me dikhta hai.
    expect(screen.getByRole('option', { name: /Aarav Sharma/ })).not.toBeNull();
  });

  it('shows the login gate when unauthenticated', () => {
    renderPanel(false);
    expect(screen.getByLabelText(/Email/)).not.toBeNull();
    expect(mocks.listParents).not.toHaveBeenCalled();
  });
});
