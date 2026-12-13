import { describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ComponentProps } from 'react';
import {
  getTestLeads,
  getTestSchools,
  LEAD_STATUS_LABELS,
  toPublicSchool,
  type AdmissionLead,
} from '@pragya/shared';
import { AdminDashboard } from './admin-dashboard';
import { UI_TEXT } from '../lib/i18n';

const NOW = new Date('2026-12-13T10:00:00.000Z');
const school = toPublicSchool(getTestSchools()[0]);
const alphaLeads = getTestLeads(NOW).filter(
  (lead) => lead.schoolSubdomain === school.subdomain
);
const firstLead = alphaLeads[0];
const secondLead = alphaLeads[1];

type DashboardProps = ComponentProps<typeof AdminDashboard>;

function renderDashboard(overrides: Partial<DashboardProps> = {}) {
  const props: DashboardProps = {
    school,
    authenticatedSchoolSubdomain: school.subdomain,
    isolatedLeads: alphaLeads,
    serverCounts: null,
    lang: 'hi',
    onLoginAdmin: vi.fn(async () => true),
    onLogoutAdmin: vi.fn(async () => undefined),
    onUpdateLead: vi.fn(async () => undefined),
    onExportCsv: vi.fn(async () => undefined),
    ...overrides,
  };

  render(<AdminDashboard {...props} />);
  return props;
}

function rowFor(lead: AdmissionLead): HTMLElement {
  const row = screen.getByText(lead.referenceNumber).closest('tr');
  if (!row) throw new Error(`Row not found for ${lead.referenceNumber}`);
  return row;
}

