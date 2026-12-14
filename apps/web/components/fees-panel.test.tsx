import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { getTestSchools, toPublicSchool } from '@pragya/shared';

const mocks = vi.hoisted(() => ({
  listFeeStructures: vi.fn(),
  createFeeStructure: vi.fn(),
  updateFeeStructure: vi.fn(),
  listStudents: vi.fn(),
  listStudentFeePayments: vi.fn(),
  createFeePayment: vi.fn(),
  getFeeDues: vi.fn(),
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

import { FeesPanel } from './fees-panel';

const school = toPublicSchool(getTestSchools()[0]);
const className = school.classes[0];

function fakeStructure(overrides: Record<string, unknown> = {}) {
  const now = '2026-12-01T09:00:00.000Z';
  return {
    id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
    schoolSubdomain: school.subdomain,
    title: 'मासिक शुल्क',
    className,
    amountPaise: 100000,
    frequency: 'MONTHLY' as const,
    academicYear: '2026-27',
    dueDate: null,
    active: true,
    notes: '',
    version: 0,
    createdAt: now,
    updatedAt: now,
    ...overrides,
  };
}

function fakeStudent(overrides: Record<string, unknown> = {}) {
  const now = '2026-12-01T09:00:00.000Z';
  return {
    id: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
    schoolSubdomain: school.subdomain,
    admissionNo: 'ADM-001',
    leadId: null,
    referenceNumber: null,
    studentName: 'Aarav Sharma',
    parentName: 'Rajesh Sharma',
    phone: '9876543210',
    className,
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
    ...overrides,
  };
}

function renderPanel(authenticated = true) {
  return render(
    <FeesPanel
      school={school}
      authenticatedSchoolSubdomain={authenticated ? school.subdomain : null}
      lang="hi"
      onLoginAdmin={vi.fn(async () => true)}
    />
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  mocks.listFeeStructures.mockResolvedValue({
    structures: [fakeStructure()],
    totalCount: 1,
    limit: 100,
    offset: 0,
    hasMore: false,
  });
  mocks.createFeeStructure.mockResolvedValue(fakeStructure({ title: 'नया शुल्क' }));
  mocks.updateFeeStructure.mockResolvedValue(fakeStructure({ version: 1 }));
  mocks.listStudents.mockResolvedValue({
    students: [fakeStudent()],
    totalCount: 1,
    limit: 500,
    offset: 0,
    hasMore: false,
  });
  mocks.listStudentFeePayments.mockResolvedValue({
    payments: [
      {
        id: 'cccccccc-cccc-4ccc-8ccc-cccccccccccc',
        schoolSubdomain: school.subdomain,
        studentId: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
        structureId: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
        amountPaise: 100000,
        kind: 'PAYMENT',
        mode: 'UPI',
        paidAt: '2026-06-15',
        receiptNo: 'RCP-0001',
        recordedBy: `admin:${school.subdomain}`,
        notes: '',
        createdAt: '2026-06-15T09:00:00.000Z',
      },
    ],
    totalCollectedPaise: 100000,
  });
  mocks.createFeePayment.mockResolvedValue({
    id: 'dddddddd-dddd-4ddd-8ddd-dddddddddddd',
    receiptNo: 'RCP-0002',
  });
  mocks.getFeeDues.mockResolvedValue({
    academicYear: '2026-27',
    asOf: '2026-08-31',
    rows: [
      {
        studentId: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
        studentName: 'Aarav Sharma',
        admissionNo: 'ADM-001',
        className,
        expectedPaise: 500000,
        collectedPaise: 100000,
        balancePaise: 400000,
      },
    ],
    totals: {
      expectedPaise: 500000,
      collectedPaise: 100000,
      balancePaise: 400000,
      studentCount: 1,
    },
  });
});

describe('FeesPanel', () => {
  it('renders fee structures with rupee amounts and the dues summary', async () => {
    renderPanel();

    expect(await screen.findByText('मासिक शुल्क')).not.toBeNull();
    expect(screen.getAllByText('₹1,000').length).toBeGreaterThan(0);
    expect(await screen.findByText(/कुल बकाया:/)).not.toBeNull();
    expect(screen.getByText('Aarav Sharma')).not.toBeNull();
    expect(screen.getAllByText('₹5,000').length).toBeGreaterThan(0);
  });

  it('creates a fee structure converting rupees to paise', async () => {
    const user = userEvent.setup();
    renderPanel();
    await screen.findByText('मासिक शुल्क');

    await user.click(screen.getByRole('button', { name: /नया शुल्क बनाएं/ }));
    await user.type(screen.getByLabelText(/नाम \(Title\)/), 'यातायात शुल्क');
    await user.type(screen.getByLabelText(/राशि \(₹ में\)/), '800');
    await user.click(screen.getByRole('button', { name: /शुल्क बनाएं/ }));

    expect(mocks.createFeeStructure).toHaveBeenCalledWith(
      expect.objectContaining({
        title: 'यातायात शुल्क',
        amountPaise: 80000,
        frequency: 'MONTHLY',
      })
    );
  });

  it('shows a student ledger and records a new payment', async () => {
    const user = userEvent.setup();
    renderPanel();
    await screen.findByText('मासिक शुल्क');

    await user.selectOptions(
      screen.getByLabelText(/छात्र चुनें \(Student\)/),
      'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'
    );
    expect(await screen.findByText('RCP-0001')).not.toBeNull();

    await user.type(screen.getByLabelText(/राशि \(₹ में\)/), '1000');
    await user.click(screen.getByRole('button', { name: /भुगतान दर्ज करें/ }));

    expect(mocks.createFeePayment).toHaveBeenCalledWith(
      'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
      expect.objectContaining({ amountPaise: 100000, kind: 'PAYMENT', mode: 'CASH' })
    );
  });

  it('shows the login gate when unauthenticated', () => {
    renderPanel(false);
    expect(screen.getByLabelText(/Email/)).not.toBeNull();
    expect(mocks.listFeeStructures).not.toHaveBeenCalled();
  });
});
