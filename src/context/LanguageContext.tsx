import { createContext, useContext } from 'react';
import type { ReactNode } from 'react';
import { TRANSLATIONS } from '../i18n/translations';
import type { TranslationDictionary } from '../i18n/translations';
import type { Language } from '../types/sports';

interface LanguageContextValue {
  lang: Language;
  setLang: (lang: Language) => void;
  toggleLang: () => void;
  t: TranslationDictionary;
}

const LanguageContext = createContext<LanguageContextValue | null>(null);

const ENGLISH_CONTEXT_VALUE: LanguageContextValue = {
  lang: 'en',
  setLang: () => {},
  toggleLang: () => {},
  t: TRANSLATIONS.en,
};

export function LanguageProvider({ children }: { children: ReactNode }) {
  return (
    <LanguageContext.Provider value={ENGLISH_CONTEXT_VALUE}>
      {children}
    </LanguageContext.Provider>
  );
}

export function useLanguage(): LanguageContextValue {
  const ctx = useContext(LanguageContext);
  if (!ctx) {
    throw new Error('useLanguage must be used within LanguageProvider');
  }
  return ctx;
}
