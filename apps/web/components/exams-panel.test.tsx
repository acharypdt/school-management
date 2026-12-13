import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { getTestSchools, toPublicSchool } from '@pragya/shared';

const mocks = vi.hoisted(() => ({
  listExams: vi.fn(),
  createExam: vi.fn(),
  updateExam: vi.fn(),
  deleteExam: vi.fn(),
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

import { ExamsPanel } from './exams-panel';

const school = toPublicSchool(getTestSchools()[0]);

function fakeExam(overrides: Record<string, unknown> = {}) {
  const now = '2026-12-01T09:00:00.000Z';
  return {
    id: 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee',
    schoolSubdomain: school.subdomain,
    title: 'Half Yearly Exam',
    examType: 'EXAM' as const,
    className: 'कक्षा 6 (Class 6)',
    term: 'Term 1',
    examDate: '2026-12-20',
    maxMarks: 100,
    notes: '',
    version: 0,
    createdAt: now,
    updatedAt: now,
    ...overrides,
  };
}

function renderPanel(authenticated = true) {
  return render(
    <ExamsPanel
      school={school}
      authenticatedSchoolSubdomain={authenticated ? school.subdomain : null}
      lang="hi"
      onLoginAdmin={vi.fn(async () => true)}
    />
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  mocks.listExams.mockResolvedValue({
    exams: [
      fakeExam(),
      fakeExam({
        id: 'ffffffff-ffff-4fff-8fff-ffffffffffff',
        title: 'Maths Homework',
        examType: 'ASSIGNMENT',
        className: null,
      }),
    ],
    totalCount: 2,
    limit: 50,
    offset: 0,
    hasMore: false,
  });
  mocks.createExam.mockResolvedValue(fakeExam({ title: 'नई परीक्षा' }));
  mocks.updateExam.mockResolvedValue(fakeExam({ version: 1 }));
  mocks.deleteExam.mockResolvedValue(undefined);
});

describe('ExamsPanel', () => {
  it('renders exam rows with type badges', async () => {
    renderPanel();

    expect(await screen.findByText('Half Yearly Exam')).not.toBeNull();
    expect(screen.getByText('Maths Homework')).not.toBeNull();
    expect(screen.getByText(/कुल परीक्षाएं: 2/)).not.toBeNull();
  });

  it('creates an exam from the form', async () => {
    const user = userEvent.setup();
    renderPanel();
    await screen.findByText('Half Yearly Exam');

    await user.click(screen.getByRole('button', { name: /नई परीक्षा बनाएं/ }));
    await user.type(screen.getByLabelText(/शीर्षक \(Title\)/), 'Unit Test 1');
    await user.click(screen.getByRole('button', { name: /परीक्षा बनाएं/ }));

    expect(mocks.createExam).toHaveBeenCalledWith(
      expect.objectContaining({ title: 'Unit Test 1', examType: 'EXAM', maxMarks: 100 })
    );
  });

  it('shows the login gate when unauthenticated', () => {
    renderPanel(false);
    expect(screen.getByLabelText(/Email/)).not.toBeNull();
    expect(mocks.listExams).not.toHaveBeenCalled();
  });
});
