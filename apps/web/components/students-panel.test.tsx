import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {
  getTestSchools,
  toPublicSchool,
  type SchoolStudent,
} from '@pragya/shared';

const mocks = vi.hoisted(() => ({
  listStudents: vi.fn(),
  createStudent: vi.fn(),
  getStudent: vi.fn(),
  updateStudent: vi.fn(),
  listStudentResults: vi.fn(),
  createStudentResult: vi.fn(),
  updateStudentResult: vi.fn(),
  deleteStudentResult: vi.fn(),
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
  // AdminAuthGate imports (gate render nahi hota is suite me, par module load hona chahiye)
  forgotPassword: vi.fn(async () => undefined),
  login: vi.fn(async () => null),
  resetPassword: vi.fn(async () => undefined),
}));

import { StudentsPanel } from './students-panel';

const school = toPublicSchool(getTestSchools()[0]);

function makeStudent(overrides: Partial<SchoolStudent> = {}): SchoolStudent {
  const now = '2026-12-13T09:00:00.000Z';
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
    status: 'ACTIVE',
    dateOfBirth: '2015-05-20',
    gender: 'MALE',
    address: '',
    bloodGroup: 'O+',
    notes: '',
    version: 0,
    enrolledAt: now,
    createdAt: now,
    updatedAt: now,
    ...overrides,
  };
}

function renderPanel() {
  return render(
    <StudentsPanel
      school={school}
      authenticatedSchoolSubdomain={school.subdomain}
      lang="hi"
      onLoginAdmin={vi.fn(async () => true)}
    />
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  mocks.listStudents.mockResolvedValue({
    students: [
      makeStudent(),
      makeStudent({
        id: '22222222-2222-4222-8222-222222222222',
        admissionNo: 'ADM-TEST-002',
        studentName: 'Vihaan Verma (विहान वर्मा)',
        className: 'नर्सरी (Nursery)',
        status: 'INACTIVE',
      }),
    ],
    totalCount: 2,
    limit: 50,
    offset: 0,
    hasMore: false,
  });
  mocks.listStudentResults.mockResolvedValue({
    results: [
      {
        id: 'r1',
        schoolSubdomain: school.subdomain,
        studentId: '11111111-1111-4111-8111-111111111111',
        subject: 'गणित (Maths)',
        examName: 'Half Yearly',
        term: 'Term 1',
        marksObtained: 85,
        maxMarks: 100,
        percentage: 85,
        grade: 'A2',
        notes: '',
        recordedAt: '2026-12-13T09:00:00.000Z',
        createdAt: '2026-12-13T09:00:00.000Z',
        updatedAt: '2026-12-13T09:00:00.000Z',
      },
    ],
    summary: { totalObtained: 85, totalMax: 100, percentage: 85, grade: 'A2' },
  });
});

describe('StudentsPanel', () => {
  it('renders the student list with admission numbers and statuses', async () => {
    renderPanel();

    expect(await screen.findByText('ADM-TEST-001')).not.toBeNull();
    expect(screen.getByText('ADM-TEST-002')).not.toBeNull();
    expect(screen.getByText(/कुल छात्र: 2/)).not.toBeNull();
    expect(mocks.listStudents).toHaveBeenCalledWith(
      expect.objectContaining({ limit: 50, offset: 0 })
    );
  });

  it('opens detail and loads results with summary when a student is selected', async () => {
    const user = userEvent.setup();
    renderPanel();

    const [detailButton] = await screen.findAllByRole('button', { name: /विवरण व परिणाम/ });
    await user.click(detailButton);

    // Detail form me student ka naam (heading + input dono par hota hai)
    expect((await screen.findAllByText(/Aarav Sharma/)).length).toBeGreaterThan(0);
    // Results section: mocked result row + summary chips
    expect(await screen.findByText('गणित (Maths)')).not.toBeNull();
    expect(screen.getByText(/प्रतिशत: 85%/)).not.toBeNull();
    expect(mocks.listStudentResults).toHaveBeenCalledWith(
      '11111111-1111-4111-8111-111111111111'
    );
  });

  it('refetches with the class filter when changed', async () => {
    const user = userEvent.setup();
    renderPanel();
    await screen.findByText('ADM-TEST-001');

    await user.selectOptions(
      screen.getByLabelText('कक्षा के अनुसार फ़िल्टर'),
      'नर्सरी (Nursery)'
    );

    expect(mocks.listStudents).toHaveBeenLastCalledWith(
      expect.objectContaining({ className: 'नर्सरी (Nursery)' })
    );
  });

  it('shows the login gate for a different school session', () => {
    render(
      <StudentsPanel
        school={school}
        authenticatedSchoolSubdomain={null}
        lang="hi"
        onLoginAdmin={vi.fn(async () => true)}
      />
    );

    expect(screen.getByLabelText(/Email/)).not.toBeNull();
    expect(mocks.listStudents).not.toHaveBeenCalled();
  });
});
