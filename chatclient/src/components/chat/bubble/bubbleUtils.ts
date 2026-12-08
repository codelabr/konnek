import { mediaApi } from '../../../api/mediaApi';
import type { Message } from '../../../types';

// Message types that get the hover action bar
export const ACTION_BAR_MESSAGE_TYPES = ['TEXT', 'IMAGE', 'IMAGE_GALLERY', 'VIDEO', 'AUDIO', 'FILE', 'LOCATION', 'LIVE_LOCATION', 'GIF'];

// Only text-based messages (TEXT or messages with text content) can be edited
export const EDITABLE_MESSAGE_TYPES = ['TEXT', 'IMAGE', 'IMAGE_GALLERY', 'VIDEO', 'AUDIO', 'FILE'];

export const DOWNLOADABLE_MESSAGE_TYPES = ['IMAGE', 'IMAGE_GALLERY', 'VIDEO', 'AUDIO', 'FILE'];

// Message types with a dedicated renderer; anything else uses the unknown-type fallback
export const KNOWN_MESSAGE_TYPES = ['AUDIO', 'IMAGE', 'IMAGE_GALLERY', 'VIDEO', 'FILE', 'TEXT', 'POLL', 'LOCATION', 'LIVE_LOCATION', 'GIF'];

// Font size classes based on setting
export function getFontSizeClass(fontSize: string): string {
  switch (fontSize) {
    case 'small': return 'text-sm leading-relaxed';
    case 'large': return 'text-lg leading-relaxed';
    default: return 'text-base leading-relaxed';
  }
}

// Padding classes based on density
export function getPaddingClass(messageDensity: string): string {
  switch (messageDensity) {
    case 'compact': return 'p-2';
    case 'spacious': return 'p-4';
    default: return 'p-3';
  }
}

// Margin classes based on density (gap between messages)
export function getMarginClass(messageDensity: string): string {
  switch (messageDensity) {
    case 'compact': return 'mb-0.5';
    case 'spacious': return 'mb-2';
    default: return 'mb-1';
  }
}

/** FILE messages previewed inline by a document viewer (PDF, Markdown, Word, Excel, PowerPoint). */
export function isDocumentFileMessage(message: Message): boolean {
  const ext = (message.content?.filename || message.media?.filename || '').split('.').pop()?.toLowerCase() || '';
  const mimeType = message.content?.mimeType || message.media?.mimeType || '';
  return mimeType === 'application/pdf' || ext === 'pdf' ||
         mimeType === 'text/markdown' || ext === 'md' || ext === 'markdown' ||
         mimeType.includes('wordprocessingml') || ext === 'docx' ||
         mimeType.includes('spreadsheetml') || mimeType.includes('ms-excel') || ext === 'xlsx' || ext === 'xls' ||
         mimeType.includes('presentationml') || mimeType.includes('ms-powerpoint') || ext === 'pptx' || ext === 'ppt';
}

/** Files a downloadable message offers in its "Download" action, or null when there are none. */
export function getMessageDownloadInfo(message: Message): { files: { url: string; filename: string }[]; count: number } | null {
  const files: { url: string; filename: string }[] = [];

  if (message.type === 'IMAGE_GALLERY' && message.content?.images) {
    for (const image of message.content.images) {
      files.push({
        url: mediaApi.getMediaUrl(image.mediaId),
        filename: image.filename || `image_${image.mediaId}.jpg`,
      });
    }
  } else if (message.type === 'IMAGE' && (message.media?.id || message.content?.mediaId)) {
    const mediaId = message.media?.id || message.content?.mediaId;
    files.push({
      url: mediaApi.getMediaUrl(mediaId),
      filename: message.content?.filename || `image_${mediaId}.jpg`,
    });
  } else if (message.type === 'VIDEO' && (message.media?.id || message.content?.mediaId)) {
    const mediaId = message.media?.id || message.content?.mediaId;
    files.push({
      url: mediaApi.getMediaUrl(mediaId),
      filename: message.content?.filename || `video_${mediaId}.mp4`,
    });
  } else if (message.type === 'AUDIO' && (message.media?.id || message.content?.mediaId)) {
    const mediaId = message.media?.id || message.content?.mediaId;
    files.push({
      url: mediaApi.getMediaUrl(mediaId),
      filename: message.content?.filename || `audio_${mediaId}.webm`,
    });
  } else if (message.type === 'FILE' && (message.media?.id || message.content?.mediaId)) {
    const mediaId = message.media?.id || message.content?.mediaId;
    files.push({
      url: mediaApi.getMediaUrl(mediaId),
      filename: message.content?.filename || message.media?.filename || `file_${mediaId}`,
    });
  }

  return files.length > 0 ? { files, count: files.length } : null;
}

/** Whether someone other than the current user has read the message. */
export function isReadByOthers(message: Message, currentUserId: number | undefined): boolean | undefined {
  return message.readBy && message.readBy.length > 0 &&
    message.readBy.some(userId => userId !== currentUserId);
}
