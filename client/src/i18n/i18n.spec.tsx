import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { I18nProvider, useI18n } from './i18n';
import { messages } from './messages';

const storage = new Map<string, string>();
const localStorageMock: Storage = {
  get length() { return storage.size; },
  clear: () => storage.clear(),
  getItem: (key) => storage.get(key) ?? null,
  key: (index) => [...storage.keys()][index] ?? null,
  removeItem: (key) => { storage.delete(key); },
  setItem: (key, value) => { storage.set(key, value); },
};

Object.defineProperty(window, 'localStorage', {
  configurable: true,
  value: localStorageMock,
});

function Harness() {
  const { language, setLanguage, t } = useI18n();
  return (
    <div>
      <output>{language}</output>
      <p>{t('landing.pricing.earned', { amount: '$100' })}</p>
      <button type="button" onClick={() => setLanguage('fr')}>French</button>
    </div>
  );
}

describe('I18nProvider', () => {
  beforeEach(() => window.localStorage.clear());
  afterEach(cleanup);

  it('interpolates, persists changes, and updates the document language', async () => {
    window.localStorage.setItem('language', 'en');
    const user = userEvent.setup();
    render(<I18nProvider messages={messages}><Harness /></I18nProvider>);

    expect(screen.getByText('$100 earned')).toBeInTheDocument();
    expect(document.documentElement.lang).toBe('en');
    await user.click(screen.getByRole('button', { name: 'French' }));
    expect(screen.getByText('$100 de revenus')).toBeInTheDocument();
    expect(window.localStorage.getItem('language')).toBe('fr');
    expect(document.documentElement.lang).toBe('fr');
  });

  it('falls back to English for a missing French message', () => {
    window.localStorage.setItem('language', 'fr');
    const incomplete = { en: { greeting: 'Hello {name}' }, fr: {} };
    const Greeting = () => <p>{useI18n().t('greeting', { name: 'Aline' })}</p>;
    render(<I18nProvider messages={incomplete}><Greeting /></I18nProvider>);
    expect(screen.getByText('Hello Aline')).toBeInTheDocument();
  });

  it('detects French browsers when there is no stored choice', () => {
    Object.defineProperty(window.navigator, 'language', {
      configurable: true,
      value: 'fr-FR',
    });
    render(<I18nProvider messages={messages}><Harness /></I18nProvider>);
    expect(screen.getByRole('status')).toHaveTextContent('fr');
  });
});

