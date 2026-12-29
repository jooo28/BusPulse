import { createContext, use, useEffect, useMemo, useState, type ReactNode } from 'react';
import { createFormatter, type Formatter } from './format';
import { messages, type Language, type Messages } from './i18n';

type Theme = 'light' | 'dark';
type Settings = {
  lang: Language;
  t: Messages;
  format: Formatter;
  theme: Theme;
  toggleTheme: () => void;
  toggleLanguage: () => void;
};

const SettingsContext = createContext<Settings | null>(null);

function readSaved(key: string) {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function save(key: string, value: string) {
  try {
    localStorage.setItem(key, value);
  } catch {
    // Private browsing can block storage; the choice then lasts for this visit.
  }
}

function initialLanguage(): Language {
  const saved = readSaved('lang');
  if (saved === 'en' || saved === 'bn') return saved;
  return navigator.language.toLowerCase().startsWith('bn') ? 'bn' : 'en';
}

export function SettingsProvider({ children }: { children: ReactNode }) {
  const [lang, setLang] = useState(initialLanguage);
  const [theme, setTheme] = useState<Theme>(document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light');

  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);
  useEffect(() => {
    document.documentElement.dataset.theme = theme;
  }, [theme]);

  const value = useMemo(() => {
    const t = messages[lang];
    return {
      lang,
      t,
      format: createFormatter(lang, t),
      theme,
      toggleTheme: () => {
        const next = theme === 'dark' ? 'light' : 'dark';
        save('theme', next);
        setTheme(next);
      },
      toggleLanguage: () => {
        const next = lang === 'en' ? 'bn' : 'en';
        save('lang', next);
        setLang(next);
      },
    };
  }, [lang, theme]);

  return <SettingsContext value={value}>{children}</SettingsContext>;
}

export function useSettings() {
  const settings = use(SettingsContext);
  if (!settings) throw new Error('useSettings needs a SettingsProvider');
  return settings;
}
