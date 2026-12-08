import { apiClient, apiUrl } from './api';
import type { MediaItem, MediaListParams, MediaStats, PageResponse } from '@/types';

const API_URL = '/api/media';
// ADMIN-only routes that do not require membership of the file's room; every opened file is audited
const ADMIN_API_URL = '/api/admin/media';

// Pause between files of a bulk download so the browser starts each one (it may ask once to allow them)
const BULK_DOWNLOAD_DELAY_MS = 400;

export type MediaOpenPurpose = 'preview' | 'download';

function wait(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export const mediaService = {
  getMedia: async ({ search, types, page, size }: MediaListParams = {}): Promise<PageResponse<MediaItem>> => {
    const response = await apiClient.get<PageResponse<MediaItem>>(API_URL, {
      params: {
        search: search || undefined,
        types: types && types.length > 0 ? types : undefined,
        page,
        size,
      },
      // Backend expects repeated params (types=image&types=video), not types[]=image
      paramsSerializer: { indexes: null },
    });
    return response.data;
  },

  // Get media statistics
  getStats: async (): Promise<MediaStats> => {
    const response = await apiClient.get(`${API_URL}/stats`);
    return response.data;
  },

  // Delete single media
  deleteMedia: async (mediaId: number): Promise<void> => {
    await apiClient.delete(`${API_URL}/${mediaId}`);
  },

  // Bulk delete media
  bulkDeleteMedia: async (mediaIds: number[]): Promise<void> => {
    await apiClient.post(`${API_URL}/bulk-delete`, mediaIds);
  },

  /** URL of a file for an admin (preview in the page, or download as attachment). */
  adminFileUrl: (mediaId: number, purpose: MediaOpenPurpose): string =>
    apiUrl(`${ADMIN_API_URL}/${mediaId}/download?purpose=${purpose}`),

  /** URL of a file's generated thumbnail for an admin (not audited). */
  adminThumbnailUrl: (mediaId: number): string => apiUrl(`${ADMIN_API_URL}/${mediaId}/thumbnail`),

  /**
   * Downloads a file through the browser (no blob in memory): the server redirects to storage or streams it
   * as an attachment, so large files and presigned redirects work alike.
   */
  downloadMedia: (mediaId: number, filename: string): void => {
    const link = document.createElement('a');
    link.href = mediaService.adminFileUrl(mediaId, 'download');
    link.setAttribute('download', filename);
    link.rel = 'noopener';
    document.body.appendChild(link);
    link.click();
    link.remove();
  },

  /** Downloads several files one after another. */
  downloadMany: async (items: Array<Pick<MediaItem, 'id' | 'filename'>>): Promise<void> => {
    for (const [index, item] of items.entries()) {
      if (index > 0) {
        await wait(BULK_DOWNLOAD_DELAY_MS);
      }
      mediaService.downloadMedia(item.id, item.filename);
    }
  },
};
