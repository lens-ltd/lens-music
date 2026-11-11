import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { I18nProvider } from '@/i18n/i18n';
import { messages } from '@/i18n/messages';
import LanguageSelector from './LanguageSelector';

describe('LanguageSelector', () => {
  it('announces the active language and switches to French', async () => {
    const user = userEvent.setup();
    render(
      <I18nProvider messages={messages}>
        <LanguageSelector />
      </I18nProvider>,
    );

    await user.click(screen.getByRole('button', { name: 'Language: English' }));
    const french = screen.getByRole('option', { name: /Français/ });
    expect(french).toHaveAttribute('aria-selected', 'false');
    await user.click(french);

    expect(screen.getByRole('button', { name: 'Langue: Français' })).toBeInTheDocument();
    expect(document.documentElement.lang).toBe('fr');
  });
});

