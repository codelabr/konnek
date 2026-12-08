import type { TFunction } from 'i18next';
import type { AttachedFileType } from './types';

/** Classifies a file by its MIME type for the attachment preview / message type. */
export function getAttachedFileType(file: File): AttachedFileType {
  let fileType: AttachedFileType = 'file';
  if (file.type.startsWith('image/')) {
    fileType = 'image';
  } else if (file.type.startsWith('video/')) {
    fileType = 'video';
  } else if (file.type.startsWith('audio/')) {
    fileType = 'audio';
  }
  return fileType;
}

// Build emoji-mart i18n object from translations
export function buildEmojiI18n(t: TFunction) {
  return {
    search: t('emoji.search'),
    search_no_results_1: t('emoji.searchNoResults'),
    search_no_results_2: t('emoji.searchNoResultsAlt'),
    pick: t('emoji.pick'),
    categories: {
      frequent: t('emoji.categories.frequent'),
      people: t('emoji.categories.people'),
      nature: t('emoji.categories.nature'),
      foods: t('emoji.categories.foods'),
      activity: t('emoji.categories.activity'),
      places: t('emoji.categories.places'),
      objects: t('emoji.categories.objects'),
      symbols: t('emoji.categories.symbols'),
      flags: t('emoji.categories.flags'),
    },
    skins: {
      choose: t('emoji.skins.choose'),
      1: t('emoji.skins.1'),
      2: t('emoji.skins.2'),
      3: t('emoji.skins.3'),
      4: t('emoji.skins.4'),
      5: t('emoji.skins.5'),
      6: t('emoji.skins.6'),
    },
  };
}
