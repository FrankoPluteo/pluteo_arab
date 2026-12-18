'use client';

import { createContext, useContext, useEffect, useState } from 'react';
import { Language, translations, Translations } from './translations';

const STORAGE_KEY = 'pluteo-language';
const DEFAULT_LANGUAGE: Language = 'hr';

interface LanguageContextValue {
  language: Language;
  setLanguage: (lang: Language) => void;
  t: Translations;
}

const LanguageContext = createContext<LanguageContextValue | null>(null);

export function LanguageProvider({ children }: { children: React.ReactNode }) {
  const [language, setLanguageState] = useState<Language>(DEFAULT_LANGUAGE);

  useEffect(() => {
    const stored = localStorage.getItem(STORAGE_KEY) as Language | null;
    if (stored === 'en' || stored === 'hr') {
      setLanguageState(stored);
    }
  }, []);

  function setLanguage(lang: Language) {
    setLanguageState(lang);
    localStorage.setItem(STORAGE_KEY, lang);
  }

  return (
    <LanguageContext.Provider value={{ language, setLanguage, t: translations[language] as Translations }}>
      {children}
    </LanguageContext.Provider>
  );
}

/**
 * Croatian, for anything rendered outside LanguageProvider. Throwing there took the page down
 * instead (seen once on / on 11 Dec 2026, digest 2696529999), and an error page that throws
 * leaves the visitor with nothing at all.
 */
const FALLBACK_CONTEXT: LanguageContextValue = {
  language: DEFAULT_LANGUAGE,
  setLanguage: () => {
    console.warn('[language] setLanguage called outside LanguageProvider; ignored.');
  },
  t: translations[DEFAULT_LANGUAGE as Language] as Translations,
};

export function useLanguage(): LanguageContextValue {
  const ctx = useContext(LanguageContext);
  if (!ctx) {
    if (process.env.NODE_ENV !== 'production') {
      console.warn('[language] useLanguage() outside LanguageProvider: showing Croatian.');
    }
    return FALLBACK_CONTEXT;
  }
  return ctx;
}
