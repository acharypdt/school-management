import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { getTestSchools, toPublicSchool } from '@pragya/shared';

const mocks = vi.hoisted(() => ({
  listAnnouncements: vi.fn(),
  createAnnouncement: vi.fn(),
  updateAnnouncement: vi.fn(),
  deleteAnnouncement: vi.fn(),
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

import { AnnouncementsPanel } from './announcements-panel';

const school = toPublicSchool(getTestSchools()[0]);

function fakeAnnouncement(overrides: Record<string, unknown> = {}) {
  const now = '2026-12-10T09:00:00.000Z';
  return {
    id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
    schoolSubdomain: school.subdomain,
    title: 'छुट्टी की सूचना',
    body: 'कल स्कूल बंद रहेगा।',
    audience: 'ALL' as const,
    className: null,
    pinned: false,
    publishedAt: now,
    expiresAt: null,
    createdBy: `admin:${school.subdomain}`,
    version: 0,
    createdAt: now,
    updatedAt: now,
    ...overrides,
  };
}

function renderPanel(authenticated = true) {
  return render(
    <AnnouncementsPanel
      school={school}
      authenticatedSchoolSubdomain={authenticated ? school.subdomain : null}
      lang="hi"
      onLoginAdmin={vi.fn(async () => true)}
    />
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  mocks.listAnnouncements.mockResolvedValue({
    announcements: [
      fakeAnnouncement({ pinned: true }),
      fakeAnnouncement({
        id: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
        title: 'अभिभावक बैठक',
        audience: 'PARENTS',
      }),
    ],
    totalCount: 2,
    limit: 50,
    offset: 0,
    hasMore: false,
  });
  mocks.createAnnouncement.mockResolvedValue(fakeAnnouncement());
  mocks.updateAnnouncement.mockResolvedValue(fakeAnnouncement({ pinned: true, version: 1 }));
  mocks.deleteAnnouncement.mockResolvedValue(undefined);
});

describe('AnnouncementsPanel', () => {
  it('renders announcements with pinned badge first', async () => {
    renderPanel();

    expect(await screen.findByText('छुट्टी की सूचना')).not.toBeNull();
    expect(screen.getByText('अभिभावक बैठक')).not.toBeNull();
    expect(screen.getByText('पिन')).not.toBeNull();
    expect(mocks.listAnnouncements).toHaveBeenCalledWith(
      expect.objectContaining({ limit: 50, offset: 0 })
    );
  });

  it('creates an announcement from the form', async () => {
    const user = userEvent.setup();
    renderPanel();
    await screen.findByText('छुट्टी की सूचना');

    await user.click(screen.getByRole('button', { name: /नई सूचना लिखें/ }));
    await user.type(screen.getByLabelText(/शीर्षक \(Title\)/), 'नया कार्यक्रम');
    await user.type(screen.getByLabelText(/विवरण \(Details\)/), 'वार्षिक कार्यक्रम रविवार को होगा।');
    await user.click(screen.getByRole('button', { name: /सूचना प्रकाशित करें/ }));

    expect(mocks.createAnnouncement).toHaveBeenCalledWith(
      expect.objectContaining({
        title: 'नया कार्यक्रम',
        body: 'वार्षिक कार्यक्रम रविवार को होगा।',
        audience: 'ALL',
      })
    );
  });

  it('shows the login gate when unauthenticated', () => {
    renderPanel(false);
    expect(screen.getByLabelText(/Email/)).not.toBeNull();
    expect(mocks.listAnnouncements).not.toHaveBeenCalled();
  });
});
