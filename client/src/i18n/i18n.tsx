import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';

export type Language = 'en' | 'fr';
export type MessageCatalog = Record<string, string>;

export interface I18nContextValue {
  language: Language;
  locale: 'en-RW' | 'fr-RW';
  setLanguage: (language: Language) => void;
  t: (key: string, variables?: Record<string, string | number>) => string;
}

const STORAGE_KEY = 'language';
const I18nContext = createContext<I18nContextValue | null>(null);

const isLanguage = (value: unknown): value is Language =>
  value === 'en' || value === 'fr';

const browserLanguage = (): Language =>
  navigator.language.toLowerCase().startsWith('fr') ? 'fr' : 'en';

const initialLanguage = (): Language => {
  try {
    const stored = window.localStorage.getItem(STORAGE_KEY);
    return isLanguage(stored) ? stored : browserLanguage();
  } catch {
    return browserLanguage();
  }
};

const interpolate = (
  template: string,
  variables?: Record<string, string | number>,
) => {
  if (!variables) return template;
  return Object.entries(variables).reduce(
    (result, [name, value]) =>
      result.split(`{${name}}`).join(String(value)),
    template,
  );
};

export function I18nProvider({
  children,
  messages,
}: {
  children: ReactNode;
  messages: Record<Language, MessageCatalog>;
}) {
  const [language, setLanguageState] = useState<Language>(initialLanguage);

  useEffect(() => {
    document.documentElement.lang = language;
  }, [language]);

  const setLanguage = useCallback((nextLanguage: Language) => {
    setLanguageState(nextLanguage);
    try {
      window.localStorage.setItem(STORAGE_KEY, nextLanguage);
    } catch {
      // The language still changes for this session when storage is unavailable.
    }
  }, []);

  const t = useCallback(
    (key: string, variables?: Record<string, string | number>) =>
      interpolate(
        messages[language]?.[key] ?? messages.en[key] ?? key,
        variables,
      ),
    [language, messages],
  );

  const value = useMemo<I18nContextValue>(
    () => ({
      language,
      locale: language === 'fr' ? 'fr-RW' : 'en-RW',
      setLanguage,
      t,
    }),
    [language, setLanguage, t],
  );

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

// eslint-disable-next-line react-refresh/only-export-components
export function useI18n() {
  const context = useContext(I18nContext);
  if (!context) throw new Error('useI18n must be used within I18nProvider');
  return context;
}

// Generic primitives can render in isolated tests and Storybook without the app shell.
// eslint-disable-next-line react-refresh/only-export-components
export function useOptionalI18n() {
  return useContext(I18nContext);
}

