import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { getTestSchools, toPublicSchool } from '@pragya/shared';

const mocks = vi.hoisted(() => ({
  listLessons: vi.fn(),
  listStaff: vi.fn(),
  createLesson: vi.fn(),
  updateLesson: vi.fn(),
  deleteLesson: vi.fn(),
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

import { TimetablePanel } from './timetable-panel';

const school = toPublicSchool(getTestSchools()[0]);
const TEACHER_ID = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';

function fakeLesson(overrides: Record<string, unknown> = {}) {
  const now = '2026-12-01T09:00:00.000Z';
  return {
    id: 'dddddddd-dddd-4ddd-8ddd-dddddddddddd',
    schoolSubdomain: school.subdomain,
    className: 'कक्षा 6 (Class 6)',
    subject: 'गणित (Maths)',
    teacherId: TEACHER_ID,
    day: 'MONDAY' as const,
    startTime: '09:00',
    endTime: '09:45',
    period: 1,
    room: 'कक्ष 12',
    notes: '',
    version: 0,
    createdAt: now,
    updatedAt: now,
    ...overrides,
  };
}

function renderPanel(authenticated = true) {
  return render(
    <TimetablePanel
      school={school}
      authenticatedSchoolSubdomain={authenticated ? school.subdomain : null}
      lang="hi"
      onLoginAdmin={vi.fn(async () => true)}
    />
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  mocks.listLessons.mockResolvedValue({
    lessons: [
      fakeLesson(),
      fakeLesson({
        id: 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee',
        subject: 'विज्ञान (Science)',
        day: 'WEDNESDAY' as const,
        startTime: '10:00',
        endTime: '10:45',
        teacherId: null,
      }),
    ],
    totalCount: 2,
    limit: 500,
    offset: 0,
    hasMore: false,
  });
  mocks.listStaff.mockResolvedValue({
    staff: [
      {
        id: TEACHER_ID,
        schoolSubdomain: school.subdomain,
        staffCode: 'STF-TEST-001',
        fullName: 'Sunita Sharma (सुनीता शर्मा)',
        designation: 'शिक्षक (Teacher)',
        staffType: 'TEACHING' as const,
        phone: '9876543210',
        email: null,
        qualification: null,
        subjectsTaught: [],
        classesAssigned: [],
        dateOfBirth: null,
        joinedAt: null,
        status: 'ACTIVE' as const,
        notes: '',
        version: 0,
        createdAt: '2026-12-01T09:00:00.000Z',
        updatedAt: '2026-12-01T09:00:00.000Z',
      },
    ],
    totalCount: 1,
    limit: 500,
    offset: 0,
    hasMore: false,
  });
  mocks.createLesson.mockResolvedValue(fakeLesson());
  mocks.updateLesson.mockResolvedValue(fakeLesson({ version: 1 }));
  mocks.deleteLesson.mockResolvedValue(undefined);
});

describe('TimetablePanel', () => {
  it('groups lessons by day with teacher names', async () => {
    renderPanel();

    expect(await screen.findByText('गणित (Maths)')).not.toBeNull();
    expect(screen.getByText('विज्ञान (Science)')).not.toBeNull();
    expect(screen.getByText(/Sunita Sharma/)).not.toBeNull();
    expect(screen.getByText(/09:00/)).not.toBeNull();
  });

  it('refetches with the day filter when changed', async () => {
    const user = userEvent.setup();
    renderPanel();
    await screen.findByText('गणित (Maths)');

    await user.selectOptions(screen.getByLabelText('दिन के अनुसार'), 'WEDNESDAY');

    expect(mocks.listLessons).toHaveBeenLastCalledWith(
      expect.objectContaining({ day: 'WEDNESDAY' })
    );
  });

  it('shows the login gate when unauthenticated', () => {
    renderPanel(false);
    expect(screen.getByLabelText(/Email/)).not.toBeNull();
    expect(mocks.listLessons).not.toHaveBeenCalled();
  });
});
