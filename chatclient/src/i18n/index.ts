import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import LanguageDetector from 'i18next-browser-languagedetector';

import vi from './locales/vi.json';
import en from './locales/en.json';

export type SupportedLanguage = 'vi' | 'en';

const resources = {
  vi: { translation: vi },
  en: { translation: en },
};

i18n
  .use(LanguageDetector)
  .use(initReactI18next)
  .init({
    resources,
    fallbackLng: 'vi', // Vietnamese as default
    supportedLngs: ['vi', 'en'], // Only support these languages
    load: 'languageOnly', // Normalize 'en-US' to 'en', 'vi-VN' to 'vi'
    defaultNS: 'translation',

    detection: {
      // Order of language detection - localStorage first, then fallback to default
      order: ['localStorage'],
      // Cache user language preference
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

export default i18n;

// Helper to change language
export const changeLanguage = (lng: SupportedLanguage) => {
  i18n.changeLanguage(lng);
};

// Get current language (normalized)
export const getCurrentLanguage = (): SupportedLanguage => {
  const lang = i18n.language;
  // Normalize language code (e.g., 'en-US' -> 'en')
  if (lang?.startsWith('en')) return 'en';
  if (lang?.startsWith('vi')) return 'vi';
  return 'vi'; // Default to Vietnamese
};

// Check if a language is the current language
export const isCurrentLanguage = (lng: SupportedLanguage): boolean => {
  return getCurrentLanguage() === lng;
};
