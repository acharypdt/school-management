import { describe, expect, it, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ComponentProps } from 'react';
import {
  getTestLeads,
  getTestSchools,
  LEAD_STATUS_LABELS,
  toPublicSchool,
  type AdmissionLead,
  type PublicReferenceStatus,
} from '@pragya/shared';
import { PublicAdmissionForm } from './public-admission-form';
import { UI_TEXT } from '../lib/i18n';
import { ApiError } from '../lib/api-client';

const school = toPublicSchool(getTestSchools()[0]);
const sampleLead: AdmissionLead = getTestLeads(
  new Date('2026-12-13T10:00:00.000Z')
).find((lead) => lead.schoolSubdomain === school.subdomain)!;

type FormProps = ComponentProps<typeof PublicAdmissionForm>;

function renderForm(overrides: Partial<FormProps> = {}) {
  const onSubmitInquiry =
    overrides.onSubmitInquiry ?? vi.fn(async () => sampleLead);
  const onLookupReference =
    overrides.onLookupReference ??
    vi.fn(async () => {
      throw new Error('not configured');
    });

  render(
    <PublicAdmissionForm
      school={school}
      lang="hi"
      onSubmitInquiry={onSubmitInquiry}
      onLookupReference={onLookupReference}
      {...overrides}
    />
  );

  return { onSubmitInquiry, onLookupReference };
}

async function fillRequiredFields(user: ReturnType<typeof userEvent.setup>) {
  await user.type(screen.getByLabelText(/Student Name/), 'Aarav');
  await user.type(screen.getByLabelText(/Parent Name/), 'Ramesh');
  await user.type(screen.getByLabelText(/Phone Number/), '9876543210');
}

