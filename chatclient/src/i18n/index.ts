import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import LanguageDetector from 'i18next-browser-languagedetector';
import type { Locale } from 'date-fns';
import { enUS, es as esDateLocale, vi as viDateLocale } from 'date-fns/locale';

import en from './locales/en.json';
import es from './locales/es.json';
import vi from './locales/vi.json';

/**
 * The languages the chat client offers, in menu order. English is the default and comes first.
 * Every language-dependent formatting (Intl, date-fns) goes through this list, so adding a language
 * means adding a locale file and one entry here (plus the backend's `SupportedLanguages`).
 */
export const LANGUAGES = [
  { code: 'en', nativeName: 'English', intlLocale: 'en-US', dateFnsLocale: enUS },
  { code: 'es', nativeName: 'Español', intlLocale: 'es-ES', dateFnsLocale: esDateLocale },
  { code: 'vi', nativeName: 'Tiếng Việt', intlLocale: 'vi-VN', dateFnsLocale: viDateLocale },
] as const satisfies readonly { code: string; nativeName: string; intlLocale: string; dateFnsLocale: Locale }[];

export type SupportedLanguage = (typeof LANGUAGES)[number]['code'];

export const DEFAULT_LANGUAGE: SupportedLanguage = 'en';

const SUPPORTED_CODES: readonly string[] = LANGUAGES.map((language) => language.code);

export const isSupportedLanguage = (value: unknown): value is SupportedLanguage =>
  typeof value === 'string' && SUPPORTED_CODES.includes(value);

/** Normalizes 'es-MX' → 'es', unknown or empty → the default language. */
export const normalizeLanguage = (value: string | null | undefined): SupportedLanguage => {
  const base = value?.toLowerCase().split('-')[0];
  return isSupportedLanguage(base) ? base : DEFAULT_LANGUAGE;
};

const languageInfo = (value: string | null | undefined) =>
  LANGUAGES.find((language) => language.code === normalizeLanguage(value)) ?? LANGUAGES[0];

/** BCP 47 locale for `Intl` / `toLocaleDateString` ('es' → 'es-ES'). */
export const getIntlLocale = (value: string | null | undefined): string => languageInfo(value).intlLocale;

/** date-fns locale object for `format(..., { locale })`. */
export const getDateFnsLocale = (value: string | null | undefined): Locale => languageInfo(value).dateFnsLocale;

const resources = {
  en: { translation: en },
  es: { translation: es },
  vi: { translation: vi },
};

i18n
  .use(LanguageDetector)
  .use(initReactI18next)
  .init({
    resources,
    fallbackLng: DEFAULT_LANGUAGE,
    supportedLngs: [...SUPPORTED_CODES],
    load: 'languageOnly', // 'es-MX' → 'es', 'vi-VN' → 'vi'
    defaultNS: 'translation',

    detection: {
      // Before sign-in only the browser's stored choice counts; after sign-in the profile's language wins (App.tsx)
      order: ['localStorage'],
      caches: ['localStorage'],
      lookupLocalStorage: 'i18nextLng',
    },

    interpolation: {
      escapeValue: false, // React already escapes values
    },

    react: {
      useSuspense: false,
    },
  });

// Keep <html lang> in step with the UI language (screen readers, hyphenation, spell checking)
const syncDocumentLanguage = (lng: string) => {
  if (typeof document !== 'undefined') {
    document.documentElement.lang = normalizeLanguage(lng);
  }
};
syncDocumentLanguage(i18n.language);
i18n.on('languageChanged', syncDocumentLanguage);

export default i18n;

export const changeLanguage = (lng: string) => {
  i18n.changeLanguage(normalizeLanguage(lng));
};

export const getCurrentLanguage = (): SupportedLanguage => normalizeLanguage(i18n.language);

export const isCurrentLanguage = (lng: SupportedLanguage): boolean => getCurrentLanguage() === lng;