describe('AdminDashboard', () => {
  it('shows the login gate for a different/unauthenticated school', async () => {
    const user = userEvent.setup();
    const onLoginAdmin = vi.fn(async () => false);
    renderDashboard({
      authenticatedSchoolSubdomain: null,
      onLoginAdmin,
    });

    const email = screen.getByLabelText(/Email/) as HTMLInputElement;
    expect(email.value).toBe(school.adminEmail);

    await user.type(screen.getByLabelText(/Password/), 'WrongPass1');
    await user.click(
      screen.getByRole('button', { name: /एडमिन डैशबोर्ड खोलें/ })
    );

    expect(onLoginAdmin).toHaveBeenCalledWith(school.adminEmail, 'WrongPass1');
    expect((await screen.findByRole('alert')).textContent).toContain(
      'ईमेल या पासवर्ड गलत है'
    );
  });

  it('renders only this school’s leads with server KPI counts', () => {
    renderDashboard();

    expect(screen.getByTestId('count-total').textContent).toBe(
      String(alphaLeads.length)
    );
    expect(screen.getByTestId('count-admitted').textContent).toBe(
      String(alphaLeads.filter((lead) => lead.status === 'ADMITTED').length)
    );
    for (const lead of alphaLeads) {
      expect(screen.getByText(lead.referenceNumber)).not.toBeNull();
    }
    // Doosre school ki lead table me nahi aani chahiye.
    expect(screen.queryByText('PM-TEST-261203-2001')).toBeNull();
  });

  it('sends the current version with a status change', async () => {
    const user = userEvent.setup();
    const props = renderDashboard();
    const row = rowFor(firstLead);

    await user.selectOptions(
      within(row).getByLabelText(
        `${firstLead.studentName} का स्टेटस बदलें`
      ),
      'ADMITTED'
    );

    expect(props.onUpdateLead).toHaveBeenCalledWith(firstLead.id, {
      status: 'ADMITTED',
      expectedVersion: firstLead.version,
    });
  });

  it('sends the current version from the next-status shortcut', async () => {
    const user = userEvent.setup();
    const props = renderDashboard();
    const row = rowFor(firstLead);

    await user.click(
      within(row).getByRole('button', {
        name: `अगला: ${LEAD_STATUS_LABELS.CONTACTED.hi}`,
      })
    );

    expect(props.onUpdateLead).toHaveBeenCalledWith(firstLead.id, {
      status: 'CONTACTED',
      expectedVersion: firstLead.version,
    });
  });

  it('saves a note with the current version and confirms it', async () => {
    const user = userEvent.setup();
    const props = renderDashboard();
    const row = rowFor(firstLead);
    const textarea = within(row).getByLabelText(
      `${firstLead.studentName} के लिए फ्री-टेक्स्ट नोट`
    ) as HTMLTextAreaElement;

    await user.clear(textarea);
    await user.type(textarea, 'नया फ़ॉलो-अप नोट');
    await user.click(
      within(row).getByRole('button', { name: UI_TEXT.hi.saveNoteBtn })
    );

    expect(props.onUpdateLead).toHaveBeenCalledWith(firstLead.id, {
      notes: 'नया फ़ॉलो-अप नोट',
      expectedVersion: firstLead.version,
    });
    expect(within(row).getByRole('status').textContent).toContain(
      UI_TEXT.hi.noteSavedLabel
    );
  });

  it('surfaces a stale-edit conflict from note save', async () => {
    const user = userEvent.setup();
    const onUpdateLead = vi.fn(async () => {
      throw new Error(
        'यह लीड अभी किसी और ने बदल दी थी। ताज़ा जानकारी लोड कर दी गई है — कृपया फिर से बदलें।'
      );
    });
    renderDashboard({ onUpdateLead });
    const row = rowFor(firstLead);

    await user.click(
      within(row).getByRole('button', { name: UI_TEXT.hi.saveNoteBtn })
    );

    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toContain('किसी और ने बदल दी थी');
  });

  it('surfaces a stale-edit conflict from the status dropdown too', async () => {
    const user = userEvent.setup();
    const onUpdateLead = vi.fn(async () => {
      throw new Error('स्टेटस अपडेट नहीं हो सका।');
    });
    renderDashboard({ onUpdateLead });
    const row = rowFor(firstLead);

    await user.selectOptions(
      within(row).getByLabelText(
        `${firstLead.studentName} का स्टेटस बदलें`
      ),
      'VISITED'
    );

    expect((await screen.findByRole('alert')).textContent).toBe(
      'स्टेटस अपडेट नहीं हो सका।'
    );
  });

  it('filters the table by search without losing the tenant scope', async () => {
    const user = userEvent.setup();
    renderDashboard();

    await user.type(
      screen.getByLabelText(UI_TEXT.hi.filterSearchPlaceholder),
      'Aarav'
    );

    // Header row + sirf ek matching lead.
    expect(screen.getAllByRole('row')).toHaveLength(2);
    expect(screen.getByText(firstLead.referenceNumber)).not.toBeNull();
    expect(screen.queryByText(secondLead.referenceNumber)).toBeNull();
  });

  it('exports CSV with the active filters and shows a notice', async () => {
    const user = userEvent.setup();
    const props = renderDashboard();

    await user.click(
      screen.getByRole('button', { name: UI_TEXT.hi.exportCsvBtn })
    );

    expect(props.onExportCsv).toHaveBeenCalledWith({
      className: 'ALL',
      status: 'ALL',
      dateRange: 'ALL',
      searchQuery: '',
    });
    expect(await screen.findByRole('status')).not.toBeNull();
  });

  it('offers load-more only when more leads exist', async () => {
    const user = userEvent.setup();
    const onLoadMoreLeads = vi.fn(async () => undefined);
    renderDashboard();

    expect(screen.queryByRole('button', { name: 'और लोड करें' })).toBeNull();

    cleanup();
    renderDashboard({ hasMoreLeads: true, onLoadMoreLeads });

    await user.click(screen.getByRole('button', { name: 'और लोड करें' }));
    expect(onLoadMoreLeads).toHaveBeenCalledTimes(1);
  });
});
