import i18n from '../i18n';
import { formatMegabytes, getMaxUploadBytes } from './serverSettings';

/**
 * Validate a file's size against the server's effective per-file limit (the same limit the backend applies to
 * attachments, avatars, cover photos and room avatars). Returns a translated error message if the file is too large.
 */
export function validateFileSize(file: File | Blob): { valid: boolean; error?: string } {
  const maxBytes = getMaxUploadBytes();
  const limitMB = formatMegabytes(maxBytes);
  if (file.size > maxBytes) {
    const fileSizeMB = (file.size / (1024 * 1024)).toFixed(1);
    const filename = file instanceof File ? file.name : 'File';
    return {
      valid: false,
      error: i18n.t('upload.fileTooLarge', {
        filename,
        fileSize: fileSizeMB,
        limit: limitMB,
      }),
    };
  }
  return { valid: true };
}
