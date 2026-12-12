import type { TFunction } from 'i18next';
import { getApiBaseUrl } from '../../../api/axiosConfig';
import type { Gender } from '../../../types';
import { getIntlLocale } from '../../../i18n';

// Helper to convert relative API URLs to full URLs
export const getFullUrl = (url?: string) => {
  if (!url) return undefined;
  if (url.startsWith('http://') || url.startsWith('https://')) {
    return url;
  }
  const baseUrl = getApiBaseUrl();
  return `${baseUrl}${url.startsWith('/') ? '' : '/'}${url}`;
};

// Format date for display
export const formatProfileDate = (dateStr: string | undefined, language: string) => {
  if (!dateStr) return null;
  try {
    const date = new Date(dateStr);
    return date.toLocaleDateString(getIntlLocale(language), {
      year: 'numeric',
      month: 'long',
      day: 'numeric',
    });
  } catch {
    return dateStr;
  }
};

// Get gender display text
export const getGenderText = (g: Gender | '' | undefined, t: TFunction) => {
  if (!g) return null;
  switch (g) {
    case 'MALE':
      return t('userProfile.genderMale');
    case 'FEMALE':
      return t('userProfile.genderFemale');
    case 'OTHER':
      return t('userProfile.genderOther');
    default:
      return null;
  }
};
