import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { getTestSchools, toPublicSchool } from '@pragya/shared';

const mocks = vi.hoisted(() => ({
  getAttendanceRegister: vi.fn(),
  bulkAttendance: vi.fn(),
  getStudentAttendance: vi.fn(),
  deleteAttendance: vi.fn(),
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

import { AttendancePanel } from './attendance-panel';

const school = toPublicSchool(getTestSchools()[0]);

function fakeStudent(id: string, name: string) {
  return {
    id,
    schoolSubdomain: school.subdomain,
    admissionNo: `ADM-${id.slice(0, 4).toUpperCase()}`,
    leadId: null,
    referenceNumber: null,
    studentName: name,
    parentName: 'Parent',
    phone: '9876543210',
    className: school.classes[0],
    status: 'ACTIVE' as const,
    dateOfBirth: null,
    gender: null,
    address: '',
    bloodGroup: null,
    notes: '',
    version: 0,
    enrolledAt: '2026-12-01T09:00:00.000Z',
    createdAt: '2026-12-01T09:00:00.000Z',
    updatedAt: '2026-12-01T09:00:00.000Z',
  };
}

function renderPanel(authenticated = true) {
  return render(
    <AttendancePanel
      school={school}
      authenticatedSchoolSubdomain={authenticated ? school.subdomain : null}
      lang="hi"
      onLoginAdmin={vi.fn(async () => true)}
    />
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  const s1 = fakeStudent('11111111-1111-4111-8111-111111111111', 'Aarav Sharma');
  const s2 = fakeStudent('22222222-2222-4222-8222-222222222222', 'Vihaan Verma');
  mocks.getAttendanceRegister.mockResolvedValue({
    date: '2026-12-13',
    className: null,
    totalStudents: 2,
    markedCount: 1,
    entries: [
      {
        student: s1,
        record: { id: 'a1', date: '2026-12-13', status: 'PRESENT' },
        status: 'PRESENT',
      },
      { student: s2, record: null, status: null },
    ],
  });
  mocks.bulkAttendance.mockResolvedValue({ records: [], created: 1, updated: 1 });
  mocks.getStudentAttendance.mockResolvedValue({
    records: [],
    summary: {
      present: 0,
      absent: 0,
      late: 0,
      halfDay: 0,
      total: 0,
      attendancePercentage: 0,
    },
  });
  mocks.deleteAttendance.mockResolvedValue(undefined);
});

describe('AttendancePanel', () => {
  it('renders the register with recorded and unmarked students', async () => {
    renderPanel();

    expect(await screen.findByText('Aarav Sharma')).not.toBeNull();
    expect(screen.getByText('Vihaan Verma')).not.toBeNull();
    expect(screen.getByText(/दर्ज · उपस्थित/)).not.toBeNull();
    expect(screen.getByText('अभी दर्ज नहीं')).not.toBeNull();
  });

  it('saves the whole register with chosen statuses via bulk', async () => {
    const user = userEvent.setup();
    renderPanel();

    await screen.findByText('Aarav Sharma');
    await user.selectOptions(
      screen.getByLabelText('Vihaan Verma की उपस्थिति'),
      'ABSENT'
    );
    await user.click(screen.getByRole('button', { name: /रजिस्टर सेव करें/ }));

    expect(mocks.bulkAttendance).toHaveBeenCalledWith({
      date: expect.any(String),
      entries: expect.arrayContaining([
        expect.objectContaining({
          studentId: '22222222-2222-4222-8222-222222222222',
          status: 'ABSENT',
        }),
      ]),
    });
    expect(await screen.findByRole('status')).not.toBeNull();
  });

  it('shows the login gate when unauthenticated', () => {
    renderPanel(false);
    expect(screen.getByLabelText(/Email/)).not.toBeNull();
    expect(mocks.getAttendanceRegister).not.toHaveBeenCalled();
  });
});