describe('PublicAdmissionForm', () => {
  it('refuses to submit until the DPDP consent checkbox is ticked', async () => {
    const user = userEvent.setup();
    const { onSubmitInquiry } = renderForm();

    await fillRequiredFields(user);
    await user.click(
      screen.getByRole('button', { name: UI_TEXT.hi.submitButton })
    );

    expect(onSubmitInquiry).not.toHaveBeenCalled();
    expect(screen.getByRole('alert').textContent).toContain('सहमति');
  });

  it('submits the inquiry and shows the generated reference number', async () => {
    const user = userEvent.setup();
    const { onSubmitInquiry } = renderForm();

    await fillRequiredFields(user);
    await user.click(screen.getByRole('checkbox'));
    await user.click(
      screen.getByRole('button', { name: UI_TEXT.hi.submitButton })
    );

    expect(onSubmitInquiry).toHaveBeenCalledWith({
      schoolSubdomain: school.subdomain,
      studentName: 'Aarav',
      parentName: 'Ramesh',
      phone: '9876543210',
      className: school.classes[0],
      message: '',
      consent: true,
    });

    const confirmation = await screen.findByTestId('inquiry-confirmation-card');
    expect(confirmation).not.toBeNull();
    expect(screen.getByTestId('generated-reference-number').textContent).toBe(
      sampleLead.referenceNumber
    );
    // "Naya form" par wapas aane par fields reset milte hain.
    await user.click(
      screen.getByRole('button', { name: UI_TEXT.hi.submitAnotherBtn })
    );
    expect(
      (screen.getByLabelText(/Student Name/) as HTMLInputElement).value
    ).toBe('');
  });

  it('shows a server error without the raw error code prefix', async () => {
    const user = userEvent.setup();
    renderForm({
      onSubmitInquiry: vi.fn(async () => {
        throw new Error('VALIDATION_ERROR: कृपया मान्य फ़ोन नंबर दर्ज करें।');
      }),
    });

    await fillRequiredFields(user);
    await user.click(screen.getByRole('checkbox'));
    await user.click(
      screen.getByRole('button', { name: UI_TEXT.hi.submitButton })
    );

    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toBe('कृपया मान्य फ़ोन नंबर दर्ज करें।');
    expect(screen.queryByTestId('inquiry-confirmation-card')).toBeNull();
  });

  it('normalizes the reference number and shows the looked-up status', async () => {
    const user = userEvent.setup();
    const status: PublicReferenceStatus = {
      referenceNumber: 'PM-TEST-261203-1001',
      studentName: 'Aarav Test (आरव टेस्ट)',
      className: 'कक्षा 6 (Class 6)',
      status: 'CONTACTED',
      notes: 'कॉल किया गया',
      createdAt: '2026-12-03T10:00:00.000Z',
    };
    const onLookupReference = vi.fn(async () => status);
    renderForm({ onLookupReference });

    await user.type(
      screen.getByLabelText(UI_TEXT.hi.lookupRefHeading),
      '  pm-test-261203-1001  '
    );
    await user.type(
      screen.getByLabelText('आवेदन में दर्ज फ़ोन नंबर'),
      ' 9876543210 '
    );
    await user.click(
      screen.getByRole('button', { name: UI_TEXT.hi.lookupRefBtn })
    );

    expect(onLookupReference).toHaveBeenCalledWith({
      schoolSubdomain: school.subdomain,
      referenceNumber: 'PM-TEST-261203-1001',
      phone: '9876543210',
    });
    const result = await screen.findByRole('status');
    expect(result.textContent).toContain(status.referenceNumber);
    expect(result.textContent).toContain('कॉल किया गया');
  });

  it('shows a warning when the reference lookup fails', async () => {
    const user = userEvent.setup();
    renderForm({
      onLookupReference: vi.fn(async () => {
        throw new Error('इस फ़ोन नंबर से कोई आवेदन नहीं मिला।');
      }),
    });

    await user.type(
      screen.getByLabelText(UI_TEXT.hi.lookupRefHeading),
      'PM-TEST-000000-0000'
    );
    await user.type(
      screen.getByLabelText('आवेदन में दर्ज फ़ोन नंबर'),
      '9000000000'
    );
    await user.click(
      screen.getByRole('button', { name: UI_TEXT.hi.lookupRefBtn })
    );

    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toBe('इस फ़ोन नंबर से कोई आवेदन नहीं मिला।');
    expect(screen.queryByRole('status')).toBeNull();
    // Generic/network error NOT_FOUND empty-state nahi hona chahiye.
    expect(screen.queryByTestId('lookup-not-found')).toBeNull();
  });

  it('shows a dedicated not-found state (not an alert) for REFERENCE_NOT_FOUND', async () => {
    const user = userEvent.setup();
    renderForm({
      onLookupReference: vi.fn(async () => {
        throw new ApiError(
          404,
          'REFERENCE_NOT_FOUND',
          'इस रेफरेंस नंबर और फ़ोन नंबर से कोई आवेदन नहीं मिला।'
        );
      }),
    });

    await user.type(
      screen.getByLabelText(UI_TEXT.hi.lookupRefHeading),
      'PM-TEST-000000-0000'
    );
    await user.type(
      screen.getByLabelText('आवेदन में दर्ज फ़ोन नंबर'),
      '9000000000'
    );
    await user.click(
      screen.getByRole('button', { name: UI_TEXT.hi.lookupRefBtn })
    );

    const card = await screen.findByTestId('lookup-not-found');
    expect(card.textContent).toContain(UI_TEXT.hi.lookupNotFoundTitle);
    expect(card.textContent).toContain(UI_TEXT.hi.lookupNotFoundDesc);
    // Not-found expected outcome hai — red alert nahi.
    expect(screen.queryByRole('alert')).toBeNull();
    // Parent seedha school WhatsApp par ja sakta hai.
    expect(
      within(card)
        .getByRole('link', { name: UI_TEXT.hi.contactSchoolWhatsappBtn })
        .getAttribute('href')
    ).toBe(`https://wa.me/${school.whatsappNumber}`);

    // "फिर से कोशिश करें" card band karta hai, inputs rehte hain (typo theek karne ke liye).
    await user.click(
      within(card).getByRole('button', { name: UI_TEXT.hi.lookupTryAgainBtn })
    );
    expect(screen.queryByTestId('lookup-not-found')).toBeNull();
    expect(
      (screen.getByLabelText(UI_TEXT.hi.lookupRefHeading) as HTMLInputElement)
        .value
    ).toBe('PM-TEST-000000-0000');
  });

  it('shows inline field errors with aria-invalid on empty submit', async () => {
    const user = userEvent.setup();
    const { onSubmitInquiry } = renderForm();

    await user.click(
      screen.getByRole('button', { name: UI_TEXT.hi.submitButton })
    );

    expect(onSubmitInquiry).not.toHaveBeenCalled();
    const nameInput = screen.getByLabelText(/Student Name/);
    expect(nameInput.getAttribute('aria-invalid')).toBe('true');
    expect(nameInput.getAttribute('aria-describedby')).toBe('student-name-error');
    expect(screen.getByText('कृपया छात्र का पूरा नाम दर्ज करें।')).not.toBeNull();
    const phoneInput = screen.getByLabelText(/Phone Number/);
    expect(phoneInput.getAttribute('aria-invalid')).toBe('true');
    expect(screen.getByText('कृपया 10 अंकों का मान्य फ़ोन नंबर दर्ज करें।')).not.toBeNull();

    // Type karte hi us field ka error aur aria-invalid hat jata hai.
    await user.type(nameInput, 'Aarav');
    expect(nameInput.getAttribute('aria-invalid')).toBeNull();
    expect(screen.queryByText('कृपया छात्र का पूरा नाम दर्ज करें।')).toBeNull();
  });

  it('keeps the form closed when admission inquiries are disabled', () => {
    render(
      <PublicAdmissionForm
        school={{
          ...school,
          features: { ...school.features, admissionInquiry: false },
        }}
        lang="hi"
        onSubmitInquiry={vi.fn(async () => sampleLead)}
        onLookupReference={vi.fn()}
      />
    );

    expect(screen.getByText(UI_TEXT.hi.featureDisabledTitle)).not.toBeNull();
    expect(screen.queryByLabelText(/Student Name/)).toBeNull();
  });
});
