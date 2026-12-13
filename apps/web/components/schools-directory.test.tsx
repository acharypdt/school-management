import { describe, expect, it, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { getTestSchools, toPublicSchool } from '@pragya/shared';
import { SchoolsDirectory } from './schools-directory';

const schools = getTestSchools().map(toPublicSchool);

function renderDirectory(onSelectSchool = vi.fn()) {
  render(
    <SchoolsDirectory schools={schools} lang="hi" onSelectSchool={onSelectSchool} />
  );
  return { onSelectSchool };
}

describe('SchoolsDirectory', () => {
  it('renders a card per school with classes and admissions badge', () => {
    renderDirectory();

    for (const school of schools) {
      expect(screen.getByTestId(`directory-card-${school.subdomain}`)).not.toBeNull();
      expect(screen.getByText(school.displayNameHi)).not.toBeNull();
    }
    // Saare test schools me admission inquiry chaalu hai.
    expect(screen.getAllByText('एडमिशन चालू है')).toHaveLength(schools.length);
    expect(screen.getByRole('status').textContent).toContain('3 / 3 स्कूल मिले');
  });

  it('filters by search text across name and city', async () => {
    const user = userEvent.setup();
    renderDirectory();

    await user.type(
      screen.getByLabelText('खोजें (स्कूल का नाम, शहर)'),
      'भोपाल'
    );

    expect(screen.getByTestId('directory-card-testbeta')).not.toBeNull();
    expect(screen.queryByTestId('directory-card-testalpha')).toBeNull();
    expect(screen.queryByTestId('directory-card-testgamma')).toBeNull();
  });

  it('filters by city select', async () => {
    const user = userEvent.setup();
    renderDirectory();

    const beta = schools[1];
    await user.selectOptions(
      screen.getByLabelText('शहर के अनुसार'),
      beta.cityHi
    );

    expect(screen.getByTestId('directory-card-testbeta')).not.toBeNull();
    expect(screen.queryByTestId('directory-card-testalpha')).toBeNull();
  });

  it('selects a school and links WhatsApp correctly', async () => {
    const user = userEvent.setup();
    const { onSelectSchool } = renderDirectory();

    const betaCard = screen.getByTestId('directory-card-testbeta');
    const whatsapp = within(betaCard).getByRole('link');
    expect(whatsapp.getAttribute('href')).toBe('https://wa.me/919900000002');

    await user.click(
      within(betaCard).getByRole('button', { name: /एडमिशन फॉर्म भरें/ })
    );
    expect(onSelectSchool).toHaveBeenCalledWith('testbeta');
  });

  it('shows an empty state when nothing matches', async () => {
    const user = userEvent.setup();
    renderDirectory();

    await user.type(
      screen.getByLabelText('खोजें (स्कूल का नाम, शहर)'),
      'अस्तित्वहीन-शहर-xyz'
    );

    expect(screen.getByText('इस खोज से कोई स्कूल नहीं मिला।')).not.toBeNull();
  });
});
